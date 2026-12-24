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
all_log = open(sys.argv[2], "a", buffering=1)
class H(BaseHTTPRequestHandler):
    def handle_any(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = {"method": self.command, "path": self.path, "headers": [[k, v] for k, v in self.headers.items()], "body": self.rfile.read(n).decode()}
        out = json.dumps(body).encode()
        log.write(out.decode() + "\n"); all_log.write(out.decode() + "\n")
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "public, max-age=60")  # nginx must replace this, not add to it
        self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)
    do_GET = do_POST = do_PUT = do_DELETE = do_PATCH = handle_any
    def log_message(self, *a): pass
ThreadingHTTPServer(("127.0.0.1", 9000), H).serve_forever()
PY
: > "$WORK/seen.log"
python3 "$WORK/echo.py" "$WORK/seen.log" "$WORK/all.log" & ECHO_PID=$!

# Unset or empty API_UPSTREAM must stop the container, with the guard's own message.
out=$(timeout 60 docker run --rm --read-only --tmpfs /tmp "$IMAGE" 2>&1) && bad "starts without API_UPSTREAM" || { grep -q 'API_UPSTREAM is not set' <<<"$out" && pass "refuses to start without API_UPSTREAM" || bad "unset: no guard message"; }
out=$(timeout 60 docker run --rm --read-only --tmpfs /tmp -e API_UPSTREAM= "$IMAGE" 2>&1) && bad "starts with empty API_UPSTREAM" || { grep -q 'API_UPSTREAM is not set' <<<"$out" && pass "refuses to start with empty API_UPSTREAM" || bad "empty: no guard message"; }

# Read-only root, /tmp writable: the runtime contract the chart relies on.
docker run -d --name nj-dash --network host --read-only --tmpfs /tmp -e API_UPSTREAM=http://127.0.0.1:9000 "$IMAGE" >/dev/null
for _ in $(seq 30); do curl -fs -o /dev/null http://127.0.0.1:8080/ && break; sleep 1; done
curl -fs -o /dev/null http://127.0.0.1:8080/ || { docker logs nj-dash; echo "FAIL not serving"; exit 1; }

hdr() { python3 -c 'import sys,json; d=json.load(sys.stdin); print("\n".join(v for k,v in d["headers"] if k.lower()==sys.argv[1]))' "$1"; }

