import { useCallback, useEffect, useState } from 'react';
import {
  acpGatewayQuota,
  acpReadProviderConfig,
  acpSaveProviderConfig,
  acpWaitForProviderRefresh,
} from '../../../acp/providers';
import { GATEWAY_API_KEY, GATEWAY_PROVIDER_ID, GATEWAY_URL_KEY } from '../../../constants/gateway';
import { defineMessages, useIntl } from '../../../i18n';
import { errorMessage } from '../../../utils/conversionUtils';
import { classifyGatewayError } from '../../onboarding/gatewayConnection';
import { Button } from '../../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui/card';
import { Input } from '../../ui/input';
import { toQuotaView, type QuotaView } from './seatQuota';

const i18n = defineMessages({
  title: { id: 'seatSettings.title', defaultMessage: 'Your seat' },
  description: {
    id: 'seatSettings.description',
    defaultMessage: 'The AI Gateway connection this app uses.',
  },
  address: { id: 'seatSettings.address', defaultMessage: 'Gateway address' },
  key: { id: 'seatSettings.key', defaultMessage: 'Key' },
  quotaTitle: { id: 'seatSettings.quotaTitle', defaultMessage: 'Spending' },
  quotaLoading: { id: 'seatSettings.quotaLoading', defaultMessage: 'Checking...' },
  quotaUnavailable: {
    id: 'seatSettings.quotaUnavailable',
    defaultMessage: "Can't show your spending right now.",
  },
  quotaUnlimited: {
    id: 'seatSettings.quotaUnlimited',
    defaultMessage: 'Your seat has no spending cap.',
  },
  quotaRemaining: {
    id: 'seatSettings.quotaRemaining',
    defaultMessage: '{remaining} left of {limit}',
  },
  quotaResets: { id: 'seatSettings.quotaResets', defaultMessage: 'Resets on {date}' },
  quotaExceededBlocked: {
    id: 'seatSettings.quotaExceededBlocked',
    defaultMessage: 'You reached your spending cap. Ask the gateway admin to raise it.',
  },
  quotaExceededAudit: {
    id: 'seatSettings.quotaExceededAudit',
    defaultMessage: 'You are over your spending cap, but your seat is not blocked.',
  },
  changeKey: { id: 'seatSettings.changeKey', defaultMessage: 'Change key' },
  newKeyPlaceholder: {
    id: 'seatSettings.newKeyPlaceholder',
    defaultMessage: 'Paste your new key',
  },
  save: { id: 'seatSettings.save', defaultMessage: 'Save key' },
  saving: { id: 'seatSettings.saving', defaultMessage: 'Checking...' },
  cancel: { id: 'seatSettings.cancel', defaultMessage: 'Cancel' },
  saved: { id: 'seatSettings.saved', defaultMessage: 'Key updated.' },
  invalidKey: {
    id: 'seatSettings.invalidKey',
    defaultMessage: 'The gateway rejected this key. Your previous key is still in use.',
  },
  unreachable: {
    id: 'seatSettings.unreachable',
    defaultMessage: "Can't reach the gateway. Are you connected to the VPN?",
  },
  unknownError: {
    id: 'seatSettings.unknownError',
    defaultMessage: 'Could not check the key: {detail}',
  },
});

type QuotaState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; view: QuotaView };

