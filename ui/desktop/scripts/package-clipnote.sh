#!/usr/bin/env bash
# Builds an unsigned (ad hoc) ClipNote.app for macOS and zips it.
#
#   package-clipnote.sh <stage|prod>
#
# The gateway URL is baked into the app. Output: out/ClipNote-darwin-<arch>/ClipNote.zip
# Open it on another Mac with right click > Open (the app is not notarized).
set -eu

case "${1:-}" in
  stage) gateway_url=https://ai-gateway.stagepayclip.io ;;
  prod) gateway_url=https://ai-gateway.payclip.io ;;
  *) echo "usage: $0 <stage|prod>" >&2; exit 2 ;;
esac

root=$(cd "$(dirname "$0")/../../.." && pwd)
desktop="$root/ui/desktop"
case "$(uname -m)" in
  arm64) arch=arm64 ;;
  x86_64) arch=x64 ;;
  *) echo "unsupported architecture $(uname -m)" >&2; exit 1 ;;
esac

cd "$root"
source bin/activate-hermit
cargo build --release -p goose-cli --bin goose
mkdir -p "$desktop/src/bin"
rm -f "$desktop/src/bin/goose"
cp -p target/release/goose "$desktop/src/bin/goose"

cd "$desktop"
pnpm install
VITE_CLIPNOTE_GATEWAY_URL=$gateway_url pnpm run package

app_dir="out/ClipNote-darwin-$arch"
[ -d "$app_dir/ClipNote.app" ] || { echo "$app_dir/ClipNote.app was not produced" >&2; exit 1; }
codesign --force --deep --sign - --entitlements entitlements.plist "$app_dir/ClipNote.app"
rm -f "$app_dir/ClipNote.zip"
(cd "$app_dir" && ditto -c -k --sequesterRsrc --keepParent ClipNote.app ClipNote.zip)
echo "Built $desktop/$app_dir/ClipNote.app and ClipNote.zip (gateway: $gateway_url)"
