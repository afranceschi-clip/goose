import { describe, expect, it } from 'vitest';
import { toQuotaView } from './seatQuota';

describe('toQuotaView', () => {
  it('shows nothing when the gateway could not report the quota', () => {
    expect(toQuotaView({ available: false, limited: false, exceeded: false })).toEqual({
      kind: 'unavailable',
    });
  });

  it('reports a seat without a cap as unlimited', () => {
    expect(toQuotaView({ available: true, limited: false, exceeded: false })).toEqual({
      kind: 'unlimited',
    });
  });

  it('computes usage for a capped seat', () => {
    const view = toQuotaView({
      available: true,
      limited: true,
      limit: 50,
      spent: 12.5,
      remaining: 37.5,
      exceeded: false,
      action: 'Block',
      resetsAt: '2026-12-31T00:00:00Z',
    });
    expect(view).toEqual({
      kind: 'limited',
      limit: 50,
      spent: 12.5,
      remaining: 37.5,
      percentUsed: 25,
      exceeded: false,
      blocks: true,
      resetsAt: '2026-12-31T00:00:00Z',
    });
  });

  it('caps the bar at 100% and flags audit-only seats as not blocking', () => {
    const view = toQuotaView({
      available: true,
      limited: true,
      limit: 10,
      spent: 14,
      remaining: 0,
      exceeded: true,
      action: 'Audit',
    });
    expect(view).toMatchObject({ percentUsed: 100, exceeded: true, blocks: false });
  });
});
