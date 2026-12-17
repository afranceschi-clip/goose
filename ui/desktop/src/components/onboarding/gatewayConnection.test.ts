import { describe, expect, it } from 'vitest';
import { classifyGatewayError, isValidGatewayUrl } from './gatewayConnection';

describe('classifyGatewayError', () => {
  it.each([
    ['Request failed: 401 Unauthorized', 'invalidKey'],
    ['error sending request for url (https://gw)', 'unreachable'],
    ['operation timed out', 'unreachable'],
    ['something odd', 'unknown'],
    [null, 'unknown'],
  ])('maps %p to %s', (raw, want) => {
    expect(classifyGatewayError(raw)).toBe(want);
  });
});

describe('isValidGatewayUrl', () => {
  it.each([
    ['https://ai-gateway.stagepayclip.io', true],
    ['  gw.example.com  ', true],
    ['http://localhost:8080', true],
    ['', false],
    ['ftp://gw.example.com', false],
    ['https://user:pw@gw.example.com', false],
  ])('%p -> %s', (raw, want) => {
    expect(isValidGatewayUrl(raw)).toBe(want);
  });
});
