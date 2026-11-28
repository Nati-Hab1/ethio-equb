#!/usr/bin/env bash
# Starts a throwaway local validator with the built Equb program, runs the
# chain->server->DB integration test, then stops the validator.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
PROGRAM_ID=FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM
LEDGER=$(mktemp -d)
solana-test-validator --reset --quiet --ledger "$LEDGER" \
  --bpf-program "$PROGRAM_ID" anchor/target/deploy/equb.so > /dev/null 2>&1 &
VALIDATOR=$!
trap 'kill $VALIDATOR 2>/dev/null; rm -rf "$LEDGER"' EXIT
until curl -s -X POST -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' http://127.0.0.1:8899 | grep -q ok; do sleep 1; done
sleep 2
npx vitest run --config vitest.solana.config.mts "$@"
