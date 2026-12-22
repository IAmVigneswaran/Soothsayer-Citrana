# Local scripts

Test Citrana from your working copy before pushing. Nothing is installed system-wide.

| Script | What it does |
|--------|--------------|
| `local-server.sh` | Serves the app so you can try it in your browser |
| `local-tests.sh` | Runs the automated browser tests |

## Prerequisites

- macOS
- `curl`, `tar`, and `shasum` only — all ship with macOS (no system Python, Node, Homebrew, or Docker required)

Both scripts keep what they download in `.build/`, which is gitignored. The first run needs an internet connection; later runs reuse it.

| Used by | Downloads | Size on disk |
|---------|-----------|--------------|
| Both | Standalone Python, checked against its official checksum | about 70 MB |
| `local-tests.sh` | Playwright, Chromium, and WebKit | about 1 GB |

Remove everything at any time with `--clean` on either script.

## Local server

```bash
./scripts/local-server.sh                # serve on http://localhost:8080
./scripts/local-server.sh --open         # also open the default browser
./scripts/local-server.sh --port 9000    # use another port
./scripts/local-server.sh --analytics    # allow Google Analytics / Tag Manager
./scripts/local-server.sh --clean        # remove .build/
```

Edit any file, then reload the page. Press **Ctrl+C** to stop.

- Files are never cached, so a normal reload always picks up your latest edit.
- Google Analytics and Tag Manager are blocked by default, so local testing does not affect the live statistics. The browser console lists the blocked scripts; that is expected.
- The server is reachable from this computer only (`127.0.0.1`).
- Missing files are listed by name, e.g. `[404] /favicon.ico`.

## Browser tests

```bash
./scripts/local-tests.sh                 # Chrome, Safari engine, and iPhone size
./scripts/local-tests.sh --quick         # Chrome only
./scripts/local-tests.sh --headed        # show the browser windows
./scripts/local-tests.sh -- -k session   # only tests with "session" in their name
./scripts/local-tests.sh --clean         # remove .build/
```

The tests use [Playwright](https://playwright.dev/python/) and live in `tests/`. They click, drag, and type in real browsers, and never contact Google Analytics.

| File | Covers |
|------|--------|
| `test_charts.py` | Charts, Lagna, placing, moving, and editing Grahas |
| `test_drawing.py` | Drawing, moving, styling, and deleting Annotations |
| `test_sessions.py` | Saving and opening sessions, damaged files, PNG export |
| `test_interface.py` | Menus, shortcuts, Presentation View, zoom, mobile sizes, page files |
| `citrana.py` | Helpers the tests share |
| `build_minified.py` | Builds the minified site for GitHub, using the steps in `static.yml` |

When you fix a bug, add a test that fails without the fix.

GitHub runs the same tests on every push to `dev` and every pull request into `main`, and also against the minified build. See `.github/workflows/tests.yml`. When a test fails there, download the recording from the run's **Artifacts** and open it at <https://trace.playwright.dev>.
