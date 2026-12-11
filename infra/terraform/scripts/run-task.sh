#!/usr/bin/env bash
# Usage: run-task.sh [--env KEY=VALUE]... -- <command...>
# Runs one `ops` task (api image, ARM64) in a public subnet with the app SG, waits until it STOPS
# (max 20 min), prints the log tail and exits with the container's exit code.
# --env overrides one environment variable by name (e.g. --env NODE_ENV=local). Values given here are
# not printed by this script.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TF_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
export AWS_REGION="${AWS_REGION:-ap-southeast-1}"

usage() { echo "usage: run-task.sh [--env KEY=VALUE]... -- <command...>" >&2; exit 2; }

env_json='[]'
while [[ $# -gt 0 ]]; do
  case "$1" in
    --env)
      [[ $# -ge 2 && "$2" == *=* ]] || usage
      env_json="$(jq -c --arg k "${2%%=*}" --arg v "${2#*=}" '. + [{name: $k, value: $v}]' <<<"$env_json")"
      shift 2
      ;;
    --) shift; break ;;
    *) usage ;;
  esac
done
[[ $# -gt 0 ]] || usage
command_json="$(jq -cn '$ARGS.positional' --args -- "$@")"  # -- : command flags (e.g. -d) are not jq options

tf_out() { terraform -chdir="$TF_DIR" output -raw "$1"; }
cluster="$(tf_out cluster_name)"
task_def="$(tf_out ops_task_definition)"
container="$(tf_out ops_container_name)"
log_group="$(tf_out log_group)"
log_prefix="$(tf_out log_stream_prefix)"
subnets="$(terraform -chdir="$TF_DIR" output -json public_subnet_ids | jq -r 'join(",")')"
app_sg="$(terraform -chdir="$TF_DIR" output -json security_group_ids | jq -r '.app')"

overrides="$(jq -cn --arg c "$container" --argjson cmd "$command_json" --argjson env "$env_json" \
  '{containerOverrides: [{name: $c, command: $cmd, environment: $env}]}')"

run_json="$(aws ecs run-task \
  --cluster "$cluster" \
  --task-definition "$task_def" \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[$subnets],securityGroups=[$app_sg],assignPublicIp=ENABLED}" \
  --overrides "$overrides" \
  --output json)"

task_arn="$(jq -r '.tasks[0].taskArn // empty' <<<"$run_json")"
if [[ -z "$task_arn" ]]; then
  echo "run-task.sh: run-task failed: $(jq -c '.failures' <<<"$run_json")" >&2
  exit 1
fi
echo "task: $task_arn"
echo "command: $*"

deadline=$((SECONDS + 1200))
status=""
while [[ "$status" != "STOPPED" ]]; do
  if (( SECONDS > deadline )); then
    echo "run-task.sh: task not STOPPED after 20 min: $task_arn" >&2
    exit 1
  fi
  sleep 10
  status="$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task_arn" --query 'tasks[0].lastStatus' --output text)"
done

task_json="$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task_arn" --output json)"
exit_code="$(jq -r --arg c "$container" '.tasks[0].containers[] | select(.name == $c) | .exitCode // empty' <<<"$task_json")"

task_id="${task_arn##*/}"
echo "--- log tail ($log_group $log_prefix/$container/$task_id)"
aws logs get-log-events \
  --log-group-name "$log_group" \
  --log-stream-name "$log_prefix/$container/$task_id" \
  --limit 100 \
  --query 'events[].message' \
  --output json | jq -r '.[]' || echo "run-task.sh: log tail failed (error above) — the exit code below still stands" >&2
echo "---"

if [[ -z "$exit_code" ]]; then
  echo "run-task.sh: no exit code — $(jq -r '.tasks[0].stoppedReason' <<<"$task_json")" >&2
  exit 1
fi
echo "exit code: $exit_code"
exit "$exit_code"
