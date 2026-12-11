#!/usr/bin/env bash
# Usage: redeploy.sh <api|web|all>
# Forces a new deployment of the service(s) so they pull the current :dev image, then waits until stable.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TF_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
export AWS_REGION="${AWS_REGION:-ap-southeast-1}"

target="${1:-}"
case "$target" in
  api|web) names=("bar-dev-$target") ;;
  all) names=(bar-dev-api bar-dev-web) ;;
  *) echo "usage: redeploy.sh <api|web|all>" >&2; exit 1 ;;
esac

cluster="$(terraform -chdir="$TF_DIR" output -raw cluster_name)"

for name in "${names[@]}"; do
  aws ecs update-service --cluster "$cluster" --service "$name" --force-new-deployment --query 'service.serviceName' --output text >/dev/null
done

for name in "${names[@]}"; do
  aws ecs wait services-stable --cluster "$cluster" --services "$name" || { echo "redeploy.sh: $name did not become stable" >&2; exit 1; }
  echo "$name stable"
done
