import { describe, expect, it } from 'vitest';
import { darkTokens, lightTokens } from './theme-tokens';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const AA_TEXT = 4.5;
const AA_UI = 3;

describe.each([
  ['light', lightTokens],
  ['dark', darkTokens],
])('%s theme contrast', (_name, tokens) => {
  const get = (key: string) => tokens[key as keyof typeof tokens] as string;

  it.each([
    ['--color-text-primary', '--color-background-primary'],
    ['--color-text-primary', '--color-background-secondary'],
    ['--color-text-primary', '--color-background-tertiary'],
    ['--color-text-secondary', '--color-background-primary'],
    ['--color-text-secondary', '--color-background-secondary'],
    ['--color-text-tertiary', '--color-background-primary'],
    ['--color-text-danger', '--color-background-primary'],
    ['--color-text-danger', '--color-background-secondary'],
    ['--color-text-inverse', '--color-background-inverse'],
  ])('%s on %s reaches AA for text', (foreground, background) => {
    expect(contrast(get(foreground), get(background))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('keeps the primary button fill visible against the page', () => {
    expect(
      contrast(get('--color-background-inverse'), get('--color-background-primary'))
    ).toBeGreaterThanOrEqual(AA_UI);
  });
});

describe('brand', () => {
  it('uses the gateway panel fill for primary buttons in both themes', () => {
    expect(lightTokens['--color-background-inverse']).toBe('#df3502');
    expect(darkTokens['--color-background-inverse']).toBe('#df3502');
  });

  it('does not load fonts from third-party CDNs', () => {
    expect(lightTokens['--font-sans']).not.toContain('Cash Sans');
  });
});
