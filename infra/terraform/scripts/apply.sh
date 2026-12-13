#!/usr/bin/env bash
# Usage: DOMAIN_NAME=<domain> apply.sh <init|apply|plan|plan-destroy> [extra terraform args]
# init        — connect to the state bucket bar-tfstate-<account_id> (partial backend config).
# apply/plan/plan-destroy — export TF_VAR_* from DOMAIN_NAME and the P7 keys of app/backend/.env.
# Never prints a secret value (no set -x; values go only into TF_VAR_* exports).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TF_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$(cd "$TF_DIR/../.." && pwd)/app/backend/.env"
export AWS_REGION="${AWS_REGION:-ap-southeast-1}"

die() { echo "apply.sh: $*" >&2; exit 1; }

# Value of KEY in the .env file: last plain KEY=value line, split on the first '='.
# Exit 1 when the key is absent.
env_value() {
  local line
  line="$(grep -E "^$1=" "$ENV_FILE" | tail -n 1)" || return 1
  printf '%s' "${line#*=}"
}

# export_secret <KEY> <tf var> <required|optional>
export_secret() {
  local value
  if value="$(env_value "$1")"; then :; else value=""; fi
  if [[ -z "$value" && "$3" == "required" ]]; then
    die "$1 is missing or empty in app/backend/.env"
  fi
  export "TF_VAR_$2=$value"
}

export_inputs() {
  [[ -n "${DOMAIN_NAME:-}" ]] || die "DOMAIN_NAME is not set (the Route 53 domain, e.g. DOMAIN_NAME=example.com)"
  [[ -f "$ENV_FILE" ]] || die "app/backend/.env not found"
  export TF_VAR_domain_name="$DOMAIN_NAME"
  export_secret LINE_CHANNEL_ID line_channel_id required
  export_secret LINE_CHANNEL_SECRET line_channel_secret required
  export_secret DEV_OWNER_LINE_SUBS dev_owner_line_subs required
  export_secret EASYSLIP_API_KEY easyslip_api_key optional
  export_secret TURNSTILE_SECRET_KEY turnstile_secret_key optional
  export_secret EXPO_ACCESS_TOKEN expo_access_token optional
}

mode="${1:-}"
[[ $# -gt 0 ]] && shift

case "$mode" in
  init)
    account_id="$(aws sts get-caller-identity --query Account --output text)"
    terraform -chdir="$TF_DIR" init -input=false -backend-config="bucket=bar-tfstate-$account_id" "$@"
    ;;
  apply)
    export_inputs
    terraform -chdir="$TF_DIR" apply -input=false "$@"
    ;;
  plan)
    export_inputs
    terraform -chdir="$TF_DIR" plan -input=false "$@"
    ;;
  plan-destroy)
    export_inputs
    terraform -chdir="$TF_DIR" plan -destroy -input=false "$@"
    ;;
  *)
    die "usage: apply.sh <init|apply|plan|plan-destroy> [terraform args]"
    ;;
esac
