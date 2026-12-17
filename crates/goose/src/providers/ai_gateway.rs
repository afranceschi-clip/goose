//! ClipNote's only provider: Clip's AI Gateway.
//!
//! The gateway speaks the OpenAI protocol (`/v1/chat/completions`, `/v1/models`) and
//! authenticates each seat with its key in `x-api-key`. Sending the key only as
//! `Authorization: Bearer` is rejected with 401, so this provider always uses `x-api-key`.
//! `/v1/models` is filtered by the gateway to the models the seat may use.

use anyhow::{bail, Result};
use futures::future::BoxFuture;
use oi_kit_providers::api_client::{ApiClient, AuthMethod, TlsConfig};
use oi_kit_providers::base::{ConfigKey, ProviderDescriptor, ProviderMetadata};
use oi_kit_providers::openai::{
    ensure_url_scheme, OpenAiProvider, OpenAiProviderBuilder, OpenAiSessionIdProvider,
};
use serde::Deserialize;
use std::sync::Arc;

use crate::config::{Config, ExtensionConfig};
use crate::providers::base::{ProviderDef, DEFAULT_PROVIDER_TIMEOUT_SECS};

pub const AI_GATEWAY_PROVIDER_NAME: &str = "ai-gateway";
pub const AI_GATEWAY_URL_KEY: &str = "AI_GATEWAY_URL";
pub const AI_GATEWAY_API_KEY: &str = "AI_GATEWAY_API_KEY";
const AI_GATEWAY_TIMEOUT_KEY: &str = "AI_GATEWAY_TIMEOUT";
const AI_GATEWAY_BASE_PATH: &str = "v1/chat/completions";
const AI_GATEWAY_DEFAULT_MODEL: &str = "claude-sonnet-5-5";
const API_KEY_HEADER: &str = "x-api-key";
const QUOTA_PATH: &str = "admin/api/quota";
const QUOTA_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(10);

pub struct AiGatewayProviderDef;

impl ProviderDescriptor for AiGatewayProviderDef {
    fn metadata() -> ProviderMetadata {
        ProviderMetadata::with_models(
            AI_GATEWAY_PROVIDER_NAME,
            "AI Gateway",
            "Clip's AI Gateway",
            AI_GATEWAY_DEFAULT_MODEL,
            vec![],
            "",
            vec![
                ConfigKey::new(AI_GATEWAY_URL_KEY, true, false, None, true),
                ConfigKey::new(AI_GATEWAY_API_KEY, true, true, None, true),
                ConfigKey::new(AI_GATEWAY_TIMEOUT_KEY, false, false, Some("600"), false),
            ],
        )
    }
}

impl ProviderDef for AiGatewayProviderDef {
    type Provider = OpenAiProvider;

    fn from_env(
        _extensions: Vec<ExtensionConfig>,
        tls_config: Option<TlsConfig>,
    ) -> BoxFuture<'static, Result<Self::Provider>> {
        Box::pin(from_env(tls_config))
    }
}

async fn from_env(tls_config: Option<TlsConfig>) -> Result<OpenAiProvider> {
    let config = Config::global();
    let raw_url: String = config.get_param(AI_GATEWAY_URL_KEY)?;
    let api_key: String = config.get_secret(AI_GATEWAY_API_KEY)?;
    let timeout_secs: u64 = config
        .get_param(AI_GATEWAY_TIMEOUT_KEY)
        .unwrap_or(DEFAULT_PROVIDER_TIMEOUT_SECS);
    build_provider(&raw_url, api_key, timeout_secs, tls_config)
}

fn build_provider(
    raw_url: &str,
    api_key: String,
    timeout_secs: u64,
    tls_config: Option<TlsConfig>,
) -> Result<OpenAiProvider> {
    let host = normalize_gateway_url(raw_url)?;
    if api_key.trim().is_empty() {
        bail!("ai-gateway: la key está vacía");
    }
    let auth = AuthMethod::ApiKey {
        header_name: API_KEY_HEADER.to_string(),
        key: api_key.trim().to_string(),
    };
    let api_client = ApiClient::with_timeout_and_tls(
        host,
        auth,
        std::time::Duration::from_secs(timeout_secs),
        tls_config,
    )?
    .with_request_builder(crate::session_context::session_id_request_builder());

    let session_id: OpenAiSessionIdProvider = Arc::new(crate::session_context::current_session_id);
    Ok(OpenAiProviderBuilder::new(api_client)
        .base_path(AI_GATEWAY_BASE_PATH)
        .name(AI_GATEWAY_PROVIDER_NAME)
        .preserve_thinking_context(true)
        .session_id_provider(session_id)
        .native_openai(false)
        .build())
}

/// Reduces what the person pasted to `scheme://host[:port]`: the gateway lives at the
/// root, so a pasted `/v1` or `/admin/` suffix is dropped. Anything that is not a plain
/// http(s) address is rejected, so a key is never sent somewhere unexpected.
pub fn normalize_gateway_url(raw: &str) -> Result<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        bail!("ai-gateway: falta la dirección del gateway");
    }
    let parsed = url::Url::parse(&ensure_url_scheme(trimmed))
        .map_err(|e| anyhow::anyhow!("ai-gateway: dirección inválida: {e}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        bail!("ai-gateway: la dirección debe empezar con http:// o https://");
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        bail!("ai-gateway: la dirección no puede llevar usuario ni contraseña");
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| anyhow::anyhow!("ai-gateway: la dirección no tiene host"))?;
    Ok(match parsed.port() {
        Some(port) => format!("{}://{}:{}", parsed.scheme(), host, port),
        None => format!("{}://{}", parsed.scheme(), host),
    })
}

