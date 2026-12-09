#!/usr/bin/env bash
# Usage: push-api.sh
# Builds the api image (linux/arm64 — Fargate ARM64, P9) from the committed tree at HEAD and pushes it to
# ECR bar-dev-api with two tags: <git short sha> (traceable) and dev (moving; the task definitions use it, P12).
# The context is `git archive HEAD`, so untracked files (.terraform caches, .env) never reach the build and
# the sha tag is exactly what was built. Uncommitted changes and new untracked files (e.g. a new migration)
# are NOT in the image — commit them first.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TF_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel)"
export AWS_REGION="${AWS_REGION:-ap-southeast-1}"

repo_url="$(terraform -chdir="$TF_DIR" output -raw ecr_api_url)"
registry="${repo_url%%/*}"
sha="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"

if [[ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]]; then
  echo "push-api.sh: uncommitted or untracked files are not in the image — building HEAD $sha" >&2
fi

aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"

git -C "$REPO_ROOT" archive --format=tar HEAD |
  docker build --platform linux/arm64 -f infra/docker/api.Dockerfile -t "$repo_url:$sha" -t "$repo_url:dev" -

docker push "$repo_url:$sha"
docker push "$repo_url:dev"
echo "pushed $repo_url:$sha and :dev"
