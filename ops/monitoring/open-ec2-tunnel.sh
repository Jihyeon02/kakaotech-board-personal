#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
repo_root=$(CDPATH= cd -- "$script_dir/../.." && pwd)
env_file="$repo_root/.env.monitoring"
if [ -f "$env_file" ]; then
  set -a
  . "$env_file"
  set +a
fi

if [ "$#" -gt 2 ]; then
  echo "Usage: $0 [ssh-user@ec2-host-or-ssh-alias] [identity-file]" >&2
  exit 2
fi

target=${1:-${EC2_SSH_TARGET:-}}
identity_file=${2:-${EC2_SSH_KEY:-}}
if [ -z "$target" ]; then
  echo "Set EC2_SSH_TARGET in .env.monitoring or pass it as the first argument." >&2
  exit 2
fi

set -- \
  -N -T \
  -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=30 \
  -o ServerAliveCountMax=3 \
  -L 127.0.0.1:18080:127.0.0.1:8080 \
  -L 127.0.0.1:19104:127.0.0.1:9104 \
  -L 127.0.0.1:19105:127.0.0.1:8081 \
  -R 127.0.0.1:13100:127.0.0.1:3100
if [ -n "$identity_file" ]; then
  if [ ! -f "$identity_file" ]; then
    echo "SSH identity file not found: $identity_file" >&2
    exit 2
  fi
  set -- -i "$identity_file" -o IdentitiesOnly=yes "$@"
fi

port_is_listening() {
  lsof -nP -t -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

remote_loki_forward_is_ready() {
  if [ -n "$identity_file" ]; then
    ssh -i "$identity_file" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=3 \
      "$target" 'curl --max-time 3 -fsS http://127.0.0.1:13100/ready >/dev/null'
  else
    ssh -o BatchMode=yes -o ConnectTimeout=3 \
      "$target" 'curl --max-time 3 -fsS http://127.0.0.1:13100/ready >/dev/null'
  fi
}

if port_is_listening 18080 || port_is_listening 19104 || port_is_listening 19105; then
  if curl --max-time 3 -fsS http://127.0.0.1:18080/actuator/health 2>/dev/null \
    | grep -q '"status":"UP"'; then
    echo "Backend SSH tunnel is already responding on 127.0.0.1:18080."
    if curl --max-time 3 -fsS http://127.0.0.1:19104/metrics 2>/dev/null \
      | grep -q '^mysql_up 1'; then
      echo "MySQL exporter is also responding on 127.0.0.1:19104."
      if ! port_is_listening 19105; then
        echo "This SSH tunnel predates the cAdvisor forward. Stop it and restart this script to add 127.0.0.1:19105." >&2
        exit 1
      fi
      if curl --max-time 3 -fsS http://127.0.0.1:19105/metrics 2>/dev/null \
        | grep -q '^container_cpu_usage_seconds_total'; then
        echo "cAdvisor is also responding on 127.0.0.1:19105."
        if remote_loki_forward_is_ready; then
          echo "The reverse SSH tunnel to local Loki is also responding on EC2 port 13100."
          exit 0
        fi
        echo "This SSH tunnel predates the Loki reverse forward. Stop it, start local Loki, then restart this script to add 127.0.0.1:13100 on EC2." >&2
        exit 1
      fi
      echo "cAdvisor is unavailable through 127.0.0.1:19105. Check that the EC2 Compose deployment includes cadvisor and that it is running." >&2
      exit 1
    fi
    echo "MySQL exporter is unavailable through 127.0.0.1:19104. Check that the EC2 Compose deployment includes mysql-exporter and that it is running." >&2
    exit 1
  fi

  echo "A tunnel port is already in use, but the backend health check failed. Inspect listeners with lsof -nP -iTCP:18080 -iTCP:19104 -iTCP:19105 -sTCP:LISTEN." >&2
  exit 1
fi

if ! curl --max-time 3 -fsS http://127.0.0.1:3100/ready >/dev/null 2>&1; then
  echo "Local Loki is not responding on 127.0.0.1:3100. Start docker-compose.monitoring.local.yml before opening the SSH tunnel." >&2
  exit 1
fi

echo "Opening SSH tunnels for backend metrics and container logs. Keep this terminal open."
exec ssh "$@" "$target"
