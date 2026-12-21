#!/bin/sh
# envsubst turns an unset API_UPSTREAM into an empty proxy_pass; refuse to start instead.
if [ -z "${API_UPSTREAM:-}" ]; then
  echo "05-require-upstream: API_UPSTREAM is not set (e.g. http://devops-ai-agent.devops-tools:3000)" >&2
  exit 1
fi
