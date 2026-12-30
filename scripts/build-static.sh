#!/usr/bin/env bash
set -euo pipefail

# The production Admin host is static HTML behind Nginx. Nginx forwards /api
# directly to goocart-backend, so Next's local catch-all proxy must not be part
# of an `output: export` build. Next static export supports only static GET
# handlers, while this local proxy also exposes POST/PUT/PATCH/DELETE.
route='app/api/[...path]/route.ts'
disabled='app/api/[...path]/route.ts.static-disabled'

if [[ -f "$route" ]]; then
  mv "$route" "$disabled"
  restore() {
    mv "$disabled" "$route"
  }
  trap restore EXIT
fi

export STATIC_EXPORT=1
npx next build --webpack
