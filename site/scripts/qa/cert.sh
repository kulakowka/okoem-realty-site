#!/usr/bin/env bash
# Самоподписанный сертификат для h2.mjs (60 §60.15.1, qa:cert): SAN localhost, 127.0.0.1; в git не попадает (*.pem).
# iOS Simulator: xcrun simctl keychain booted add-root-cert scripts/qa/cert.pem
set -euo pipefail
cd "$(dirname "$0")"
openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 825 -keyout key.pem -out cert.pem \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" 2>/dev/null
echo "✓ scripts/qa/{key,cert}.pem"