R=$(curl -fs -H "Host: $HOST" -H 'X-Real-IP: 6.6.6.6' -H 'CF-Connecting-IP: 203.0.113.7' -H 'X-Forwarded-For: 7.7.7.7, 8.8.8.8' http://127.0.0.1:8080/api/v1/x)
[ "$(hdr host <<<"$R")" = "$HOST" ] && pass "Host forwarded unchanged" || bad "Host: $(hdr host <<<"$R")"
[ "$(hdr x-real-ip <<<"$R")" = "203.0.113.7" ] && pass "X-Real-IP is CF-Connecting-IP, client X-Real-IP dropped" || bad "X-Real-IP: $(hdr x-real-ip <<<"$R")"
[ -z "$(hdr x-forwarded-for <<<"$R")" ] && pass "client X-Forwarded-For stripped" || bad "X-Forwarded-For: $(hdr x-forwarded-for <<<"$R")"

R=$(curl -fs -H "Host: $HOST:8443" -H 'X-Forwarded-Proto: https' http://127.0.0.1:8080/api/v1/x)
[ "$(hdr host <<<"$R")" = "$HOST:8443" ] && pass "Host keeps its port" || bad "Host with port: $(hdr host <<<"$R")"
[ -z "$(hdr x-forwarded-proto <<<"$R")" ] && pass "X-Forwarded-Proto not forwarded" || bad "X-Forwarded-Proto forwarded"

R=$(curl -fs -H 'X-Real-IP: 6.6.6.6' http://127.0.0.1:8080/api/v1/x)
[ -z "$(hdr x-real-ip <<<"$R")" ] && pass "no CF-Connecting-IP: no X-Real-IP at all (client value not passed)" || bad "X-Real-IP without CF: $(hdr x-real-ip <<<"$R")"

R=$(curl -fs -X POST -H "Host: $HOST:8443" -H "Origin: http://$HOST:8443" -H 'Content-Type: application/json' -H 'CF-Connecting-IP: 203.0.113.9' -d '{"username":"a","password":"b"}' http://127.0.0.1:8080/api/v1/auth/login)
[ "$(hdr host <<<"$R")" = "$HOST:8443" ] && [ "$(hdr origin <<<"$R")" = "http://$HOST:8443" ] && [ "$(hdr x-real-ip <<<"$R")" = "203.0.113.9" ] \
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
grep -qi "^content-security-policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" <<<"$H" && pass "CSP on /" || bad "CSP missing on /"
grep -qi '^cache-control: no-store' <<<"$H" && pass "index.html no-store" || bad "index.html cache"
A=$(grep -o '/assets/[^"]*\.js' <(curl -s http://127.0.0.1:8080/) | head -1)
curl -sI "http://127.0.0.1:8080$A" | grep -qi 'cache-control: public, max-age=31536000, immutable' && pass "assets immutable" || bad "assets cache"
curl -sI http://127.0.0.1:8080/api/v2/x | grep -qi '^content-security-policy' && pass "CSP on 404" || bad "CSP missing on 404"

# Encoded traversal: nginx would decode it to /api/v1/x/result, proxy_pass sends the raw URI to the agent's /vm/ routes.
for p in '/vm/actions/..%2F..%2Fapi%2Fv1%2Fx/result' '/api/v1/%2e%2e/vm/x' '/api/v1/x%5c..' '/api/v1/a%2Fb'; do
  c=$(curl -s -o "$WORK/body" -w '%{http_code}' -X POST --path-as-is "http://127.0.0.1:8080$p")
  [ "$c" = 400 ] && pass "POST $p -> 400" || bad "POST $p -> $c"
done
curl -sI --path-as-is 'http://127.0.0.1:8080/vm/actions/..%2Fx' | grep -qi '^content-security-policy' && pass "CSP on 400" || bad "CSP missing on 400"

# Unencoded ../: nginx collapses it to match /api/v1/, but the raw path is what would go upstream.
: > "$WORK/seen.log"
for p in '/vm/actions/../../api/v1/x' '/vm/../api/v1/incidents/1/events' '//api/v1/x'; do
  c=$(curl -s -o /dev/null -w '%{http_code}' --path-as-is "http://127.0.0.1:8080$p")
  [ "$c" = 400 ] && pass "GET $p -> 400" || bad "GET $p -> $c"
done
[ ! -s "$WORK/seen.log" ] && pass "no unencoded traversal reached the upstream" || bad "upstream saw: $(cat "$WORK/seen.log")"

# Bodies: 16k, the agent's own cap.
post() { head -c "$1" /dev/zero | tr '\0' x | curl -s -o /dev/null -w '%{http_code}' -X POST --data-binary @- http://127.0.0.1:8080/api/v1/auth/login; }
c=$(post 16384); [ "$c" = 200 ] && pass "a 16k body passes" || bad "16k body -> $c"
: > "$WORK/seen.log"
c=$(post 16385); [ "$c" = 413 ] && [ ! -s "$WORK/seen.log" ] && pass "a body over 16k -> 413, never upstream" || bad "body over 16k -> $c"

# Cloudflare reached over plain http: the same URL on https. Every other request is served as is.
to_https() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H "Host: $HOST" "$@"; }
: > "$WORK/seen.log"
r=$(to_https -H 'CF-Visitor: {"scheme":"http"}' 'http://127.0.0.1:8080/incidents/42?tab=rca')
[ "$r" = "301 https://$HOST/incidents/42?tab=rca" ] && pass "CF-Visitor http -> the same URL on https" || bad "CF-Visitor http -> $r"
r=$(to_https -H 'CF-Visitor: {"scheme":"http"}' 'http://127.0.0.1:8080/api/v1/x')
[ "$r" = "301 https://$HOST/api/v1/x" ] && [ ! -s "$WORK/seen.log" ] && pass "the API redirects too, before the upstream" || bad "API with CF-Visitor http -> $r"
r=$(to_https -H 'CF-Visitor: {"scheme":"https"}' http://127.0.0.1:8080/users); [ "$r" = "200 " ] && pass "CF-Visitor https is served" || bad "CF-Visitor https -> $r"
r=$(to_https http://127.0.0.1:8080/users); [ "$r" = "200 " ] && pass "no CF-Visitor (LAN, port-forward) is served" || bad "no CF-Visitor -> $r"

# API answers are never cached: the upstream's own Cache-Control is replaced.
for u in /api/v1/x /api/v1/incidents/1/events; do
  h=$(curl -s -D - -o /dev/null "http://127.0.0.1:8080$u" | tr -d '\r' | grep -i '^cache-control:')
  [ "${h,,}" = "cache-control: no-store" ] && pass "one Cache-Control, no-store, on $u" || bad "cache headers on $u: $h"
done

# Security headers on the SPA, and exactly one CSP and HSTS wherever a location and the server both add headers.
H=$(curl -sI http://127.0.0.1:8080/)
for h in 'x-content-type-options: nosniff' 'referrer-policy: same-origin' 'permissions-policy: camera=(), microphone=(), geolocation=()'; do
  grep -qi "^$h" <<<"$H" && pass "$h on /" || bad "$h missing on /"
done
for u in / /api/v1/x /api/v2/x /assets/nope.js '/vm/actions/..%2Fx'; do
  H=$(curl -sI --path-as-is -H 'CF-Connecting-IP: 203.0.113.7' "http://127.0.0.1:8080$u" | tr -d '\r')
  n=$(grep -ci '^content-security-policy' <<<"$H") || true
  [ "$n" = 1 ] && pass "one CSP header on $u" || bad "$n CSP headers on $u"
  # This host only, 180 days: no includeSubDomains, no preload.
  h=$(grep -i '^strict-transport-security' <<<"$H") || true
  [ "${h,,}" = "strict-transport-security: max-age=15552000" ] && pass "HSTS on $u" || bad "HSTS on $u: $h"
done

# A missing asset must not be cached as immutable (the 404 would stick for a year).
curl -sI http://127.0.0.1:8080/assets/nope.js | grep -qi 'immutable' && bad "missing asset is immutable" || pass "missing asset has no immutable"

# The class: nothing the upstream ever saw, in the whole run, was outside /api/v1/.
python3 -c 'import sys,json
bad=[json.loads(l)["path"] for l in open(sys.argv[1]) if not json.loads(l)["path"].startswith("/api/v1/")]
sys.exit(1 if bad else 0)' "$WORK/all.log" && pass "every path the upstream saw starts with /api/v1/" || bad "upstream saw a path outside /api/v1/: $(cat "$WORK/all.log" | python3 -c 'import sys,json;print([json.loads(l)["path"] for l in sys.stdin])')"

[ "$fail" = 0 ] && echo "all forwarding checks passed" || { docker logs nj-dash | tail -20; exit 1; }
