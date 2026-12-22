# Local test server

Serves Citrana from your working copy so you can test changes before pushing. There is no build step, and nothing is installed system-wide.

## Prerequisites

- macOS
- `curl`, `tar`, and `shasum` only — all ship with macOS (no system Python, Homebrew, or Docker required)

## Quick start

```bash
# From the repository root
./scripts/local-server.sh --open
```

The first run downloads a standalone Python into `.build/python/` and checks it against its official checksum, so it needs an internet connection. Later runs reuse it and work offline.

Edit any file, then reload the page. Press **Ctrl+C** to stop.

## Commands

```bash
./scripts/local-server.sh                # serve on http://localhost:8080
./scripts/local-server.sh --open         # also open the default browser
./scripts/local-server.sh --port 9000    # use another port
./scripts/local-server.sh --analytics    # allow Google Analytics / Tag Manager
./scripts/local-server.sh --clean        # remove .build/
```

## Notes

- Files are never cached, so a normal reload always picks up your latest edit.
- Google Analytics and Tag Manager are blocked by default, so local testing does not affect the live statistics. The browser console lists the blocked scripts; that is expected.
- The server is reachable from this computer only (`127.0.0.1`).
- It serves the unminified files. Minification happens on deploy, in `.github/workflows/static.yml`.
- `.build/` is gitignored. Delete it at any time with `--clean`; the next run downloads it again.