/// Whether a model id coming from `/v1/models` may be offered. Ids end up in requests and
/// logs, so only name-shaped ids pass. Subscription models (`*-subscription`) are not excluded yet.
pub fn is_usable_model_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | ':' | '-'))
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GatewayQuota {
    pub limited: bool,
    pub limit: Option<f64>,
    pub spent: Option<f64>,
    pub remaining: Option<f64>,
    #[serde(default)]
    pub exceeded: bool,
    pub action: Option<String>,
    pub resets_at: Option<String>,
}

/// Interprets the response of `GET /admin/api/quota`. A 503 means the engine could not
/// report the seat's spend: the caller must show nothing, never zero, so it is `Ok(None)`.
pub fn parse_quota_response(status: u16, body: &str) -> Result<Option<GatewayQuota>> {
    match status {
        200 => Ok(Some(serde_json::from_str(body).map_err(|e| {
            anyhow::anyhow!("ai-gateway: respuesta de cuota inválida: {e}")
        })?)),
        503 => Ok(None),
        401 => bail!("ai-gateway: 401, el gateway rechazó la key"),
        other => bail!("ai-gateway: la cuota respondió con código {other}"),
    }
}

/// Fetches the seat's quota with the saved credentials, or with `candidate` (url, key)
/// to check a key before saving it.
pub async fn fetch_quota(
    candidate: Option<(String, String)>,
    tls_config: Option<TlsConfig>,
) -> Result<Option<GatewayQuota>> {
    let (raw_url, api_key) = match candidate {
        Some(credentials) => credentials,
        None => {
            let config = Config::global();
            (
                config.get_param::<String>(AI_GATEWAY_URL_KEY)?,
                config.get_secret::<String>(AI_GATEWAY_API_KEY)?,
            )
        }
    };
    let host = normalize_gateway_url(&raw_url)?;
    let api_client = ApiClient::with_timeout_and_tls(
        host,
        AuthMethod::ApiKey {
            header_name: API_KEY_HEADER.to_string(),
            key: api_key.trim().to_string(),
        },
        QUOTA_TIMEOUT,
        tls_config,
    )?;
    let response = api_client.request(QUOTA_PATH).response_get().await?;
    let status = response.status().as_u16();
    let body = response.text().await?;
    parse_quota_response(status, &body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_gateway_url_keeps_scheme_host_and_port_only() {
        let cases = [
            (
                "https://ai-gateway.stagepayclip.io",
                "https://ai-gateway.stagepayclip.io",
            ),
            (
                "https://ai-gateway.stagepayclip.io/",
                "https://ai-gateway.stagepayclip.io",
            ),
            ("  https://gw.example.com/v1  ", "https://gw.example.com"),
            ("https://gw.example.com/admin/", "https://gw.example.com"),
            ("http://localhost:8080/v1/", "http://localhost:8080"),
            ("gw.example.com", "https://gw.example.com"),
        ];
        for (input, want) in cases {
            let got = normalize_gateway_url(input).unwrap();
            assert_eq!(got, want, "input {input:?}");
        }
    }

    #[test]
    fn normalize_gateway_url_rejects_unsafe_input() {
        for input in [
            "",
            "   ",
            "ftp://gw.example.com",
            "https://user:pw@gw.example.com",
        ] {
            assert!(normalize_gateway_url(input).is_err(), "input {input:?}");
        }
    }

    #[test]
    fn is_usable_model_id_filters_odd_ids() {
        let cases = [
            ("claude-sonnet-5-5", true),
            ("qwen.qwen3-coder:480b", true),
            ("claude-opus-5-5-subscription", true),
            ("", false),
            ("a b", false),
            ("x\"y", false),
            ("$(id)", false),
        ];
        for (id, want) in cases {
            assert_eq!(is_usable_model_id(id), want, "id {id:?}");
        }
    }

    #[test]
    fn build_provider_requires_a_key() {
        let err = build_provider("https://gw.example.com", "  ".into(), 5, None).unwrap_err();
        assert!(err.to_string().contains("key"), "got {err}");
    }

    #[test]
    fn parse_quota_response_reads_a_limited_seat() {
        let body = r#"{"limited":true,"limit":50,"spent":12.34,"remaining":37.66,"exceeded":false,"action":"Block","resetsAt":"2026-12-03T00:00:00Z"}"#;
        let quota = parse_quota_response(200, body).unwrap().unwrap();
        assert!(quota.limited);
        assert_eq!(quota.remaining, Some(37.66));
        assert_eq!(quota.action.as_deref(), Some("Block"));
        assert_eq!(quota.resets_at.as_deref(), Some("2026-12-03T00:00:00Z"));
    }

    #[test]
    fn parse_quota_response_reads_an_unlimited_seat() {
        let quota = parse_quota_response(200, r#"{"limited":false}"#)
            .unwrap()
            .unwrap();
        assert!(!quota.limited);
        assert_eq!(quota.remaining, None);
        assert!(!quota.exceeded);
    }

    #[test]
    fn parse_quota_response_maps_statuses() {
        assert_eq!(parse_quota_response(503, r#"{"error":"x"}"#).unwrap(), None);
        assert!(parse_quota_response(401, "{}")
            .unwrap_err()
            .to_string()
            .contains("key"));
        assert!(parse_quota_response(500, "{}").is_err());
        assert!(parse_quota_response(200, "not json").is_err());
    }
}
