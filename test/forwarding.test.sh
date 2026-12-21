#!/usr/bin/env bash
# Runs the built image against an echo upstream and checks what nginx forwards.
# IMAGE=<ref> bash test/forwarding.test.sh   (docker required; CI only)
set -euo pipefail
IMAGE=${IMAGE:?set IMAGE}
HOST=dash.example.test
WORK=$(mktemp -d)
fail=0
pass() { echo "ok   $1"; }
bad()  { echo "FAIL $1"; fail=1; }
cleanup() { docker rm -f nj-dash >/dev/null 2>&1 || true; kill "${ECHO_PID:-0}" 2>/dev/null || true; rm -rf "$WORK"; }
trap cleanup EXIT

# Echo upstream: every request is answered with JSON {method, path, headers:[[k,v]...]} and logged.
cat > "$WORK/echo.py" <<'PY'
import json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
log = open(sys.argv[1], "a", buffering=1)
class H(BaseHTTPRequestHandler):
    def handle_any(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = {"method": self.command, "path": self.path, "headers": [[k, v] for k, v in self.headers.items()], "body": self.rfile.read(n).decode()}
        out = json.dumps(body).encode()
        log.write(out.decode() + "\n")
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)
    do_GET = do_POST = do_PUT = do_DELETE = do_PATCH = handle_any
    def log_message(self, *a): pass
ThreadingHTTPServer(("127.0.0.1", 9000), H).serve_forever()
PY
: > "$WORK/seen.log"
python3 "$WORK/echo.py" "$WORK/seen.log" & ECHO_PID=$!

# Missing API_UPSTREAM must stop the container.
if docker run --rm --read-only --tmpfs /tmp "$IMAGE" >/dev/null 2>&1; then bad "starts without API_UPSTREAM"; else pass "refuses to start without API_UPSTREAM"; fi

# Read-only root, /tmp writable: the runtime contract the chart relies on.
docker run -d --name nj-dash --network host --read-only --tmpfs /tmp -e API_UPSTREAM=http://127.0.0.1:9000 "$IMAGE" >/dev/null
for _ in $(seq 30); do curl -fs -o /dev/null http://127.0.0.1:8080/ && break; sleep 1; done
curl -fs -o /dev/null http://127.0.0.1:8080/ || { docker logs nj-dash; echo "FAIL not serving"; exit 1; }

hdr() { python3 -c 'import sys,json; d=json.load(sys.stdin); print("\n".join(v for k,v in d["headers"] if k.lower()==sys.argv[1]))' "$1"; }

R=$(curl -fs -H "Host: $HOST" -H 'X-Real-IP: 6.6.6.6' -H 'CF-Connecting-IP: 203.0.113.7' -H 'X-Forwarded-For: 7.7.7.7, 8.8.8.8' http://127.0.0.1:8080/api/v1/x)
[ "$(hdr host <<<"$R")" = "$HOST" ] && pass "Host forwarded unchanged" || bad "Host: $(hdr host <<<"$R")"
[ "$(hdr x-real-ip <<<"$R")" = "203.0.113.7" ] && pass "X-Real-IP is CF-Connecting-IP, client X-Real-IP dropped" || bad "X-Real-IP: $(hdr x-real-ip <<<"$R")"
[ -z "$(hdr x-forwarded-for <<<"$R")" ] && pass "client X-Forwarded-For stripped" || bad "X-Forwarded-For: $(hdr x-forwarded-for <<<"$R")"

R=$(curl -fs -H 'X-Real-IP: 6.6.6.6' http://127.0.0.1:8080/api/v1/x)
[ -z "$(hdr x-real-ip <<<"$R")" ] && pass "no CF-Connecting-IP: no X-Real-IP at all (client value not passed)" || bad "X-Real-IP without CF: $(hdr x-real-ip <<<"$R")"

R=$(curl -fs -X POST -H "Host: $HOST" -H "Origin: http://$HOST" -H 'Content-Type: application/json' -H 'CF-Connecting-IP: 203.0.113.9' -d '{"username":"a","password":"b"}' http://127.0.0.1:8080/api/v1/auth/login)
[ "$(hdr host <<<"$R")" = "$HOST" ] && [ "$(hdr origin <<<"$R")" = "http://$HOST" ] && [ "$(hdr x-real-ip <<<"$R")" = "203.0.113.9" ] \
  && pass "POST /api/v1/auth/login keeps Host and Origin" || bad "login forwarding: $R"

R=$(curl -fs -H 'CF-Connecting-IP: 203.0.113.7' http://127.0.0.1:8080/api/v1/incidents/1/events)
[ "$(hdr x-real-ip <<<"$R")" = "203.0.113.7" ] && pass "events stream location sets the same headers" || bad "events: $R"

: > "$WORK/seen.log"
for p in /alert /health /vm/heartbeat; do
  code=$(curl -s -o "$WORK/body" -w '%{http_code}' -X POST "http://127.0.0.1:8080$p")
  # POST to a static location is 405 in nginx; GET gets the SPA. Either way, never the agent.
  gcode=$(curl -s -o "$WORK/body" -w '%{http_code}' "http://127.0.0.1:8080$p")
  { [ "$gcode" = 200 ] && grep -q '<div id="root">' "$WORK/body"; } && pass "GET $p is the SPA ($code on POST)" || bad "GET $p -> $gcode"
done
[ ! -s "$WORK/seen.log" ] && pass "/alert, /health, /vm/heartbeat never reached the upstream" || bad "upstream saw: $(cat "$WORK/seen.log")"

for p in /api/v2/x /api/x /api/; do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8080$p")" = 404 ] && pass "$p is 404" || bad "$p not 404"
done
[ ! -s "$WORK/seen.log" ] && pass "no /api/ path outside /api/v1/ reached the upstream" || bad "upstream saw: $(cat "$WORK/seen.log")"

H=$(curl -sI http://127.0.0.1:8080/)
grep -qi "^content-security-policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" <<<"$H" && pass "CSP on /" || bad "CSP missing on /"
grep -qi '^cache-control: no-store' <<<"$H" && pass "index.html no-store" || bad "index.html cache"
A=$(grep -o '/assets/[^"]*\.js' <(curl -s http://127.0.0.1:8080/) | head -1)
curl -sI "http://127.0.0.1:8080$A" | grep -qi 'cache-control: public, max-age=31536000, immutable' && pass "assets immutable" || bad "assets cache"
curl -sI http://127.0.0.1:8080/api/v2/x | grep -qi '^content-security-policy' && pass "CSP on 404" || bad "CSP missing on 404"

[ "$fail" = 0 ] && echo "all forwarding checks passed" || { docker logs nj-dash | tail -20; exit 1; }
