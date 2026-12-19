#!/usr/bin/env bash
# Installs packages and creates the demo accounts once, when the Codespace is created.
set -e
npm ci
mkdir -p data
if [ ! -s data/admin-password.txt ]; then
  node -e "process.stdout.write(require('crypto').randomBytes(9).toString('base64url'))" > data/admin-password.txt
fi
ADMIN_PASSWORD="$(cat data/admin-password.txt)" node --no-warnings seed.js --demo
