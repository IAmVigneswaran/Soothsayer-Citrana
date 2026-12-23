# Citrana — Guide for Contributors and AI Agents

Citrana is a browser-only Janma Kundali (Vedic chart) builder: South and North Indian charts, Grahas placed by drag and drop, Annotations, Aspect Lines, session files, and PNG export. Plain HTML, CSS, and JavaScript on a Konva canvas, with no build step.

**How the two guides divide the work**

| File | Answers |
|------|---------|
| `AGENT.md` (this file) | What are the rules? Which file holds what? What is the API? Where do I change something? How do I test and release? |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How does it fit together? Structure, diagrams, data flows, data formats, and state |

Each fact is written down once, in one of the two. [README.md](README.md) is for users, and [CHANGELOG.md](CHANGELOG.md) lists what changed in each release.

## Table of Contents

1. [Rules](#rules)
2. [Quick start](#quick-start)
3. [Project map](#project-map)
4. [Script load order](#script-load-order)
5. [API reference](#api-reference)
   - [Application](#application)
   - [Charts](#charts)
   - [Grahas and the Graha Library](#grahas-and-the-graha-library)
   - [Aspect Lines](#aspect-lines)
   - [Drawing](#drawing)
   - [Drawing tools](#drawing-tools)
   - [Selection, text, and colour](#selection-text-and-colour)
   - [Menus and Edit UI](#menus-and-edit-ui)
   - [Undo, sessions, and zoom](#undo-sessions-and-zoom)
   - [Small helpers](#small-helpers)
6. [Behaviour reference](#behaviour-reference)
   - [Keyboard](#keyboard)
   - [Options](#options)
   - [Canvas Items](#canvas-items)
   - [Undo](#undo)
7. [Interface and CSS](#interface-and-css)
8. [Where to change what](#where-to-change-what)
9. [Code style](#code-style)
10. [Testing](#testing)
11. [Workflows and releases](#workflows-and-releases)

## Rules

**Words.** Everything a user can read, and all documentation, uses these words. UK spelling throughout.

| Use | Not |
|-----|-----|
| **Bhava** / **Bhavas** | House / Houses |
| **Graha** / **Grahas** | Planet / Planets |
| **Rashi** / **Rashis** | Sign / Signs |
| **Annotation** / **Annotations** | Drawing / Drawings |

In the code, the older names stay (`house`, `planet`, `drawing-*`, `planetsByHouse`), because session files and canvas names depend on them. Do not rename them.

**Must stay true**

- **No build step.** The repository runs as it is. Minifying happens only when GitHub deploys.
- **Load order matters.** Scripts are plain `<script defer>` tags that share globals. See [Script load order](#script-load-order).
- **Every released session file must keep opening.** Never remove or reinterpret a saved field; add an optional one. See [Session file](ARCHITECTURE.md#session-file).
- **One chart per canvas**, by design. Citrana is a drawing app: it does not calculate charts, and it has no divisional charts.
- **Grahas are text**, never symbols.
- **Never parse a Konva name to learn what it is.** IDs contain hyphens. Use `node._planetId`, `node._planetHouseNumber`, or `findPlanetContextById()`.
- **Fix shared things once.** Anything about Grahas, selection, dragging, saving, or zoom belongs in the `citrana-chart-*` commons, not in the South or North file. Ask `getActiveTemplate()` instead of asking which chart it is.
- **Never make the user wait for Aspect Lines.** They are planned in the background. Never add randomness or a time limit to the planning, or two devices would draw one chart differently.
- **Escape everything that can come from a session file** (`CitranaItemsMenu.escapeHtml()`) before it goes into `innerHTML`.
- **Aspect Lines ignore `prefers-reduced-motion`** on purpose; **Animate Aspect Lines** is the switch.
- **Debug messages stay on** by default (`citranaDebug()`).

## Quick start

```bash
./scripts/local-server.sh --open     # http://localhost:8080, never cached, analytics blocked
./scripts/local-tests.sh --quick     # Chrome only
./scripts/local-tests.sh             # Chrome, Firefox, Safari's engine, and iPhone size
```

macOS only; nothing is installed system-wide. Details in [scripts/README.md](scripts/README.md). Opening `index.html` directly also works.

Work on `dev`. Before you finish a change:

1. Add or update a test ([Testing](#testing)).
2. Update `CHANGELOG.md` if users will notice it, and **Help** in `index.html` and `README.md` if it changes how something is used.
3. Update this file or `ARCHITECTURE.md` if it changes the structure, an API, or a data format.

## Project map

| Path | Holds |
|------|-------|
| `index.html` | The page: toolbars, every window, Help, script tags in load order, and the line that creates `window.app` |
| `assets/css/styles.css` | All styles ([Interface and CSS](#interface-and-css)) |
| `assets/js/` | Citrana's own code, listed below |
| `assets/vendor/` | Konva 9.3.20, Lucide 0.576.0, JSColorPicker 1.1.0 — self-hosted, already minified, never edited |
| `assets/fonts/` | Shantell Sans (Regular, Bold, Italic, Bold Italic) and its licence |
| `assets/images/`, `assets/svgs/`, `assets/favicon/` | Logos, hints (`hint-*.png`), tutorial GIFs, icons, and `manifest.json` |
| `scripts/` | `local-server.sh`, `local-tests.sh`, and `lib/common.sh`, which both use |
| `tests/` | Browser tests, their helpers, and `files/`: sessions saved by released versions |
| `skills/` | Instructions for AI assistants that make charts for users: [skills/README.md](skills/README.md). `citrana-session/` holds `SKILL.md`, `session.py`, and examples |
| `.github/workflows/` | `tests.yml`, `static.yml` (deploy), and `codeql.yml` |
| `robots.txt`, `sitemap.xml` | For search engines |

**`assets/js/`, by area**

| File | Global | Holds |
|------|--------|-------|
| **Application** | | |
| `citrana-app.js` | `CitranaApp` | Start-up, stage, tools, selection, zoom buttons, clear and reset |
| `citrana-app-dialogs.js` | `CitranaAppDialogs` | Windows: opening, closing, keyboard focus, confirmations, Save As, progress, Welcome |
| `citrana-app-export.js` | `CitranaAppExport` | PNG export |
| `citrana-app-history.js` | `CitranaAppHistory` | Undo, redo, and sessions: capturing and restoring the canvas |
| `citrana-app-options.js` | `CitranaAppOptions` | Every option: its saved value and its control |
| `citrana-app-pointer.js` | `CitranaAppPointer` | Mouse, touch, and wheel on the canvas |
| `citrana-app-screen.js` | `CitranaAppScreen` | Presentation View, toolbar scrolling, mobile browser fixes |
| `citrana-app-shortcuts.js` | `CitranaAppShortcuts` | Keyboard shortcuts |
| `citrana-loading.js` | `CitranaLoading` | Welcome and its loading bar on the first visit |
| `citrana-canvas-hints.js` | `CitranaCanvasHints` | Tips on an empty canvas |
| **Charts** | | |
| `citrana-chart-coordinator.js` | `ChartCoordinator` | The one way in to whichever chart is on the canvas |
| `citrana-chart-commons.js` | `ChartTemplate` | What both charts share: Bhavas, adding and moving Grahas, zoom to fit, clearing |
| `citrana-chart-grahas.js` | `CitranaChartGrahas` | Drawing, selecting, editing, and dragging Grahas |
| `citrana-chart-links.js` | `CitranaChartLinks` | Rahu and Ketu, always opposite each other |
| `citrana-chart-saving.js` | `CitranaChartSaving` | What a chart saves, and bringing it back |
| `citrana-chart-templates-south.js` | `SouthIndianChartTemplate` | Only what is special about the South Indian chart |
| `citrana-chart-templates-north.js` | `NorthIndianChartTemplate` | Only what is special about the North Indian chart |
| **Grahas and aspects** | | |
| `citrana-graha-data.js` | `CitranaGrahaData` | Names and colours of the 60 Grahas |
| `citrana-planet-system.js` | `PlanetSystem` | The Graha Library: pages, dragging, visibility, position |
| `citrana-graha-editor.js` | `CitranaGrahaEditor` | The bar that edits one Graha |
| `citrana-aspects.js` | `CitranaAspects` | Which Bhavas a Graha aspects, and drawing the lines |
| `citrana-aspect-paths.js` | `CitranaAspectPaths` | Where the lines run |
| `citrana-rashis.js` | `CitranaRashis` | Rashi names and icons |
| **Drawing** | | |
| `citrana-drawing-commons.js` | `DrawingTools` | What all tools share: starting, drawing, finishing |
| `citrana-drawing-select.js` | `CitranaDrawingSelect` | Clicks, taps, the outline, opening the Edit UI, deleting |
| `citrana-drawing-move.js` | `CitranaDrawingMove` | The invisible boxes people grab, and dragging |
| `citrana-drawing-find.js` | `CitranaDrawingFind` | The drawing under the mouse or finger |
| `citrana-drawing-restore.js` | `CitranaDrawingRestore` | Drawings after undo, or from a session |
| `citrana-drawing-snap.js` | `CitranaDrawingSnap` | Shift: snap arrows and lines to 15° |
| `citrana-arrow.js`, `-line`, `-pen`, `-laser`, `-text`, `-heading` | `CitranaArrow`, … | One file per tool |
| `citrana-control-points.js` | `CitranaControlPoints` | Handles at the ends of arrows and lines |
| **Editing and menus** | | |
| `citrana-edit-ui.js` | `EditUI` | The style bar of an Annotation |
| `citrana-inline-editor.js` | `CitranaInlineEditor` | Editing text in place |
| `citrana-annotation-fonts.js` | `CitranaAnnotationFonts` | Normal and hand-written fonts |
| `citrana-colorpicker.js` | `CitranaColorPicker` | Colour picker and swatches |
| `citrana-selection.js` | `CitranaSelection` | Selection Pill: the dashed outline |
| `citrana-context-menu.js` | `ContextMenu` | Right-click and long-press menus |
| `citrana-items-menu.js` | `CitranaItemsMenu` | The **Canvas Items** panel |
| **Saving and helpers** | | |
| `citrana-history.js` | `CitranaHistory` | The undo timeline |
| `citrana-session.js` | `CitranaSession` | `.citrana.json` files: checking, saving, reading |
| `citrana-zoom.js` | `CitranaZoom` | Zoom steps |
| `citrana-device.js` | `CitranaDevice` | Touch, mobile, and screen-size checks |
| `citrana-debug.js` | `citranaDebug` | Messages for contributors |

## Script load order

`index.html` loads the files side by side and runs them in order. Each one expects the globals **above** it. **Never sort them alphabetically.**

1. Konva, in `<head>`. Lucide and JSColorPicker come first at the end of the page.
2. `citrana-debug.js`, `citrana-device.js`, `citrana-canvas-hints.js`
3. `citrana-rashis.js`, `citrana-selection.js`, `citrana-annotation-fonts.js`, `citrana-inline-editor.js`
4. `citrana-aspect-paths.js`, then `citrana-aspects.js`
5. `citrana-chart-grahas.js`, `-links`, `-saving` (any order), then **`citrana-chart-commons.js`**, which mixes them in
6. `citrana-chart-templates-south.js`, `-north`, which extend it
7. `citrana-zoom.js`, then `citrana-chart-coordinator.js`
8. `citrana-graha-data.js`, then `citrana-planet-system.js`
9. `citrana-arrow.js`, `citrana-colorpicker.js`, `citrana-line.js`, `-pen`, `-laser`, `-text`, `-heading`, `-control-points`, `-graha-editor`
10. `citrana-drawing-select.js`, `-move`, `-find`, `-restore`, `-snap` (any order), then **`citrana-drawing-commons.js`**, which mixes in these and every tool
11. `citrana-edit-ui.js`, `citrana-context-menu.js`, `citrana-items-menu.js`
12. `citrana-history.js`, `citrana-session.js`
13. `citrana-app-dialogs.js`, `-export`, `-options`, `-shortcuts`, `-pointer`, `-history`, `-screen` (any order), then **`citrana-app.js`**, always last

`citrana-loading.js` is the exception: it has no `defer` and sits right after the Welcome markup, because it counts the others as they arrive.

**Adding a file:** put its tag after everything it needs. Then add it to `.github/workflows/static.yml` twice (the `terser` step and the `sed` line that rewrites `index.html`), to the [Project map](#project-map), and to this list. The order inside `static.yml` does not matter.

## API reference

Functions other files may call, and the ones worth knowing before you change a file. Helpers that only their own file uses are left out.

Three kinds of module:

- **Classes** (`CitranaApp`, `ChartCoordinator`, `DrawingTools`, …): one of each lives on `window.app`.
- **Parts** (`CitranaApp*`, `CitranaChart*`, `CitranaDrawing*`, and each tool's `toolMethods`): plain objects of functions that are mixed into a class. Call them on the class: `app.openModal()`, `app.drawingTools.selectShape()`. **Names must be unique across all parts of a class**, or a later one silently replaces an earlier one.
- **Modules** (`CitranaAspects`, `CitranaSession`, …): global objects, called by name.

| On `window.app` | Is |
|-----------------|----|
| `stage`, `layer` | The Konva stage and its one layer |
| `chartTemplates` | `ChartCoordinator` |
| `planetSystem` | `PlanetSystem` |
| `drawingTools` | `DrawingTools`, with `drawingTools.editUI` |
| `contextMenu`, `itemsMenu` | `ContextMenu`, `CitranaItemsMenu` |
| `history` | `CitranaHistory` |
| `options` | Every option ([Options](#options)) |
| `currentTool`, `zoomLocked`, `presentationView`, `isExporting`, `isSessionBusy` | State ([State](ARCHITECTURE.md#state)) |

### Application

**`citrana-app.js`**

| Function | Does |
|----------|------|
| `init()` | Canvas, components, listeners, shortcuts, then Welcome |
| `setTool(tool)` | `select`, `hand`, `arrow`, `line`, `pen`, `laser`, `text`, or `heading` |
| `getCanvasSelection()` | What is selected: `{ type: 'graha' \| 'bhava' \| 'annotation', … }` or null. A Graha comes before a Bhava, and a Bhava before an Annotation |
| `clearCanvasSelection()`, `clearPlanetSelection()`, `clearBhavaHighlight()` | Deselect everything, the Graha, or the Bhava |
| `notifyCanvasSelectionChanged()` | **Call after changing a selection.** Updates Canvas Items and Aspect Lines |
| `notifyCanvasContentCreated()` | **Call after adding the first content.** Hides the hints |
| `getDrawingShapes()` | Every Annotation on the canvas |
| `zoomIn()`, `zoomOut()`, `zoomToFit()`, `toggleZoomLock()` | The zoom bar. Zoom starts locked; fitting always works |
| `clearChart()`, `resetChart()`, `resetDrawings()` | Everything; Grahas and Annotations; Annotations only |
| `handleResize()`, `refreshCanvasHints()` | After the window or layout changed |
| `setCanvasCursor(cursor)` | The mouse pointer over the canvas |

**`citrana-app-dialogs.js`** — every window

| Function | Does |
|----------|------|
| `openModal(modal)`, `closeModal(modal)` | The only way to open and close a window: `aria-hidden`, focus, and Welcome's background |
| `getActiveModal()`, `isModalBlockingShortcuts()` | The window on top; whether any is open |
| `showAlertDialog(message, { title })` | A message with **OK** |
| `showConfirmationDialog(message, callback)` | **Yes** / **No**, with a warning |
| `showSaveAsDialog({ title, message, defaultFileName, requiredExtension, onSave })` | Asks for a file name |
| `showOpenSessionDialog()` | Explains, then opens the file picker |
| `showProgressModal(title, message)`, `updateProgressModal(percentage, message)` | Progress. Escape does not close it |
| `completeProgressModal(message, onComplete)`, `failProgressModal(message, onComplete)`, `hideProgressModal()` | Its end |
| `trapModalFocus(e)`, `dismissActiveModalOnEscape()` | Tab and Escape inside windows |
| `showWelcomeModal()`, `closeWelcomeModal()` | First visit |

Alert, confirmation, Open Session, and Save As are one window, `#confirmation-modal`, in four modes (`confirmation-modal--alert`, `--confirm`, `--open`, `--save-as`).

**`citrana-app-options.js`** — one setter per option, listed under [Options](#options). `syncOptionsUI()` updates the controls.

**`citrana-app-history.js`**

| Function | Does |
|----------|------|
| `recordHistory(label)` | **Call after every change that Undo should cover.** Also redraws the Aspect Lines |
| `captureHistoryState()`, `restoreHistoryState(state)` | The whole canvas as data, and back. Zoom and pan stay as they are |
| `serializeDrawings()`, `restoreDrawings(data)` | Annotations as data, and back |
| `undo()`, `redo()`, `updateHistoryButtons()` | Undo and its buttons |
| `hasSessionContent()` | Whether there is anything to lose |
| `saveSession()` → `runSaveSession(fileName)` | Asks for a name, then saves |
| `openSessionFromFile(file)` → `applyImportedSession(session)` → `restoreSessionState(session)` | Reads and checks, asks before replacing, then restores |

**`citrana-app-export.js`** — `exportChart()` asks for a name; `runExportChart(fileName)` makes the picture with `captureCanvas()` or `captureChartOnly()`, and `finalizeExportImage()` adds the border and watermark and downloads it.

**`citrana-app-screen.js`** — `togglePresentationView()`, `isPresentationView()`, `setupToolbarScroll()`, `setupSafariToolbarFix()`, and `setupMobileInputZoomPrevention()`.

**`citrana-app-pointer.js`** — `handleMouseDown/Move/Up`, `handleTouchStart/Move/End`, and `handleWheel()` pass the canvas events to the current tool.

**`citrana-app-shortcuts.js`** — `setupKeyboardShortcuts()` tries `handleWindowKey()`, `handleItemsKey()`, `handleUndoKey()`, and `handleCanvasKey()`, in this order. See [Keyboard](#keyboard).

**`citrana-loading.js`** — `appStarted()` is its only function. Program files fill the first 70% of the bar, and fonts and images the rest, as they really arrive. **Ready!** means that everything has loaded. A missing program file asks the visitor to refresh; a missing font or image does not hold it up. New files are counted without any change here.

**`citrana-canvas-hints.js`** — `init(app)`, `scheduleUpdate()`, `update()`, and `dismiss()`. `HINTS` places each picture by the tip of its arrow. Hidden once there is content (the laser does not count), and in Presentation View.

### Charts

**`ChartCoordinator`** (`app.chartTemplates`) — always go through it.

| Function | Does |
|----------|------|
| `getActiveTemplate()` | The chart on the canvas, or null |
| `createChart(type)` | `'south-indian'` or `'north-indian'`. The menus call `createSouthIndianChart()` and `createNorthIndianChart()` |
| `hasActiveChart()`, `clearChart()`, `clearAllPlanets()` | |
| `placePlanet(abbr, houseNumber)` | From the library: with the linked partner, as one undo step |
| `addPlanetToHouse(abbr, houseNumber, label, id)` | Just this Graha |
| `removeSelectedPlanet()`, `clearSelectedPlanet()`, `clearHighlight()` | |
| `setLagnaHouse(houseNumber, { skipSnapshot })` | South: a Bhava. North: a **Rashi** |
| `getDropTarget()`, `clearDropTarget()` | The Bhava clicked first, which receives the next Graha |
| `findHouseAtPointer(pointer)`, `findHouseAtClientPoint(x, y)`, `findHouseAtChartPoint(x, y)` | The Bhava at a place on the stage, the screen, or the chart |
| `resolveDropHouse({ event, chartLocalX, chartLocalY })` | Where a dragged Graha would land. The preview and the drop use the same |
| `getChartData()`, `loadChartData(data)` | The chart as data, and back |
| `zoomIn()`, `zoomOut()`, `zoomToFit()`, `updateZoomLevel()` | |
| `applyZoomAtAnchor(oldScale, newScale, anchor)` | Zooms, and keeps one point where it is |
| `getExportCropRect()` | The chart's outline, for **Save Chart Only** |

**`ChartTemplate`** — `citrana-chart-commons.js` and its three parts. State: `chartGroup`, `houses` (each with its `shape` and `planets`), `lagnaHouse`, `selectedHouse`, `selectedPlanet`, `dropTarget`, `settings`.

| Function | Does |
|----------|------|
| `getHouseData()`, `getChartGroup()`, `getLayer()`, `getVisibleParts()` | Reading |
| `addPlanetToHouse(abbr, houseNumber, label, id, saved)` | Adds a Graha. `saved` holds `retrograde`, `color`, `rashiNumber`, and `skipSnapshot`. Never links, because it also restores |
| `removePlanetFromHouseById(houseNumber, planetId, skipSnapshot)`, `clearAllPlanets()` | |
| `movePlanet(planet, from, to)` | To another Bhava, with its partner |
| `ChartTemplate.createId()` | A UUID for a new Graha. A restored one keeps its ID |
| `ChartTemplate.getOppositeHouse(houseNumber)` | The 7th from it |
| `highlightHouse(houseNumber)`, `clearHighlight()`, `bindHouseEvents()` | Bhavas |
| `updatePlanetsInHouse(houseNumber)` | Draws a Bhava's Grahas again (`-grahas`) |
| `selectPlanet(planetText, houseNumber, abbr, id)`, `clearSelectedPlanet({ notify })` | (`-grahas`) |
| `placePlanet(abbr, houseNumber)`, `previewPartner(partner, target)`, `findLinkedPartner({ abbr })` | Rahu and Ketu (`-links`). With more than one of either, none are linked |
| `getChartData()`, `loadChartData(data)`, `serializePlanet(planet)` | (`-saving`) |
| `zoomToFit()`, `applyIndicatorsPreference()`, `clearChart()` | |

**What a chart has to provide**

| Must have | May replace |
|-----------|-------------|
| `settings` (given to `super()`): `type`, `name`, `hideOption`, `font`, `fit` | `getRashiOf(houseNumber)` |
| `createChart(options)` — fills `this.houses`; `skipZoomToFit` for undo | `serializePlanet()`, `placeSavedPlanet()`, `restoreExtras()` |
| `setLagnaHouse()`, `renumberHouses()`, `setIndicatorsVisible()` | `getBhavaNumberForHouse()` |
| `containsPoint(house, x, y)`, `getCentre(house)`, `restoreLayerOrder()` | `getVisibleParts()`, `clearChart()` |

**South Indian:** Rashis stay in place, and the Lagna moves. `GRID` places the Bhavas, `drawLagnaLine()` marks the Lagna, `getBhavaNumberForHouse()` counts from it, and `createCentre()` / `editLabel()` hold the centre label (`centerLabel` in saved data).

**North Indian:** Bhavas stay in place, and the Rashis move. `HOUSES` holds the corners, `numberGroup` the number boxes, and `lagnaHouse` a **Rashi** (1–12). `getRashiNumberForHouse()` and `getHouseNumberForRashi()` convert, and `repositionPlanetsForNewLagna()` moves the Grahas. `isPointInPolygon()` is static, and Aspect Lines use it too.

### Grahas and the Graha Library

**`CitranaGrahaData`** — `PAGES`: five pages of twelve, as `{ abbreviation: { name, color } }`. `PARTNERS`: Rahu and Ketu in each language.

| Page | Grahas |
|------|--------|
| 1 | Traditional: `Lg` `Su` `Mo` `Me` `Ve` `Ma` `Ju` `Sa` `Ra` `Ke` `Md` `Cu` (Custom) |
| 2 | Jaimini Karakas and Lagnas: `AK` `AmK` `BK` `MK` `PK` `GK` `DK` `AL` `UL` `KL` `HL` `SL` |
| 3 | Tamil |
| 4 | Hindi |
| 5 | Upagrahas `Dh` `Vy` `Pv` `Ic` `Uk` `Kl` `Mr` `Ap` `Yg`, then `Ur` `Ne` `Pl` |

**`PlanetSystem`** (`app.planetSystem`)

| Function | Does |
|----------|------|
| `goToPage(pageNumber)` | 1–5 |
| `handleDrop(e)`, `handleMobileDrop(x, y)` | A Graha was let go, with the mouse or a finger |
| `askForChart()` | Without a chart: says how to create one. True when it did |
| `placePlanetInHouse(abbr, houseNumber)` | Places it |
| `getPlanetInfo(abbr)` | `{ name, color }`, or null |
| `isGrahaLibraryEnabled()`, `setGrahaLibraryEnabled()`, `toggleGrahaLibrary()` | Showing the library |
| `resetGrahaLibraryPosition()` | Back to where CSS puts it |
| `getGrahaLibraryItemsTitle()`, `getGrahaLibraryItemsMeta()`, `getGrahaLibraryToggleActionLabel()`, `getGrahaLibraryResetItemsTitle()`, `getGrahaLibraryResetItemsMeta()`, `getGrahaLibraryResetActionLabel()` | The words for its two rows in Canvas Items |

**Graha bar** (`citrana-graha-editor.js`) — `makePlanetTextEditable(planetText, onUpdate)` makes a double-click open it, and `editPlanetText(planetText, onUpdate)` opens it at once. Changes show at once. `dismissPlanetEditing()` keeps them (**Save**, Enter, or a click elsewhere), and `cancelPlanetEditing()` does not (**Cancel**, Escape). Labels have at most 8 characters; retrograde is an underline and takes none. One `GrahaEditSession` is one edit.

### Aspect Lines

**`CitranaAspects`** — the astrology, the drawing, and the movement

| Function | Does |
|----------|------|
| `sync()` | Draws the lines for what is on the chart now. Selecting and `recordHistory()` call it, so most new features need nothing more |
| `getAspects(abbr)` | The aspects of a Graha, counted from its own Bhava as 1 |
| `previewDrag(planet, houseNumber, partner)`, `finishDrag(template, planet, houseNumber)` | Lines that follow a drag |
| `canPin(abbr)`, `isPinned(id)`, `togglePin({ id, abbr })`, `pinAll()`, `getPins()`, `setPins(ids)` | Pins: lines that stay up. Pinning turns **Show Aspect Lines** on |
| `toggleWithSelection(template, planet)` | Shift-click |
| `CHOICES`, `resolveChoice(option, value)`, `readChoices()` | Aspects the user picks |
| `restForExport()` | Everything in its final place, for a PNG |
| `isPlanning()` | For tests |

| Graha | Aspects |
|-------|---------|
| Sun, Mercury, Venus | 7 |
| Moon | 7. With a Sun in the 7th from it (Pournami Yoga): 6, 7, 8 |
| Mars | 4, 7, 8 |
| Jupiter | 5, 7, 9 |
| Saturn | 3, 7, 10 |
| Rahu, Ketu | The user's choice of 3, 5, 7, 9, 11, 12. Default 3, 11 |
| Maandi | The user's choice of 2, 7, 12. Default none |

- `GRAHAS` maps the English, Tamil, and Hindi abbreviations to a rule. Grahas not in it have no lines. The label is never used, so a renamed Graha keeps its aspects.
- **To let the user choose another Graha's aspects:** add an entry to `CHOICES`, its abbreviations to `GRAHAS`, and a `data-aspect-choice` row to `index.html`. Saving and sessions follow by themselves.
- The planned result is kept until the chart changes, so selecting and pinning plan nothing. What decides that must not depend on the order of the canvas nodes, because selecting changes it.
- A Bhava aspected by several Grahas is cut into bands of equal area, in the order of their arrows.

**`CitranaAspectPaths`** — where the lines run. It knows nothing about Grahas or Konva: arrows, Bhavas, names, and number boxes go in, and each arrow gets a `curve`.

| Function | Does |
|----------|------|
| `planInSteps(arrows, scene, isQuick)` | A generator, a few milliseconds a step. `plan()` does it in one go |
| `getHead(curve)`, `getOutline(house)`, `getCentre(outline)`, `blend(from, to, share)` | Geometry the drawing needs |

- Every Graha with aspects is planned, shown or not, so selecting one never moves the lines of another.
- `getOptions()` tries many layouts per bundle of arrows, `COST` says how bad each fault is, and `choose()` picks what is best **together**.
- `EFFORT` counts work, never time: `quick` while dragging, `thorough` at rest.
- All lines of a Graha start at one point beside its name (`getOrigin()`), marked with a dot in its colour.

### Drawing

**`DrawingTools`** (`app.drawingTools`) — `citrana-drawing-commons.js`, its parts, and every tool

| Function | Does | In |
|----------|------|----|
| `startDrawing(pos, tool)`, `draw(pos, tool)`, `stopDrawing()` | One stroke, from press to release | commons |
| `makeShapeSelectable(shape, toolForTap)` | Once, when a drawing is finished | commons |
| `setTool(tool)`, `clearAll()`, `raiseDrawingsAboveChart()` | | commons |
| `getPrecisePositionFromKonva(e)` | The pointer in canvas coordinates, whatever the zoom | commons |
| `selectShape(shape)`, `clearSelection()`, `deleteSelectedShape()` | | select |
| `handleSelectMouseDown(pos, e)`, `handleSelectMouseUp()`, `handleSelectTouchDown(pos, e)`, `handleSelectTouchUp()` | The Select tool | select |
| `showEditUIForShape(shape)`, `showEditUI(element, tool)`, `startInlineContentEdit(shape)` | Style bar; editing the words | select |
| `syncAnnotationSelectionPill()` | After an Annotation changed its size or place | select |
| `createBoundingBox(shape, toolType)`, `updateBoundingBox()`, `syncBoundingBoxListening()` | The invisible box people grab | move |
| `updateDrawingObjectsDraggable(draggable)` | On for the Select tool, off for the others | move |
| `bindPickRectDrag(boundingBox)`, `beginManualDrag()` | Dragging, after 6 px with a mouse or 10 px with a finger | move |
| `shouldPreserveTouchDrag(target)` | Whether a touch belongs to a drawing | move |
| `resolveDrawingHitTarget(e)`, `findDrawingAtLayerPoint(pos)`, `normalizeDrawingShape(node)` | The drawing at a place | find |
| `restorePersistedDrawings(data)`, `bindRestoredDrawingInteractions(shape)` | After undo, or from a session | restore |
| `setupSnapping()`, `snapPlace(from, to)`, `snapDrawingEnd(pos)`, `bindHandleSnapping(circle, end)`, `applySnapping()` | Shift. The length stays, only the angle changes, and it also works while the mouse is still | snap |

### Drawing tools

Each tool exports `toolMethods`, which are mixed into `DrawingTools`.

| Tool | Functions | Good to know |
|------|-----------|--------------|
| Arrow | `startArrow()`, `updateArrow()` | One filled `Konva.Line`, so see-through colours look right. `CitranaArrow` has `create()`, `isArrow()`, `getAnchors()`, `getControlPoints()`, `setAnchor()`, `setStrokeWidth()`, `rebuild()`, and `fromLegacyNode()` for old `Konva.Arrow` files |
| Line | `startLine()`, `updateLine()` | |
| Pen | `startPen()`, `updatePen()`, `finishPenStroke()`, `editPenAnnotation()`, `handleSelectPenClick()`, `handleSelectDoubleClick()`, `syncPenTaperWidth()`, `repairPenPickRects()` | Even while drawing; smoothed and tapered on release. `CitranaPen` has `isTaperedPen()` and `configureTaperedPenShape()` |
| Laser | `startLaser()`, `updateLaser()`, `clearLaser()`, `isLaserToolAvailable()` | On a canvas of its own: `CitranaLaser.init()`, `startStroke()`, `extendStroke()`, `endStroke()`, `clear()`, `resize()`. Fades in 3 seconds; never saved, exported, or undoable |
| Text, Heading | `startText()`, `editText()`; `startHeading()`, `editHeading()` | Edited with `CitranaInlineEditor`. Shift+Enter for a new line |
| Handles | `supportsControlPoints(shape)`, `createControlPoints(shape)`, `moveShapeEnd(shape, end, place)`, `clearControlPoints()`, `commitControlPointAdjust()`, `raiseControlPointsAbovePickRects()` | Ends of arrows and lines |

Pen, Line, and Arrow are 4 px wide by default. After an Arrow, Line, Text, or Heading, the Select tool takes over; Pen and Laser stay.

### Selection, text, and colour

| Module | Functions |
|--------|-----------|
| `CitranaSelection` | `attach(node, parent, extraPadding)`, `sync(node, extraPadding)`, `detach(node)`, `getPadding()`, `PILL_NAME`. The pill never listens to clicks |
| `CitranaInlineEditor` | `open(node, value)` puts a text box exactly over a `Konva.Text`, and returns `{ textarea, fit }`; call `fit()` after every change. Its look comes from the node alone: never style it elsewhere. Never below 16 px on touch devices, or iPhones zoom in |
| `CitranaAnnotationFonts` | `setMode(node, mode)`, `setBold()`, `setItalic()`, `isHandwritten()`, `isBold()`, `isItalic()`, `ensureLoaded()`, `MODE_NORMAL`, `MODE_HANDWRITTEN`. Normal is Arial, and Arial Black for bold; hand-written is Shantell Sans. Old Caveat files are still recognised |
| `CitranaColorPicker` | `createInput({ color, title, context, onPick })`, `attach()`, `destroy()`, `getValue()`, `setValue()`, `initGrahaBar()`, `setGrahaPickCallback()`, `fromKonvaShape()`, `applyToKonvaArrow()`, `isPickerPopupTarget()`, `isPickerDialogOpen()`, `SWATCHES`. Falls back to the browser's own colour field if the picker did not load |

### Menus and Edit UI

**`ContextMenu`** (`app.contextMenu`)

| Function | Does |
|----------|------|
| `openContextMenuAtClientPoint(x, y)` | Finds what is there and opens its menu |
| `showChartMenu()`, `showHouseMenu()`, `showPlanetMenu()` | The three menus |
| `handleAction(action, houseNumber, { planetId, abbr })` | **Runs every action.** Canvas Items uses it too |
| `shouldBlockCanvasContextMenu()` | Turned off, drawing, or another tool than Select or Hand |
| `isCanvasContextMenuEnabled()`, `setCanvasContextMenuEnabled()`, `toggleCanvasContextMenu()` | On with a mouse, off on touch screens, until the user decides |
| `findPlanetContextById(planetId)`, `findPlanetTextNode(houseNumber, planetId)` | A Graha from its ID |
| `getActiveChartTemplate()`, `openPlanetEditor()`, `removePlanetFromHouse()`, `clearHousePlanets()` | |

Actions: `create-south-indian`, `create-north-indian`, `set-lagna`, `set-first-house` (North), `clear-house`, `rename-planet` (Edit Graha), `delete-planet`, `toggle-aspect-pin`, `toggle-presentation-view`, `reset-chart`, `reset-drawings`, `clear-chart`.

**`CitranaItemsMenu`** (`app.itemsMenu`) — `open()`, `close()`, `render()`, `refresh()` (draws the list again, and keeps the place and the keyboard focus), `refreshSelectionHighlight()`, `runChartAction()` (shared with the context menu), `runPanelAction()` (its own), and `escapeHtml(text)`. See [Canvas Items](#canvas-items).

**`EditUI`** (`app.drawingTools.editUI`)

| Function | Does |
|----------|------|
| `show(element, tool)`, `hide()`, `isEditUIVisible()` | `hide()` records one undo step if anything changed |
| `getEditTarget()` | The drawing itself, not its invisible box |
| `updateStrokeWidth()`, `updateStrokeColor()`, `updateTextColor()`, `setAnnotationBold()`, `setAnnotationItalic()`, `setAnnotationAlign()` | |
| `setDeleteCallback(callback)` | What its delete button does |
| `markEditDirty()` | **Call after every change to a style** |

### Undo, sessions, and zoom

| Module | Functions |
|--------|-----------|
| `CitranaHistory` (`app.history`) | `record(label)`, `undo()`, `redo()`, `canUndo()`, `canRedo()`, `resetToState(state, label)`. 50 steps, each a full copy. Use `app.recordHistory()` instead of `record()` |
| `CitranaSession` | `capture(app)`, `validate(data)`, `readFile(file)`, `applyOptions(app, options)`, `download(session, fileName)`, `buildExportFileName()`, `normalizeDownloadFileName(fileName, extension)`, `isValidFileName()`, `formatTimestamp()`, `FORMAT`, `VERSION`, `FILE_EXTENSION` |
| `CitranaZoom` | `computeNextScale(oldScale, direction, zoomStep)`, `resolveZoomStep(value)`, `VALID_STEPS`, `MIN_SCALE` (0.1), `MAX_SCALE` (5) |

### Small helpers

| Module | Functions |
|--------|-----------|
| `CitranaDevice` | `isTouchDevice()`, `isMobileUA()`, `isCompactViewport()` (600 px or less), `isLaserViewport()` (always true), `hasFinePointer()` |
| `CitranaRashis` | `RASHIS` (`{ name, icon, number }`), `NAMES`, `NUMBERS`, `getName(rashiNumber)`, `getNumberForHouseIndex(index)`, `iconHtml(icon)` |
| `citranaDebug(...)` | On by default. `localStorage.setItem('citrana_debug', '0')` turns it off. Use `console.error` for real failures |

## Behaviour reference

### Keyboard

| Key | Does |
|-----|------|
| **V** **A** **L** **P** **K** **T** **H** | Select, Arrow, Line, Pen, Laser Pointer, Text, Hand. Heading has no key |
| **Shift**, held | Snaps an Arrow or Line, or the end being dragged, to 15° |
| **1**–**5** | Pages of the Graha Library |
| **D** | Aspect Lines on or off |
| **I** | Opens and closes Canvas Items |
| **+** **=** / **-** | Zoom, when it is unlocked |
| **0** | Zoom to fit |
| **Delete** | The selected Graha, else the selected Annotation (Select tool) |
| **Ctrl/Cmd+Z** | Undo |
| **Ctrl/Cmd+Y**, **Ctrl/Cmd+Shift+Z** | Redo |
| **?** or **/** | Help |
| **Escape** | Closes the window or menu, else leaves Presentation View |
| **Tab** | Stays inside an open window |

Other Ctrl, Cmd, and Alt combinations belong to the browser. With a window open, only Escape, Tab, and **I** work. While text is being edited, no shortcut does.

### Options

All live in `app.options`, in `localStorage`, and in session files. Undo never touches them.

| Option | Key in `app.options` | Setter | `localStorage` | Default |
|--------|----------------------|--------|----------------|---------|
| Zoom Step | `zoomStep` | `setZoomStep(step)` | `citrana_zoom_step`: `fine`, `small`, `medium`, `large` | `fine` (1%) |
| Link Rahu and Ketu | `linkRahuKetu` | `setLinkRahuKetu(isLinked)` | `citrana_link_rahu_ketu`: `0` when off | On |
| Show Aspect Lines | `showAspectLines` | `setShowAspectLines(show)` | `citrana_show_aspect_lines`: `1` when on | Off |
| Animate Aspect Lines | `animateAspectLines` | `setAnimateAspectLines(animate)` | `citrana_animate_aspect_lines`: `0` when off | On |
| Rahu and Ketu Aspects | `rahuKetuAspects` | `setAspectChoice(option, aspects)` | `citrana_rahu_ketu_aspects`: `3,11` | 3, 11 |
| Maandi Aspects | `maandiAspects` | `setAspectChoice(option, aspects)` | `citrana_maandi_aspects` | None |
| Hide North Indian Chart Indicators | `northHideIndicators` | `setNorthHideIndicators(hide)` | `citrana_north_hide_indicators`: `1` when hidden | Shown |
| Hide South Indian Chart Indicators | `southHideIndicators` | `setSouthHideIndicators(hide)` | `citrana_south_hide_indicators`: `1` when hidden | Shown |
| Save Chart Only | `saveChartOnly` | `setSaveChartOnly(enabled)` | `citrana_save_chart_only`: `1` when on | Off |

An option at its default has no key, except Zoom Step and the two choices, which are written each time they are set.

### Canvas Items

The panel lists **Canvas**, **Chart**, **Set Lagna as …** (North), **Chart Actions**, **Bhavas**, **Grahas**, and **Annotations**. It works the same on desktop and touch, and is the main way to do things on a phone.

**It stays open, unless the next step is on the canvas.**

| Stays open | Closes |
|------------|--------|
| Delete a Graha or an Annotation | Create a chart |
| Clear a Bhava, set the Lagna or First Bhava | Select, edit, or style something |
| Pin and unpin Aspect Lines | Presentation View |
| Clear Selection, Context Menu and Graha Library on/off, reset the library's position | Reset Chart, Reset Annotations, Clear Canvas: each asks first |

### Undo

50 steps. A step holds the chart (type, Lagna, Grahas, centre label) and the Annotations.

| Covered | Not covered |
|---------|-------------|
| Creating, resetting, and clearing | Zoom and pan, which stay as they are |
| Placing, moving, editing, and removing Grahas; the Lagna | Selection, tool, library page, windows, Presentation View |
| Drawing, moving, adjusting, styling, and deleting Annotations | Options and pins |
| Text and the centre label | Laser strokes |

One edit is one step: the style bar, the Graha bar, and text record when they close.

Labels in use: `Start`, `Imported session`, `Create South Indian chart`, `Create North Indian chart`, `Set Lagna`, `Clear Bhava`, `Clear canvas`, `Reset chart`, `Reset annotations`, `Add Graha`, `Move Graha`, `Edit Graha`, `Remove Graha`, `Draw arrow`, `Draw line`, `Draw pen stroke`, `Add text`, `Add heading`, `Move drawing`, `Adjust drawing`, `Delete drawing`, `Edit arrow`, `Edit line`, `Edit pen`, `Edit text`, `Edit heading`, `Edit centre label`.

## Interface and CSS

Everything floats over a canvas that fills the screen: white, 1 px black border, 8 px radius, soft shadow. Black on white turns white on black on hover. Light theme only.

| Element | Desktop | 768 px and below |
|---------|---------|------------------|
| Toolbar `.floating-top-toolbar` | Top centre, 40 px buttons | 32 px buttons, scrolls sideways with chevrons and faded edges |
| Graha Library `#graha-library` | Top left, movable | Above the zoom bar, 6 × 2, swipe the dots to change page |
| Zoom bar `.floating-zoom-controls` | Bottom left | Bottom centre |
| Help `#help-btn` | Top right | Bottom left |
| About `#about-btn` | Bottom right | Bottom right |
| Edit UI `.floating-edit-ui`, Graha bar `#text-edit-controls` | Bottom centre | Near the top, scrolls like the toolbar |

**Breakpoints:** 769 px and above is desktop; 768 px and below is tablet and phone; 600 px and below has compact menus and a fixed chart size. Desktop is the main target.

**Order matters:** the `@media (max-width: 768px)` blocks that change buttons and windows come **after** their base rules. Keep new ones there.

**Variables in `:root`**

| Variable | For |
|----------|-----|
| `--sat`, `--sar`, `--sab`, `--sal` | Safe areas around a notch and the home bar |
| `--ui-inset`, `--ui-inset-sm` | Distance from the edges: 20 px, 10 px on phones |
| `--ui-bottom-pad`, `--ui-bottom-stack` | Phones: the bottom edge, and the room under the library |
| `--zoom-controls-block-height`, `--corner-btn-size` | Zoom bar, Help, and About: 48 px, 50 px on phones |
| `--window-pad`, `--scrollbar-space` | Large windows: 32 px, 20 px on phones, equal left and right with or without a scrollbar |
| `--cp-*` | Colour picker |

Small windows (confirmation, export) use 24 px, and 20 px on phones.

**Layers (`z-index`)**

| Layer | What |
|-------|------|
| 500, 9000 | Canvas hints; 9000 while Welcome is open |
| 800 | Toolbars while Welcome is open (`body.welcome-modal-open`) |
| 1000, 1001 | Toolbars and library; Help and About. Safari on iPhone and iPad needs 9999–10001 |
| 8999, 9100 | Welcome's background, and Welcome |
| 10000–10002 | Windows, the text box, and a library being dragged |

**Accessibility:** every window has `role="dialog"`, a label, and a description; focus moves in, stays in, and returns. Buttons with only an icon have an `aria-label`. The canvas is `role="application"`.

**Home Screen on iPhone:** `apple-mobile-web-app-status-bar-style` must stay `default`. With `black-translucent`, iOS leaves an unusable strip at the bottom. It is read only when the icon is added.

## Where to change what

| To… | Change |
|-----|--------|
| Add a Graha to the library | A line in `PAGES`, `citrana-graha-data.js`, and the same in `skills/citrana-session/` (`session.py` and `SKILL.md`) |
| Change how Grahas look or behave on the chart | `citrana-chart-grahas.js` — both charts at once |
| Change Bhava borders, colours, or numbers | The South or North template |
| Change an aspect rule | `RULES`, `CHOICES`, `GRAHAS` in `citrana-aspects.js` |
| Change how lines avoid things | `COST` and `CANDIDATES` in `citrana-aspect-paths.js`, with `test_paths.py` |
| Add a chart type | A class that extends `ChartTemplate`, `createChart()` in `ChartCoordinator`, and `CHART_TYPES` in `citrana-session.js` |
| Add a drawing tool | `citrana-{tool}.js` with `toolMethods`; the `Object.assign` list and the `startDrawing()` / `draw()` switches in `citrana-drawing-commons.js`; a toolbar button; its label in `stopDrawing()`; [Script load order](#script-load-order) |
| Add an option | `app.options` in `citrana-app.js`; a setter in `citrana-app-options.js`; a row in `index.html`; `capture()`, `applyOptions()`, and `validateOptions()` in `citrana-session.js`, as **optional** |
| Add a menu action | `handleAction()` and a menu in `citrana-context-menu.js`; a button in `citrana-items-menu.js`, and decide whether the panel stays open |
| Make a change undoable | `app.recordHistory('Label')` after it. The data must be in `getChartData()` or a `drawing-*` node |
| Save something new in a session | See [Session file](ARCHITECTURE.md#session-file), and update `skills/citrana-session/` |
| Add a shortcut | `handleCanvasKey()` in `citrana-app-shortcuts.js`; the list in Help; [Keyboard](#keyboard) |
| Add a window | Markup with `role="dialog"` in `index.html`; `openModal()` and `closeModal()`; `isModalBlockingShortcuts()` |
| Tell the user something | `app.showAlertDialog()` |
| Change zoom steps, or the size after a fit | `citrana-zoom.js`; `settings.fit` in each template |
| Change colours to pick from | `SWATCHES` in `citrana-colorpicker.js` |
| Change hints on the empty canvas | `HINTS` in `citrana-canvas-hints.js`, and `assets/images/hint-*.png` |
| Change Help or Welcome | `index.html`. Keep Help in step with the README's Usage Guide |

## Code style

- ES6+, four spaces, single quotes. Small functions with plain names; look at the file around you.
- Comments say **why**, in one line where possible.
- Classes for styling, in `styles.css`. No inline styles in `index.html`.
- Every file starts like this:

```javascript
/**
 * citrana-example.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * One line that says what the file holds
 */
```

## Testing

[Playwright](https://playwright.dev/python/) drives real browsers. Which file covers what is in [scripts/README.md](scripts/README.md#browser-tests).

- **Every fix needs a test that fails without it.** When behaviour changes on purpose, change its test in the same commit.
- Use the app as a person would, with the helpers in `tests/citrana.py` (`create_chart()`, `place()`, `draw()`, `items()`, `settle()`, …). `settle()` also waits for the Aspect Lines.
- Mark tests that need a mouse with `desktop`, and those that need a finger with `touch`.
- **Never depend on speed.** GitHub's machines are slow. Wait for a state, and count work instead of milliseconds.
- A page error fails the test, even when every assertion passed.
- When a release changes what session files hold, save one from each chart type in `tests/files/`.
- Looks, two-finger zoom, and real phones are not covered. Check them by hand before a release.

## Workflows and releases

| Workflow | Runs on | Does |
|----------|---------|------|
| `tests.yml` | Pushes to `dev`, pull requests into `main` | Chrome, Firefox, Safari's engine, iPhone size, and the minified build, each shared between three machines (`--part 1/3`). **All tests passed** is the check that `main` requires |
| `static.yml` | Pushes to `main`, unless only docs, scripts, tests, or skills changed | Minifies the CSS and every `citrana-*.js`, points `index.html` at the results, and deploys to GitHub Pages |
| `codeql.yml` | Pushes to `main`, pull requests into it, and every Saturday | Security analysis |

`tests/build_minified.py` reads its steps from `static.yml` by name. When you rename a step there, change `STEPS`.

**Release**

1. Set the version and date at the top of `CHANGELOG.md`. The version in About (`index.html`) must match, and a test checks it.
2. Update the date (`lastmod`) in `sitemap.xml`, and the supported version in `SECURITY.md`.
3. Try it on a real phone, from the test site of `dev`.
4. Open a pull request from `dev` into `main`, and merge it when **All tests passed** is green. That updates [citrana.soothsayer.life](https://citrana.soothsayer.life).
5. Tag it, such as `v2.1.0`.
