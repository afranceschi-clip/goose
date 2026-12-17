const test = require('node:test');
const assert = require('node:assert/strict');
const { brandMessage, brandMessages } = require('./clipnote-brand');

test('replaces the standalone product name', () => {
  const cases = [
    ['Welcome to goose', 'Welcome to ClipNote'],
    ['Goose is thinking', 'ClipNote is thinking'],
    ['start using goose.', 'start using ClipNote.'],
    ["Goose's settings", "ClipNote's settings"],
    ['Ask goose, then goose answers', 'Ask ClipNote, then ClipNote answers'],
  ];
  for (const [input, want] of cases) assert.equal(brandMessage(input), want, input);
});

test('rewrites the deeplink scheme', () => {
  assert.equal(brandMessage('Paste goose://recipe?config=abc'), 'Paste clipnote://recipe?config=abc');
});

test('keeps paths, protocols, env vars and file names', () => {
  const cases = [
    'Put it in ~/.config/goose',
    '/home/goose/workspace',
    'Use .goosehints for hints',
    'Set GOOSE_ALLOWLIST first',
    'Look in .goose/skills/',
    'Edit goose.yaml',
    'Run goose-cli',
  ];
  for (const input of cases) assert.equal(brandMessage(input), input, input);
});

test('leaves non-string and placeholder messages intact', () => {
  const out = brandMessages({
    a: { defaultMessage: 'Hi goose {name}' },
    b: { defaultMessage: 42 },
  });
  assert.equal(out.a.defaultMessage, 'Hi ClipNote {name}');
  assert.equal(out.b.defaultMessage, 42);
});
