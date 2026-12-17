export type GatewayFailure = 'invalidKey' | 'unreachable' | 'noModels' | 'unknown';

const UNREACHABLE_MARKERS = [
  'error sending request',
  'connect',
  'timed out',
  'timeout',
  'dns',
  'network',
  'unreachable',
];

export function classifyGatewayError(raw: string | null | undefined): GatewayFailure {
  const text = (raw ?? '').toLowerCase();
  if (text.includes('401') || text.includes('unauthorized') || text.includes('authentication')) {
    return 'invalidKey';
  }
  if (UNREACHABLE_MARKERS.some((marker) => text.includes(marker))) {
    return 'unreachable';
  }
  return 'unknown';
}

export function isValidGatewayUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}
