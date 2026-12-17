/**
 * Replaces the product name in UI messages at compile time, so the source strings stay
 * identical to upstream goose and merges do not conflict.
 *
 * The standalone words `goose` and `Goose` change, and the `goose://` scheme becomes
 * `clipnote://`. Paths, env vars and file names (`~/.config/goose`, `GOOSE_*`,
 * `.goosehints`) are left alone.
 */
const BRAND = 'ClipNote';
const STANDALONE_GOOSE = /(?<![\w./:@~-])[Gg]oose(?![\w/:@-]|\.\w)/g;

function brandMessage(text) {
  return text.replace(/goose:\/\//g, 'clipnote://').replace(STANDALONE_GOOSE, BRAND);
}

function brandMessages(messages) {
  return Object.fromEntries(
    Object.entries(messages).map(([id, entry]) => [
      id,
      typeof entry.defaultMessage === 'string'
        ? { ...entry, defaultMessage: brandMessage(entry.defaultMessage) }
        : entry,
    ])
  );
}

module.exports = { BRAND, brandMessage, brandMessages };
