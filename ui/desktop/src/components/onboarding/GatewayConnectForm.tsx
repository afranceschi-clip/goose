import { useState } from 'react';
import {
  acpDeleteProviderConfig,
  acpSaveProviderConfig,
  acpWaitForProviderRefresh,
} from '../../acp/providers';
import {
  DEFAULT_GATEWAY_URL,
  GATEWAY_API_KEY,
  GATEWAY_PROVIDER_ID,
  GATEWAY_URL_KEY,
} from '../../constants/gateway';
import { defineMessages, useIntl } from '../../i18n';
import { errorMessage } from '../../utils/conversionUtils';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { classifyGatewayError, isValidGatewayUrl, type GatewayFailure } from './gatewayConnection';

const i18n = defineMessages({
  urlLabel: { id: 'gatewayConnectForm.urlLabel', defaultMessage: 'Gateway address' },
  keyLabel: { id: 'gatewayConnectForm.keyLabel', defaultMessage: 'Your key' },
  keyPlaceholder: {
    id: 'gatewayConnectForm.keyPlaceholder',
    defaultMessage: 'Paste the key from your seat',
  },
  connect: { id: 'gatewayConnectForm.connect', defaultMessage: 'Connect' },
  connecting: { id: 'gatewayConnectForm.connecting', defaultMessage: 'Connecting...' },
  invalidUrl: {
    id: 'gatewayConnectForm.invalidUrl',
    defaultMessage: 'Enter a valid address, like https://ai-gateway.example.com',
  },
  invalidKey: {
    id: 'gatewayConnectForm.invalidKey',
    defaultMessage: 'The gateway rejected this key. Check that you copied it whole.',
  },
  unreachable: {
    id: 'gatewayConnectForm.unreachable',
    defaultMessage: "Can't reach the gateway. Are you connected to the VPN?",
  },
  noModels: {
    id: 'gatewayConnectForm.noModels',
    defaultMessage: 'Your seat has no models yet. Ask the gateway admin to give you access.',
  },
  unknown: {
    id: 'gatewayConnectForm.unknown',
    defaultMessage: 'Could not connect to the gateway: {detail}',
  },
});

const FAILURE_MESSAGES = {
  invalidKey: i18n.invalidKey,
  unreachable: i18n.unreachable,
  noModels: i18n.noModels,
} as const;

interface GatewayConnectFormProps {
  onConnected: (providerId: string, modelId: string) => void | Promise<void>;
}

export default function GatewayConnectForm({ onConnected }: GatewayConnectFormProps) {
  const intl = useIntl();
  const [url, setUrl] = useState(DEFAULT_GATEWAY_URL);
  const [key, setKey] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [failure, setFailure] = useState<GatewayFailure | 'invalidUrl' | null>(null);
  const [detail, setDetail] = useState('');

  const fail = (reason: GatewayFailure | 'invalidUrl', rawDetail = '') => {
    setFailure(reason);
    setDetail(rawDetail);
  };

  const connect = async () => {
    setFailure(null);
    if (!isValidGatewayUrl(url)) {
      fail('invalidUrl');
      return;
    }
    setIsConnecting(true);
    try {
      await acpSaveProviderConfig(GATEWAY_PROVIDER_ID, [
        { key: GATEWAY_URL_KEY, value: url.trim() },
        { key: GATEWAY_API_KEY, value: key.trim() },
      ]);
      const provider = await acpWaitForProviderRefresh(GATEWAY_PROVIDER_ID);
      const rawError = provider.last_refresh_error;
      if (rawError) {
        await acpDeleteProviderConfig(GATEWAY_PROVIDER_ID);
        fail(classifyGatewayError(rawError), rawError);
        return;
      }
      const firstModel = provider.metadata.known_models[0]?.name;
      if (!firstModel) {
        await acpDeleteProviderConfig(GATEWAY_PROVIDER_ID);
        fail('noModels');
        return;
      }
      await onConnected(GATEWAY_PROVIDER_ID, firstModel);
    } catch (error) {
      fail(classifyGatewayError(errorMessage(error)), errorMessage(error));
    } finally {
      setIsConnecting(false);
    }
  };

  const failureText =
    failure === null
      ? null
      : failure === 'invalidUrl'
        ? intl.formatMessage(i18n.invalidUrl)
        : failure === 'unknown'
          ? intl.formatMessage(i18n.unknown, { detail })
          : intl.formatMessage(FAILURE_MESSAGES[failure]);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void connect();
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        {intl.formatMessage(i18n.urlLabel)}
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          disabled={isConnecting}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {intl.formatMessage(i18n.keyLabel)}
        <Input
          type="password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder={intl.formatMessage(i18n.keyPlaceholder)}
          autoComplete="off"
          spellCheck={false}
          disabled={isConnecting}
        />
      </label>
      {failureText && (
        <p role="alert" className="text-sm text-text-danger">
          {failureText}
        </p>
      )}
      <Button type="submit" disabled={isConnecting || !key.trim() || !url.trim()}>
        {intl.formatMessage(isConnecting ? i18n.connecting : i18n.connect)}
      </Button>
    </form>
  );
}
