#!/usr/bin/env bash
# Build a static export for the root of the admin hostname. CloudFront should proxy /api/* to the
# Goocart backend so browser cookies stay same-origin.
set -euo pipefail
cd "$(dirname "$0")/.."

API_BACKUP=""
cleanup() {
  if [[ -n "${API_BACKUP}" && -d "${API_BACKUP}" && ! -e app/api ]]; then
    mv "${API_BACKUP}" app/api
  fi
}
trap cleanup EXIT

if [[ -d app/api ]]; then
  API_BACKUP="$(mktemp -d)/api"
  mv app/api "${API_BACKUP}"
fi

rm -rf out .next
STATIC_EXPORT=1 npm run build

echo "Static export ready in ./out"
