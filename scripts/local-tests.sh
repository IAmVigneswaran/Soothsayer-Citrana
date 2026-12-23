#!/usr/bin/env bash
#
# Browser tests for Citrana (Playwright + pytest).
# Everything is kept in .build/ — no system Python, Node, or browsers required.
# Host tools only: curl, tar, shasum (all ship with macOS).
#
# Usage (from repo root):
#   ./scripts/local-tests.sh                   # Chrome, Firefox, Safari engine, and iPhone size
#   ./scripts/local-tests.sh --quick           # Chrome only
#   ./scripts/local-tests.sh -- -k session     # pass options to pytest
#   ./scripts/local-tests.sh --clean           # remove .build/
#

set -euo pipefail

# shellcheck source=lib/common.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

WORKERS=4
BROWSERS=(chromium firefox webkit)

usage() {
  cat <<'EOF2'
Browser tests for Citrana.

Usage:
  ./scripts/local-tests.sh                 Run on Chrome, Firefox, Safari engine, and iPhone size
  ./scripts/local-tests.sh --quick         Run on Chrome only
  ./scripts/local-tests.sh --headed        Show the browser windows
  ./scripts/local-tests.sh -- <options>    Pass options to pytest (e.g. -- -k session)
  ./scripts/local-tests.sh --clean         Remove .build/ (Python, test tools, browsers)
  ./scripts/local-tests.sh --help

EOF2
}

# Install the pinned test tools and browsers into .build/ (first run, or when the pins change).
ensure_test_tools() {
  local root="$1"
  local build="$root/$BUILD_DIR"
  local marker="$build/.tests-installed"
  local pin
  pin="$(shasum -a 256 "$root/tests/requirements.txt" | awk '{print $1}') ${BROWSERS[*]}"

  if [ -x "$build/venv/bin/pytest" ] && [ "$(cat "$marker" 2>/dev/null)" = "$pin" ]; then
    return 0
  fi

  print_status "Installing test tools..."
  rm -rf "$build/venv" "$marker"
  "$build/python/bin/python3" -m venv "$build/venv"
  "$build/venv/bin/python" -m pip install --quiet --disable-pip-version-check --no-cache-dir \
    -r "$root/tests/requirements.txt"

  print_status "Downloading test browsers..."
  "$build/venv/bin/python" -m playwright install "${BROWSERS[@]}"
  echo "$pin" >"$marker"
  print_success "Test tools ready in $BUILD_DIR/"
}

run_tests() {
  local label="$1"
  shift
  print_status "Testing on $label..."
  "$ROOT/$BUILD_DIR/venv/bin/python" -m pytest "$ROOT/tests" "$@"
}

main() {
  local quick=0 failed=0
  local -a options=()
  ROOT="$(get_project_root)"

  while [ "$#" -gt 0 ]; do
    case "$1" in
      --quick|-q)  quick=1; shift ;;
      --headed)    options+=(--headed); WORKERS=0; shift ;;
      --clean|-c)  run_clean "$ROOT"; exit 0 ;;
      --help|-h)   usage; exit 0 ;;
      --)          shift; options+=("$@"); break ;;
      *)
        print_error "Unknown option: $1"
        usage
        exit 1
        ;;
    esac
  done

  bootstrap_python "$ROOT"
  # Set before installing, so browsers land in .build/ instead of ~/Library/Caches
  export PLAYWRIGHT_BROWSERS_PATH="$ROOT/$BUILD_DIR/browsers"
  export PYTHONDONTWRITEBYTECODE=1
  ensure_test_tools "$ROOT"

  options=(-n "$WORKERS" ${options[@]+"${options[@]}"})
  run_tests "Chrome" --browser chromium "${options[@]}" || failed=1
  if [ "$quick" -eq 0 ]; then
    run_tests "Firefox" --browser firefox "${options[@]}" || failed=1
    run_tests "Safari engine" --browser webkit "${options[@]}" || failed=1
    run_tests "iPhone size" --browser webkit --device "iPhone 13" "${options[@]}" || failed=1
  fi

  if [ "$failed" -ne 0 ]; then
    print_error "Some tests failed"
    exit 1
  fi
  print_success "All tests passed"
}

main "$@"