export default function SeatSettingsSection() {
  const intl = useIntl();
  const [address, setAddress] = useState('');
  const [maskedKey, setMaskedKey] = useState('');
  const [quota, setQuota] = useState<QuotaState>({ status: 'loading' });
  const [isChanging, setIsChanging] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const load = useCallback(async () => {
    setQuota({ status: 'loading' });
    try {
      const fields = await acpReadProviderConfig(GATEWAY_PROVIDER_ID);
      setAddress(fields.find((f) => f.key === GATEWAY_URL_KEY)?.value ?? '');
      setMaskedKey(fields.find((f) => f.key === GATEWAY_API_KEY)?.value ?? '');
    } catch (error) {
      console.error('Failed to read gateway config:', error);
    }
    try {
      setQuota({ status: 'ready', view: toQuotaView(await acpGatewayQuota()) });
    } catch (error) {
      console.error('Failed to read gateway quota:', error);
      setQuota({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveKey = async () => {
    setMessage(null);
    setIsSaving(true);
    try {
      await acpGatewayQuota({ url: address, apiKey: newKey.trim() });
      await acpSaveProviderConfig(GATEWAY_PROVIDER_ID, [
        { key: GATEWAY_URL_KEY, value: address },
        { key: GATEWAY_API_KEY, value: newKey.trim() },
      ]);
      await acpWaitForProviderRefresh(GATEWAY_PROVIDER_ID);
      setIsChanging(false);
      setNewKey('');
      setMessage({ text: intl.formatMessage(i18n.saved), isError: false });
      await load();
    } catch (error) {
      const raw = errorMessage(error);
      const failure = classifyGatewayError(raw);
      const text =
        failure === 'invalidKey'
          ? intl.formatMessage(i18n.invalidKey)
          : failure === 'unreachable'
            ? intl.formatMessage(i18n.unreachable)
            : intl.formatMessage(i18n.unknownError, { detail: raw });
      setMessage({ text, isError: true });
    } finally {
      setIsSaving(false);
    }
  };

  const money = (value: number) => intl.formatNumber(value, { style: 'currency', currency: 'USD' });

  return (
    <section className="space-y-4 pr-4">
      <Card className="rounded-lg">
        <CardHeader className="pb-2">
          <CardTitle>{intl.formatMessage(i18n.title)}</CardTitle>
          <CardDescription>{intl.formatMessage(i18n.description)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-6">
          <dl className="grid grid-cols-[10rem_1fr] gap-y-2 text-sm">
            <dt className="text-text-secondary">{intl.formatMessage(i18n.address)}</dt>
            <dd className="break-all">{address}</dd>
            <dt className="text-text-secondary">{intl.formatMessage(i18n.key)}</dt>
            <dd className="font-mono">{maskedKey}</dd>
          </dl>

          {isChanging ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void saveKey();
              }}
            >
              <Input
                type="password"
                value={newKey}
                onChange={(event) => setNewKey(event.target.value)}
                placeholder={intl.formatMessage(i18n.newKeyPlaceholder)}
                autoComplete="off"
                spellCheck={false}
                disabled={isSaving}
              />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={isSaving || !newKey.trim()}>
                  {intl.formatMessage(isSaving ? i18n.saving : i18n.save)}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSaving}
                  onClick={() => {
                    setIsChanging(false);
                    setNewKey('');
                    setMessage(null);
                  }}
                >
                  {intl.formatMessage(i18n.cancel)}
                </Button>
              </div>
            </form>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setIsChanging(true)}>
              {intl.formatMessage(i18n.changeKey)}
            </Button>
          )}

          {message && (
            <p
              role={message.isError ? 'alert' : 'status'}
              className={
                message.isError ? 'text-sm text-text-danger' : 'text-sm text-text-secondary'
              }
            >
              {message.text}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-lg">
        <CardHeader className="pb-2">
          <CardTitle>{intl.formatMessage(i18n.quotaTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 px-6 text-sm">
          {quota.status === 'loading' && <p>{intl.formatMessage(i18n.quotaLoading)}</p>}
          {(quota.status === 'error' ||
            (quota.status === 'ready' && quota.view.kind === 'unavailable')) && (
            <p className="text-text-secondary">{intl.formatMessage(i18n.quotaUnavailable)}</p>
          )}
          {quota.status === 'ready' && quota.view.kind === 'unlimited' && (
            <p>{intl.formatMessage(i18n.quotaUnlimited)}</p>
          )}
          {quota.status === 'ready' && quota.view.kind === 'limited' && (
            <>
              <p>
                {intl.formatMessage(i18n.quotaRemaining, {
                  remaining: money(quota.view.remaining),
                  limit: money(quota.view.limit),
                })}
              </p>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(quota.view.percentUsed)}
                className="h-2 w-full overflow-hidden rounded-full bg-background-secondary"
              >
                <div
                  className={`h-full ${quota.view.exceeded ? 'bg-text-danger' : 'bg-text-primary'}`}
                  style={{ width: `${quota.view.percentUsed}%` }}
                />
              </div>
              {quota.view.resetsAt && (
                <p className="text-text-secondary">
                  {intl.formatMessage(i18n.quotaResets, {
                    date: intl.formatDate(quota.view.resetsAt, { dateStyle: 'medium' }),
                  })}
                </p>
              )}
              {quota.view.exceeded && (
                <p role="alert" className="text-text-danger">
                  {intl.formatMessage(
                    quota.view.blocks ? i18n.quotaExceededBlocked : i18n.quotaExceededAudit
                  )}
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
