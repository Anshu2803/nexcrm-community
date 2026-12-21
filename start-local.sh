#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo 'A local host needs Node 24.14 or newer from https://nodejs.org/. Employees can use the company address in Chrome.'
  exit 1
fi
umask 077
if [ -f app/launch.mjs ]; then cd app; fi
exec node launch.mjs "${1:-local}"
