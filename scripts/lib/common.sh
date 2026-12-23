# shellcheck shell=bash
#
# Shared by the scripts in scripts/ — messages, paths, and the standalone Python.
# Downloads CPython into .build/ — no system Python required.
# Host tools only: curl, tar, shasum (all ship with macOS).
#

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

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
  cd "$script_dir/../.." && pwd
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
