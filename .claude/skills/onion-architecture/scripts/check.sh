#!/usr/bin/env bash
# Onion Architecture check for server/ + reviewer-core/.
#   check.sh            fail only on NEW violations (baseline = server/.onion-known-violations.json)
#   check.sh --all      show every violation, including the baseline
#   check.sh --baseline regenerate the baseline (only after a deliberate cleanup!)
set -euo pipefail
SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SKILL_DIR/../../../../server"
CONFIG="$SKILL_DIR/onion.depcruise.cjs"
BASELINE=".onion-known-violations.json"
TARGETS=(src ../reviewer-core/src)

case "${1:-}" in
  --baseline) pnpm exec depcruise "${TARGETS[@]}" --config "$CONFIG" --output-type baseline > "$BASELINE"
              echo "baseline written: server/$BASELINE" ;;
  --all)      pnpm exec depcruise "${TARGETS[@]}" --config "$CONFIG" --output-type err-long ;;
  *)          if [[ -f "$BASELINE" ]]; then
                pnpm exec depcruise "${TARGETS[@]}" --config "$CONFIG" --ignore-known "$BASELINE" --output-type err-long
              else
                pnpm exec depcruise "${TARGETS[@]}" --config "$CONFIG" --output-type err-long
              fi ;;
esac
