export interface GatewayQuotaDto {
  available: boolean;
  limited: boolean;
  limit?: number | null;
  spent?: number | null;
  remaining?: number | null;
  exceeded: boolean;
  action?: string | null;
  resetsAt?: string | null;
}

export type QuotaView =
  | { kind: 'unavailable' }
  | { kind: 'unlimited' }
  | {
      kind: 'limited';
      limit: number;
      spent: number;
      remaining: number;
      percentUsed: number;
      exceeded: boolean;
      blocks: boolean;
      resetsAt: string | null;
    };

export function toQuotaView(quota: GatewayQuotaDto): QuotaView {
  if (!quota.available) return { kind: 'unavailable' };
  if (!quota.limited) return { kind: 'unlimited' };
  const limit = quota.limit ?? 0;
  const spent = quota.spent ?? 0;
  const percentUsed = limit > 0 ? Math.min(100, Math.max(0, (spent / limit) * 100)) : 100;
  return {
    kind: 'limited',
    limit,
    spent,
    remaining: quota.remaining ?? Math.max(0, limit - spent),
    percentUsed,
    exceeded: quota.exceeded,
    blocks: quota.action !== 'Audit',
    resetsAt: quota.resetsAt ?? null,
  };
}
