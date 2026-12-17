#!/usr/bin/env sh
# Builds ClipNote's macOS icon set from two source PNGs, using only macOS tools.
#
#   make-macos-icons.sh <app-icon-1024.png> <tray-glyph.png> [out-dir]
#
# app-icon: square, at least 1024x1024, with its own background (macOS does not round it).
# tray-glyph: black shape on a transparent background, at least 44x44 (menu bar template).
# out-dir defaults to src/images. Writes icon.icns, icon.png, iconTemplate.png and
# iconTemplate@2x.png.
set -eu

[ "$#" -ge 2 ] || { echo "usage: $0 <app-icon.png> <tray-glyph.png> [out-dir]" >&2; exit 2; }
app_icon=$1
tray_glyph=$2
out_dir=${3:-"$(dirname "$0")/../src/images"}

dimension() { sips -g "$1" "$2" | awk -v key="$1" '$1 == key ":" { print $2 }'; }

width=$(dimension pixelWidth "$app_icon")
height=$(dimension pixelHeight "$app_icon")
[ "$width" = "$height" ] && [ "$width" -ge 1024 ] || {
  echo "the app icon must be square and at least 1024x1024 (got ${width}x${height})" >&2
  exit 1
}
[ "$(dimension pixelWidth "$tray_glyph")" -ge 44 ] || {
  echo "the tray glyph must be at least 44x44" >&2
  exit 1
}

mkdir -p "$out_dir"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
iconset="$work/icon.iconset"
mkdir "$iconset"

resize() { sips -z "$1" "$1" "$2" --out "$3" >/dev/null; }

for size in 16 32 128 256 512; do
  resize "$size" "$app_icon" "$iconset/icon_${size}x${size}.png"
  resize "$((size * 2))" "$app_icon" "$iconset/icon_${size}x${size}@2x.png"
done

iconutil -c icns "$iconset" -o "$out_dir/icon.icns"
resize 1024 "$app_icon" "$out_dir/icon.png"
resize 22 "$tray_glyph" "$out_dir/iconTemplate.png"
resize 44 "$tray_glyph" "$out_dir/iconTemplate@2x.png"
echo "wrote icon.icns, icon.png, iconTemplate.png, iconTemplate@2x.png to $out_dir"
