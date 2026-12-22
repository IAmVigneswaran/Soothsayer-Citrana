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

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

DEFAULT_PORT=8080
BUILD_DIR=".build"
PYTHON_RELEASE_TAG="20260510"
PYTHON_VERSION="3.14.5"
# From the release's SHA256SUMS — update together with the version above
PYTHON_SHA256_ARM64="1bb0b3d45448dfe7e916dc62144cfd7d7a611dc6ccf05b8bb71662cc5c2a1ad2"
PYTHON_SHA256_X86_64="38662e526797db4e90b3381706b96821979fece0b536ac14b5c4e1a97e0590d5"

print_status()  { echo -e "${BLUE}[INFO]${NC} $1"; }
print_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
print_error()   { echo -e "${RED}[ERROR]${NC} $1" >&2; }

get_project_root() {
  local script_dir
  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  cd "$script_dir/.." && pwd
}

usage() {
  cat <<EOF
Local test server for Citrana.

Usage:
  ./scripts/local-server.sh                Serve on http://localhost:${DEFAULT_PORT}
  ./scripts/local-server.sh --open         Also open the default browser
  ./scripts/local-server.sh --port <port>  Use another port
  ./scripts/local-server.sh --analytics    Allow Google Analytics / Tag Manager
  ./scripts/local-server.sh --clean        Remove .build/ (the downloaded Python)
  ./scripts/local-server.sh --help

EOF
}

# Download the pinned standalone CPython into .build/python/ (first run only).
bootstrap_python() {
  local build="$1/$BUILD_DIR"
  local marker="$build/.standalone-installed"
  local pin="${PYTHON_VERSION}+${PYTHON_RELEASE_TAG}"

  if [ -x "$build/python/bin/python3" ] && [ "$(cat "$marker" 2>/dev/null)" = "$pin" ]; then
    return 0
  fi

  if [ "$(uname -s)" != "Darwin" ]; then
    print_error "This script supports macOS only"
    exit 1
  fi

  local triplet sha256
  case "$(uname -m)" in
    arm64)  triplet="aarch64-apple-darwin"; sha256="$PYTHON_SHA256_ARM64" ;;
    x86_64) triplet="x86_64-apple-darwin";  sha256="$PYTHON_SHA256_X86_64" ;;
    *)
      print_error "Unsupported macOS architecture: $(uname -m)"
      exit 1
      ;;
  esac

  local asset="cpython-${PYTHON_VERSION}%2B${PYTHON_RELEASE_TAG}-${triplet}-install_only_stripped.tar.gz"
  local url="https://github.com/astral-sh/python-build-standalone/releases/download/${PYTHON_RELEASE_TAG}/${asset}"
  local tarball="$build/python.tar.gz"

  rm -rf "$build/python" "$marker"
  mkdir -p "$build/python"

  print_status "First run: downloading standalone Python ${PYTHON_VERSION} (${triplet})..."
  if ! curl -fsSL --retry 3 -o "$tarball" "$url"; then
    print_error "Download failed. The first run needs an internet connection."
    exit 1
  fi

  if ! echo "$sha256  $tarball" | shasum -a 256 -c - >/dev/null 2>&1; then
    rm -f "$tarball"
    print_error "The downloaded Python does not match its expected checksum. Nothing was installed."
    exit 1
  fi

  tar -xzf "$tarball" -C "$build/python" --strip-components=1
  rm -f "$tarball"
  echo "$pin" >"$marker"
  print_success "Standalone Python ready in $BUILD_DIR/python/"
}

run_clean() {
  rm -rf "${1:?}/$BUILD_DIR"
  print_success "Removed $BUILD_DIR/"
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
