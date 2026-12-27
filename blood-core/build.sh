#!/bin/sh
set -eu
cd "$(dirname "$0")"
blood --version | grep '^blood 0\.0\.24\b'
mkdir -p .run
dir=$(mktemp -d "$PWD/.run/wasm-XXXXXX")
mkdir "$dir/src"
cp wasm/package.blood "$dir"
cp wasm/exports.blood wasm/lexicon.blood "$dir/src"
for file in deal play rules score search shop stage turn; do
  cp "src/$file.blood" "$dir/src"
done
(cd "$dir" && blood lint && blood build --release --target wasm32-unknown-unknown --emit cdylib -o ../frantic.wasm)
hash=$(sha256sum .run/frantic.wasm | cut -c1-12)
asset="frantic-$hash.wasm"
install -m 644 .run/frantic.wasm "../public/$asset"
sed -i -E "s/frantic-[a-f0-9]{12}\.wasm/$asset/g" ../worker.js ../public/blood.js ../public/index.html
