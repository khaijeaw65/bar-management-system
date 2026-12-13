#!/usr/bin/env bash
# Usage: DOMAIN_NAME=<domain> push-web.sh
# Builds the web image (linux/arm64) from the committed tree at HEAD and pushes it to ECR bar-dev-web with
# two tags: <git short sha> and dev (moving; the web task definition uses it). NEXT_PUBLIC_* values are
# baked in at build: API at https://api.<domain>/api, demo login on (DR-038). The QR base URL is left unset
# (falls back to the page origin = https://pos.<domain>). Uncommitted files are NOT in the image.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TF_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel)"
export AWS_REGION="${AWS_REGION:-ap-southeast-1}"

[[ -n "${DOMAIN_NAME:-}" ]] || { echo "push-web.sh: DOMAIN_NAME is not set (e.g. DOMAIN_NAME=example.com)" >&2; exit 1; }

repo_url="$(terraform -chdir="$TF_DIR" output -raw ecr_web_url)"
registry="${repo_url%%/*}"
sha="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"

if [[ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]]; then
  echo "push-web.sh: uncommitted or untracked files are not in the image — building HEAD $sha" >&2
fi

# Turnstile site key (public, baked into the bundle): env var first, else app/frontend/.env.local.
site_key="${NEXT_PUBLIC_TURNSTILE_SITE_KEY:-}"
if [[ -z "$site_key" && -f "$REPO_ROOT/app/frontend/.env.local" ]]; then
  site_key="$(sed -n 's/^NEXT_PUBLIC_TURNSTILE_SITE_KEY=//p' "$REPO_ROOT/app/frontend/.env.local" | head -n 1)"
fi
[[ -n "$site_key" ]] || echo "push-web.sh: NEXT_PUBLIC_TURNSTILE_SITE_KEY is empty — public forms will show the bot-check-unavailable text" >&2

aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"

git -C "$REPO_ROOT" archive --format=tar HEAD |
  docker build --platform linux/arm64 -f infra/docker/web.Dockerfile \
    --build-arg "NEXT_PUBLIC_API_URL=https://api.$DOMAIN_NAME/api" \
    --build-arg "NEXT_PUBLIC_DEMO_LOGIN=enabled" \
    --build-arg "NEXT_PUBLIC_TURNSTILE_SITE_KEY=$site_key" \
    -t "$repo_url:$sha" -t "$repo_url:dev" -

docker push "$repo_url:$sha"
docker push "$repo_url:dev"
echo "pushed $repo_url:$sha and :dev"
