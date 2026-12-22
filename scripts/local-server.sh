#!/usr/bin/env bash
#
# Local test server for Citrana (static files, no build step).
# Downloads standalone CPython into .build/ — no system Python required.
# Host tools only: curl, tar, shasum (all ship with macOS).
#
# Usage (from repo root):
#   ./scripts/local-server.sh                # serve on http://localhost:8080
#   ./scripts/local-server.sh --open         # also open the default browser
#   ./scripts/local-server.sh --port 9000    # use another port
#   ./scripts/local-server.sh --analytics    # allow Google Analytics / Tag Manager
#   ./scripts/local-server.sh --clean        # remove .build/
#

set -euo pipefail

DEFAULT_PORT=8080

# shellcheck source=lib/common.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

usage() {
  cat <<EOF
Local test server for Citrana.

Usage:
  ./scripts/local-server.sh                Serve on http://localhost:${DEFAULT_PORT}
  ./scripts/local-server.sh --open         Also open the default browser
  ./scripts/local-server.sh --port <port>  Use another port
  ./scripts/local-server.sh --analytics    Allow Google Analytics / Tag Manager
  ./scripts/local-server.sh --clean        Remove .build/ (Python, test tools, browsers)
  ./scripts/local-server.sh --help

EOF
}

run_server() {
  local python="$1/$BUILD_DIR/python/bin/python3"
  exec "$python" -I - "$@" <<'PY'
import functools
import http.server
import sys
import webbrowser

root = sys.argv[1]
port = int(sys.argv[2])
open_browser = sys.argv[3] == "1"
analytics = sys.argv[4] == "1"


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Always serve the latest edit, never a cached copy.
        self.send_header("Cache-Control", "no-store")
        if not analytics:
            self.send_header("Content-Security-Policy", "script-src 'self' 'unsafe-inline'; frame-src 'none'")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        # Keep the terminal quiet; errors are still reported.
        pass

    def send_error(self, code, message=None, explain=None):
        # Name the file, so a missing one is easy to find.
        print(f"[{int(code)}] {getattr(self, 'path', '?')}", flush=True)
        super().send_error(code, message, explain)

    def log_error(self, *args):
        pass


try:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=root))
except OSError as error:
    sys.exit(f"[ERROR] Could not start on port {port}: {error.strerror}. Try another port with --port.")

url = f"http://localhost:{port}/"
print(f"[SUCCESS] Citrana is running at {url}", flush=True)
if open_browser:
    webbrowser.open(url)

try:
    server.serve_forever()
except KeyboardInterrupt:
    print("\n[INFO] Server stopped")
PY
}

main() {
  local root port="$DEFAULT_PORT" open_browser=0 analytics=0
  root="$(get_project_root)"

  while [ "$#" -gt 0 ]; do
    case "$1" in
      --port|-p)
        port="${2:-}"
        if ! [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] || [ "$port" -gt 65535 ]; then
          print_error "--port needs a number between 1 and 65535"
          exit 1
        fi
        shift 2
        ;;
      --open|-o)   open_browser=1; shift ;;
      --analytics) analytics=1; shift ;;
      --clean|-c)  run_clean "$root"; exit 0 ;;
      --help|-h)   usage; exit 0 ;;
      *)
        print_error "Unknown option: $1"
        usage
        exit 1
        ;;
    esac
  done

  if [ ! -f "$root/index.html" ]; then
    print_error "index.html not found in $root"
    exit 1
  fi

  bootstrap_python "$root"

  print_status "Serving $root (Ctrl+C to stop)..."
  if [ "$analytics" -eq 0 ]; then
    print_status "Google Analytics is blocked, so testing does not affect the live statistics"
  fi

  run_server "$root" "$port" "$open_browser" "$analytics"
}

main "$@"
