#!/bin/sh
# A set-but-empty API_UPSTREAM would render an empty proxy_pass (unset is left as the literal text); refuse both.
if [ -z "${API_UPSTREAM:-}" ]; then
  echo "05-require-upstream: API_UPSTREAM is not set (e.g. http://devops-ai-agent.devops-tools:3000)" >&2
  exit 1
fi
