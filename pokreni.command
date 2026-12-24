#!/bin/zsh
# Pokreće aplikaciju Linija i otvara je u pregledniku.
cd "$(dirname "$0")" || exit 1
if ! command -v npm >/dev/null; then echo "Instaliraj Node.js s https://nodejs.org pa pokreni ponovno."; exit 1; fi
[ -d node_modules ] || npm ci || exit 1
npm run dev -- --open
