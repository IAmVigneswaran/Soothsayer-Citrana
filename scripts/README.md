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
| `local-tests.sh` | Playwright, Chromium, Firefox, and WebKit | about 1.4 GB |

Remove everything at any time with `--clean` on either script.

## Local server

```bash
./scripts/local-server.sh                # serve on http://localhost:8080
./scripts/local-server.sh --open         # also open the default browser
./scripts/local-server.sh --port 9000    # use another port
./scripts/local-server.sh --clean        # remove .build/
```

Edit any file, then reload the page. Press **Ctrl+C** to stop.

- Files are never cached, so a normal reload always picks up your latest edit.
- Google Analytics and Tag Manager are blocked, so local testing does not affect the live statistics. The browser console lists the blocked scripts; that is expected.
- The server is reachable from this computer only (`127.0.0.1`).
- Missing files are listed by name, e.g. `[404] /favicon.ico`.

## Browser tests

```bash
./scripts/local-tests.sh                 # Chrome, Firefox, Safari engine, and iPhone size (about 20 minutes)
./scripts/local-tests.sh --quick         # Chrome only (about 4 minutes)
./scripts/local-tests.sh --headed        # show the browser windows
./scripts/local-tests.sh -- -k session   # only tests with "session" in their name
./scripts/local-tests.sh --clean         # remove .build/
```

The tests use [Playwright](https://playwright.dev/python/) and live in `tests/`. They click, drag, and type in real browsers, and never contact Google Analytics.

| File | Covers |
|------|--------|
| `test_charts.py` | Charts, Lagna, placing, moving, and editing Grahas |
| `test_lagna.py` | All 12 Lagna positions, and the layout of both charts |
| `test_aspects.py` | Aspect Lines for every Graha, from every Bhava, in both charts |
| `test_library.py` | All 60 Grahas, pages, dragging by mouse and touch, hiding and moving the library |
| `test_drawing.py` | Drawing, moving, styling, and deleting Annotations |
| `test_paths.py` | How the Aspect Lines are planned: around names, few crossings, always the same |
| `test_rahu_ketu.py` | Rahu and Ketu linked: placing, dragging, undo, languages, and sessions |
| `test_origins.py` | All lines of a Graha start at one point, in every Bhava, language, and situation |
| `test_arrowheads.py` | Where the arrowheads end: deep in the Bhava, clear of names and numbers |
| `test_flow.py` | Flowing dots and gliding lines: direction, speed, and staying still when asked |
| `test_loading.py` | Loading bar on the first visit: real progress, missing files, closing early |
| `test_inline_editor.py` | Text looks the same, pixel by pixel, while it is edited as on the canvas |
| `test_snap.py` | Holding Shift to snap arrows and lines to 15° |
| `test_skill.py` | The AI skill in `skills/`: its charts open as asked, and it knows every Graha |
| `test_rare.py` | Rare situations: failures, and clicks and keys at unusual moments |
| `test_details.py` | Everyday editing with a mouse: saving, cancelling, handles, colours |
| `test_touch.py` | Gestures on the canvas, library, menus, and toolbars |
| `test_windows.py` | Dialogs, file names, unreadable files, and recovering from errors |
| `test_robustness.py` | Long runs of random actions, checking undo, saving, and leftovers after each |
| `test_editing.py` | Edit bars, Canvas Items buttons, double-click and double-tap |
| `test_canvas.py` | Panning, zooming, colours, text, and the contents of exported pictures |
| `test_menus.py` | Every context menu action, and long-press |
| `test_options.py` | Options, and settings being remembered |
| `test_sessions.py` | Saving and opening sessions, damaged files, PNG export |
| `test_old_sessions.py` | Files saved by earlier versions (kept in `files/`) |
| `test_interface.py` | Shortcuts, windows, Presentation View, hints, mobile sizes, page files |
| `citrana.py` | Helpers the tests share |
| `build_minified.py` | Builds the minified site for GitHub, using the steps in `static.yml` |

When you fix a bug, add a test that fails without the fix. When a release changes what session files contain, save one from each chart type and add it to `tests/files/`.

Not covered: how things look, the eyedropper, two-finger zoom, and real phones. Check those by hand before a release.

GitHub runs the same tests on every push to `dev` and every pull request into `main`, and also against the minified build. Each browser's tests are shared between three machines, which makes it faster. See `.github/workflows/tests.yml`. When a test fails there, download the recording from the run's **Artifacts** and open it at <https://trace.playwright.dev>.
