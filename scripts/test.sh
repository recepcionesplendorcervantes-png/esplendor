#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

for script in guide.js staff-auth.js languages.js requests.js qrcode.js demo-backend.js index.js recepcion.js; do
  node --check "$script"
done
python3 scripts/check-assets.py
node --test tests/*.test.js
