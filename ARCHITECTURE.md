# Citrana Architecture

How Citrana is put together: its structure, how the parts depend on each other, what happens when someone does something, and what is stored. For rules, the API, and where to change what, see [AGENT.md](AGENT.md).

## Table of Contents

1. [Design principles](#design-principles)
2. [Project structure](#project-structure)
3. [Component overview](#component-overview)
4. [How classes are assembled](#how-classes-are-assembled)
5. [Start-up](#start-up)
6. [The canvas](#the-canvas)
7. [Data formats](#data-formats)
   - [Graha](#graha)
   - [Undo step](#undo-step)
   - [Session file](#session-file)
8. [State](#state)
9. [Data flows](#data-flows)
   - [Placing a Graha](#placing-a-graha)
   - [Moving a Graha](#moving-a-graha)
   - [Setting the Lagna](#setting-the-lagna)
   - [Selecting](#selecting)
   - [Aspect Lines](#aspect-lines)
   - [Drawing an Annotation](#drawing-an-annotation)
   - [Moving and editing an Annotation](#moving-and-editing-an-annotation)
   - [Menus](#menus)
   - [Undo and redo](#undo-and-redo)
   - [Saving and opening a session](#saving-and-opening-a-session)
   - [Exporting a PNG](#exporting-a-png)
   - [Zoom](#zoom)
   - [Presentation View](#presentation-view)
10. [Delivery](#delivery)
11. [Known limitations](#known-limitations)

## Design principles

- **Browser only.** No server and no build step. The repository is the website; minifying happens only on deploy.
- **One canvas, one layer.** The chart, Grahas, Aspect Lines, and Annotations are Konva nodes on a single layer. The laser has a canvas of its own.
- **Controls are HTML.** Toolbars, windows, and bars float over the canvas.
- **One hub.** `window.app` owns one of each main class. Modules reach each other through it.
- **One way in to the chart.** `ChartCoordinator` hides which chart is on the canvas. What both charts share is in `ChartTemplate`; each chart adds only what is special about it.
- **Nothing derived is stored.** Aspect Lines, outlines, and handles are worked out from the chart, so undo and sessions never need to know about them.
- **Nobody waits.** Slow work, such as planning Aspect Lines, runs in the background in slices of a few milliseconds.

## Project structure

```text
Soothsayer-Citrana/
├── index.html                       The page, every window, Help, and the script tags
├── assets/
│   ├── css/styles.css
│   ├── js/
│   │   ├── citrana-app.js           Hub: start-up, tools, selection
│   │   │   ├── citrana-app-dialogs.js      Windows
│   │   │   ├── citrana-app-export.js       PNG export
│   │   │   ├── citrana-app-history.js      Undo and sessions
│   │   │   ├── citrana-app-options.js      Options
│   │   │   ├── citrana-app-pointer.js      Mouse, touch, wheel
│   │   │   ├── citrana-app-screen.js       Presentation View, mobile fixes
│   │   │   └── citrana-app-shortcuts.js    Keyboard
│   │   ├── citrana-chart-coordinator.js    One way in to the chart
│   │   ├── citrana-chart-commons.js        What both charts share
│   │   │   ├── citrana-chart-grahas.js     Drawing, selecting, dragging Grahas
│   │   │   ├── citrana-chart-links.js      Rahu and Ketu
│   │   │   ├── citrana-chart-saving.js     Chart data
│   │   │   ├── citrana-chart-templates-south.js
│   │   │   └── citrana-chart-templates-north.js
│   │   ├── citrana-planet-system.js        Graha Library
│   │   │   ├── citrana-graha-data.js       The 60 Grahas
│   │   │   └── citrana-rashis.js           The 12 Rashis
│   │   ├── citrana-aspects.js              Aspect Lines: rules and drawing
│   │   │   └── citrana-aspect-paths.js     Where they run
│   │   ├── citrana-drawing-commons.js      What all tools share
│   │   │   ├── citrana-drawing-select.js
│   │   │   ├── citrana-drawing-move.js
│   │   │   ├── citrana-drawing-find.js
│   │   │   ├── citrana-drawing-restore.js
│   │   │   ├── citrana-drawing-snap.js     Shift: every 15°
│   │   │   ├── citrana-arrow.js            One file per tool
│   │   │   ├── citrana-line.js
│   │   │   ├── citrana-pen.js
│   │   │   ├── citrana-laser.js
│   │   │   ├── citrana-text.js
│   │   │   ├── citrana-heading.js
│   │   │   ├── citrana-control-points.js   End handles
│   │   │   └── citrana-graha-editor.js     Graha bar
│   │   ├── citrana-edit-ui.js              Style bar
│   │   ├── citrana-inline-editor.js        Editing text in place
│   │   ├── citrana-annotation-fonts.js
│   │   ├── citrana-colorpicker.js
│   │   ├── citrana-selection.js            Selection Pill
│   │   ├── citrana-context-menu.js         Right-click and long-press
│   │   ├── citrana-items-menu.js           Canvas Items
│   │   ├── citrana-history.js              Undo timeline
│   │   ├── citrana-session.js              .citrana.json files
│   │   ├── citrana-loading.js              Welcome's loading bar
│   │   ├── citrana-canvas-hints.js         Tips on an empty canvas
│   │   ├── citrana-zoom.js
│   │   ├── citrana-device.js
│   │   └── citrana-debug.js
│   ├── vendor/                      Konva, Lucide, JSColorPicker
│   ├── fonts/                       Shantell Sans
│   ├── images/   svgs/   favicon/
├── scripts/
│   ├── local-server.sh              Try it in a browser
│   ├── local-tests.sh               Run the tests
│   ├── lib/common.sh
│   └── README.md
├── tests/
│   ├── test_*.py
│   ├── citrana.py                   Shared steps
│   ├── conftest.py                  Set-up, and --part
│   ├── build_minified.py            The minified site, for GitHub
│   └── files/                       Sessions saved by released versions
├── skills/
│   ├── README.md                    How to use them
│   └── citrana-session/             Teaches an AI to make session files
│       ├── SKILL.md
│       ├── session.py               Makes and checks files
│       └── examples/
├── .github/workflows/
│   ├── tests.yml   static.yml   codeql.yml
├── AGENT.md   ARCHITECTURE.md   README.md   CHANGELOG.md
└── LICENSE   SECURITY.md   robots.txt   sitemap.xml
```

All files in `assets/js/` are in one folder. The tree shows which file belongs to which.

## Component overview

`CitranaApp` creates and owns everything below. The arrows show which part calls which.

```mermaid
flowchart TB
    App["<b>CitranaApp</b> · window.app<br/>tools, selection, windows, options, keyboard, export"]

    App --> Menus
    App --> Library
    App --> Tools

    Menus["<b>Menus</b><br/>ContextMenu<br/>CitranaItemsMenu"]
    Library["<b>Graha Library</b><br/>PlanetSystem<br/>CitranaGrahaData"]
    Coordinator["<b>ChartCoordinator</b><br/>one way in to the chart"]
    Charts["<b>ChartTemplate</b><br/>SouthIndianChartTemplate<br/>NorthIndianChartTemplate"]
    Aspects["<b>Aspect Lines</b><br/>CitranaAspects<br/>CitranaAspectPaths"]
    Tools["<b>DrawingTools</b><br/>every tool, Graha bar<br/>EditUI, CitranaLaser"]

    Menus --> Coordinator
    Menus --> Tools
    Library -->|"drop"| Coordinator
    Coordinator --> Charts
    Charts -->|"drag, select"| Aspects
    Charts -->|"edit a Graha"| Tools
```

| Not drawn above | Used by |
|-----------------|---------|
| `CitranaHistory`, `CitranaSession` | App: undo and session files. Sessions also ask `CitranaAspects` for pins and choices |
| `CitranaAspects` | Also App (selection, options, export) and both menus (pins) |
| `CitranaLoading`, `CitranaCanvasHints` | App: the first visit, and an empty canvas |
| `PlanetSystem` | Also Canvas Items: showing the library, and its position |

| Helper | Used by |
|--------|---------|
| `CitranaDevice` | Nearly everything that differs between mouse and touch |
| `CitranaSelection` | Grahas, Annotations, Aspect Lines, export |
| `CitranaZoom` | App, coordinator, options, sessions |
| `CitranaRashis` | Both charts and both menus |
| `CitranaInlineEditor` | Text, Heading, and the South Indian centre label |
| `CitranaAnnotationFonts` | App (loading) and Edit UI |
| `CitranaColorPicker` | Edit UI, Graha bar, arrows, restored drawings |
| `citranaDebug` | Everything |

## How classes are assembled

Three classes are too large for one file. Each has a file of its own that joins its parts with `Object.assign(Class.prototype, …)`. Inside a part, `this` is the class.

```mermaid
flowchart LR
    AppParts["CitranaAppDialogs<br/>CitranaAppExport<br/>CitranaAppHistory<br/>CitranaAppOptions<br/>CitranaAppPointer<br/>CitranaAppScreen<br/>CitranaAppShortcuts"]
    AppParts --> App["<b>CitranaApp</b><br/>citrana-app.js"]

    ChartParts["CitranaChartGrahas<br/>CitranaChartLinks<br/>CitranaChartSaving"]
    ChartParts --> Chart["<b>ChartTemplate</b><br/>citrana-chart-commons.js"]
    Chart -->|"extended by"| South["SouthIndianChartTemplate"]
    Chart -->|"extended by"| North["NorthIndianChartTemplate"]

    DrawParts["CitranaDrawingSelect<br/>CitranaDrawingMove<br/>CitranaDrawingFind<br/>CitranaDrawingRestore<br/>CitranaDrawingSnap"]
    ToolParts["toolMethods of<br/>CitranaArrow, CitranaLine, CitranaPen<br/>CitranaLaser, CitranaText, CitranaHeading<br/>CitranaControlPoints, CitranaGrahaEditor"]
    DrawParts --> Draw["<b>DrawingTools</b><br/>citrana-drawing-commons.js"]
    ToolParts --> Draw
```

The parts must load before the file that joins them. The full order is in [AGENT.md](AGENT.md#script-load-order).

## Start-up

```mermaid
sequenceDiagram
    participant Page as index.html
    participant Loading as CitranaLoading
    participant App as CitranaApp
    participant Parts as Components

    Page->>Loading: runs at once, no defer
    Loading-->>Page: first visit: shows Welcome, counts the files
    Page->>Page: deferred scripts run in order
    Page->>App: DOMContentLoaded: window.app = new CitranaApp()
    App->>App: reads the options from localStorage
    App->>App: setupCanvas(): stage and layer
    App->>Parts: setupComponents()
    Parts-->>App: coordinator, library, drawing tools, menus, history ("Start"), hints
    App->>App: pointer, keyboard, and window listeners
    App->>Loading: appStarted()
    Loading-->>Page: counts fonts and images, then "Ready!"
```

Each visit starts with an empty canvas. The key `citranaChartData`, from old versions, is removed.

## The canvas

One stage, one layer. From bottom to top:

1. The chart group (`south-indian-chart` or `north-indian-chart`): Bhavas, `aspect-lines`, the Selection Pill, Grahas
2. The number boxes (North: `rashi-number-boxes-group-north`)
3. Annotations, and their invisible boxes while the Select tool is active
4. Handles

The laser is a separate canvas on top, `.citrana-laser-canvas`.

| Name | Is |
|------|----|
| `house-{n}` | A Bhava, 1–12 |
| `planet-{abbr}-{house}-{id}` | A Graha's text. It also carries `_planetId` and `_planetHouseNumber`: use those, never parse the name |
| `planet-hit-{id}` | The invisible area that makes a Graha easy to grab |
| `selection-pill` | The outline of what is selected |
| `aspect-lines` | All Aspect Lines. In it, `aspects-of-{id}` per Graha, with `aspect-origin`, `aspect-line-{n}`, and `aspect-head-{n}`; and `aspect-tint-{n}` per Bhava |
| `drawing-arrow`, `drawing-line`, `drawing-pen`, `drawing-text`, `drawing-heading` | Annotations |
| `bounding-box-{type}` | The invisible box of an arrow, line, or pen stroke. It listens only while the Select tool is active |
| `control-point-start`, `control-point-end` | Handles |
| `lagna-line-{n}`, `center-label-text` | South Indian: Lagna line and centre label |
| `export-bg-rect` | The white background, only while exporting |

`listening: false` keeps the Selection Pill and Aspect Lines out of the way of clicks.

## Data formats

### Graha

Each Bhava in `houses` has a `planets` array:

```javascript
{
  abbr: 'Su',             // what it is; decides its aspects
  label: 'Su-20',         // what people see, up to 8 characters
  id: '3f2b8c1e-…',       // UUID, kept for good
  color: '#e2792e',
  retrograde: false,      // shown as an underline, never as part of the label
  rashiNumber: 5          // North Indian only
}
```

Labels from very old charts may end in `ᵣ`. It is removed when they are read, and `retrograde` is set.

### Undo step

```javascript
{
  chartData: {
    chartType: 'south-indian',      // or 'north-indian', or null
    lagnaHouse: 1,                  // South: a Bhava. North: a Rashi
    planetsByHouse: { 1: [ /* Grahas */ ] },
    centerLabel: 'Rashi Chart 1\nD1', // South only
    origin: { x: 340, y: 100 }       // South only: where the chart stood
  },
  drawingData: [ /* Konva nodes: { className, attrs } */ ]
}
```

Annotations are saved by their place on the canvas, so the chart has to come back to the same place. The North Indian chart always has one. The South Indian chart is drawn in the middle of the window, so it saves its `origin`. Files from before 2.1.0 have none, and it is placed for the present window.

Arrows also keep `arrowAnchors` and the size of their head; pen strokes keep `penTaperPoints`, `penTaperWidths`, `penStrokeColor`, and `penBaseWidth`.

### Session file

`.citrana.json`: an undo step, with pins and options.

```javascript
{
  format: 'citrana-session',
  version: 1,
  exportedAt: '2026-12-23T09:30:00.000Z',
  chartData, drawingData,           // as above
  pinnedAspects: [ /* Graha IDs */ ],
  options: {
    northHideIndicators, southHideIndicators, saveChartOnly,       // required
    showAspectLines, animateAspectLines, linkRahuKetu,             // optional
    rahuKetuAspects, maandiAspects, zoomStep                       // optional
  }
}
```

**Changing it**

- The version stays **1** as long as old files open. Add new fields as **optional**, and give them a default when they are missing: files from 2.0.0 must keep opening.
- `validate()` refuses a file that is damaged or that Citrana does not know, before anything on the canvas changes. Add a check for every new field.
- IDs may only hold letters, digits, `_`, and `-`. Everything else in a file is untrusted text: escape it before it goes into `innerHTML`.
- Save a file from each chart type in `tests/files/`.
- Update `skills/citrana-session/`, which writes these files too. `test_skill.py` compares it with the app.

## State

| Where | What | Lives |
|-------|------|-------|
| `app.currentTool`, `app.zoomLocked`, `app.presentationView`, `app.exportWithWhiteBg` | The interface | This visit |
| `app.isExporting`, `app.isSessionBusy` | One export, save, or open at a time | While it runs |
| `template.houses`, `template.lagnaHouse` | The chart | Undo, sessions |
| `template.selectedPlanet`, `template.selectedHouse`, `drawingTools.selectedShape` | The selection | This visit |
| `template.dropTarget` | The Bhava clicked first. It receives the next Graha, once | Until a drop, or a click on empty canvas |
| `CitranaAspects` pins | Lines that stay up | Sessions |
| `CitranaHistory` | 50 steps | This visit |
| `app.options` | [Options](AGENT.md#options) | `localStorage`, sessions |

Other keys in `localStorage`:

| Key | Holds |
|-----|-------|
| `citrana_welcome_seen` | `true` once Welcome was closed |
| `citrana_context_menu_enabled` | `true` or `false` once the user has chosen. Before that: on with a mouse, off on touch screens |
| `citrana_graha_library_enabled` | `true` or `false` once the user has chosen. Before that: on |
| `citrana_debug` | `0` turns off messages for contributors |

Charts are **not** in `localStorage`. A refresh starts fresh; a session file or a PNG is what stays.

## Data flows

### Placing a Graha

```mermaid
sequenceDiagram
    actor User
    participant Library as PlanetSystem
    participant Coordinator as ChartCoordinator
    participant Chart as ChartTemplate
    participant App as CitranaApp

    User->>Library: lets go of a Graha
    Library->>Library: askForChart()
    alt no chart yet
        Library->>App: showAlertDialog("Create a Chart First")
    else
        Library->>Coordinator: a Bhava clicked first? else the one under the pointer
        Coordinator->>Chart: placePlanet(abbr, bhava)
        Chart->>Chart: addPlanetToHouse(), and the linked partner in the 7th
        Chart->>Chart: updatePlanetsInHouse()
        Chart->>App: recordHistory("Add Graha")
        App->>App: CitranaAspects.sync()
        Library->>App: notifyCanvasContentCreated()
    end
```

The mouse uses `handleDrop()`, and a finger `handleMobileDrop()`. Letting go over the library or a button does nothing. `findHouseAtChartPoint()` finds the Bhava, or the nearest one when the point is only just outside.

### Moving a Graha

1. While dragging, `resolveDropHouse()` names the Bhava below. `CitranaAspects.previewDrag()` draws the lines as they would be there, and `previewPartner()` shows the linked partner in the 7th from it.
2. On release, the same function decides where it lands. `movePlanet()` moves the Graha and its partner, as one undo step.
3. Dropped anywhere else, the Graha goes back.

### Setting the Lagna

| | South Indian | North Indian |
|---|---|---|
| What moves | The Lagna; Rashis stay | The Rashis; Bhavas stay |
| `lagnaHouse` holds | A Bhava of the grid | A Rashi |
| From a Bhava | **Set as Lagna** (`set-lagna`) | **Set as First Bhava** (`set-first-house`), which looks up its Rashi |
| From the chart | — | **Set Lagna as …** (`set-lagna`, with a Rashi) |
| Then | Bhava numbers count from it | `repositionPlanetsForNewLagna()` moves each Graha with its Rashi |

### Selecting

1. **Bhava:** a click highlights it in light grey, and makes it the `dropTarget`.
2. **Graha:** `selectPlanet()` adds the Selection Pill.
3. **Annotation:** `selectShape()` adds the Selection Pill, and handles for arrows and lines.
4. One replaces the other. A click on empty canvas clears all.
5. `notifyCanvasSelectionChanged()` updates Canvas Items and the Aspect Lines.

`_selectPointerDownOnDrawing` keeps an Annotation selected when the press began on it and ended elsewhere.

### Aspect Lines

```mermaid
flowchart TB
    Trigger["Selection changed, something recorded,<br/>an option set, or a drag moved"] --> Sync["CitranaAspects.sync()"]
    Sync --> Who["Which Grahas have aspects,<br/>and which of them are shown?<br/>dragged or selected, and pinned"]
    Who --> Same{"Has the chart<br/>changed?"}
    Same -->|No| Draw["Draw tints, dots, lines, heads"]
    Same -->|Yes| Plan["CitranaAspectPaths.planInSteps()<br/>in the background, 5 ms at a time"]
    Plan -->|"meanwhile: the present lines"| Draw
    Plan --> Ready["Curves for every Graha,<br/>planned together"]
    Ready --> Draw
    Draw --> Move{"Animate<br/>Aspect Lines?"}
    Move -->|Yes| Glide["Lines glide to their new places,<br/>dots flow"]
    Move -->|No| Still["Still, in their final place"]
```

- **Everything is planned, but only some of it is drawn.** That is why selecting a Graha costs almost nothing.
- **The same chart always gives the same lines**, on every device: the planner counts work, not time, and never uses chance.
- Movement redraws the layer without its click areas, about 30 times a second, and stops by itself.
- `restForExport()` puts everything in its final place before a PNG.

### Drawing an Annotation

1. A press calls `startDrawing()`, every move `draw()`, and the release `stopDrawing()`.
2. For an arrow or line, `snapDrawingEnd()` turns the end to the nearest 15° while Shift is down.
3. On release, a pen stroke is smoothed and tapered. `makeShapeSelectable()` runs once, the step is recorded, and the Select tool takes over (not after Pen or Laser).
4. The laser records nothing.

### Moving and editing an Annotation

| | Click | Double-click | Drag |
|---|---|---|---|
| Arrow, line | Selects, opens the style bar | — | Its body moves it; a handle moves one end |
| Pen | Selects | Opens the style bar | Moves it |
| Text, heading | Selects, opens the style bar | Edits the words | Moves it |

On touch screens, a tap selects and a double-tap opens.

Arrows, lines, and pen strokes are thin, so an invisible box catches the pointer. `bindPickRectDrag()` waits until the pointer has really moved, then `beginManualDrag()` moves the shape. The click that ends a drag does nothing. `EditUI.getEditTarget()` always returns the drawing, not its box.

On touch, `shouldPreserveTouchDrag()` tells the app to leave the gesture to the drawing.

### Menus

```mermaid
flowchart LR
    Press["Right-click,<br/>or hold for 500 ms"] --> Block{"Blocked?<br/>off · drawing ·<br/>other tool"}
    Block -->|No| Hit["What is there?"]
    Hit -->|Graha| GrahaMenu["showPlanetMenu()"]
    Hit -->|Bhava| BhavaMenu["showHouseMenu()"]
    Hit -->|Nothing| ChartMenu["showChartMenu()"]
    GrahaMenu --> Action["ContextMenu.handleAction()"]
    BhavaMenu --> Action
    ChartMenu --> Action
    Panel["Canvas Items"] -->|"shared actions"| Action
    Panel -->|"its own"| PanelAction["runPanelAction()"]
```

Every action exists once. Canvas Items calls the same one, then stays open or closes ([rule](AGENT.md#canvas-items)).

### Undo and redo

```mermaid
sequenceDiagram
    participant Code as Any change
    participant App as CitranaApp
    participant History as CitranaHistory

    Code->>App: recordHistory("Move Graha")
    App->>History: record(label)
    History->>App: captureHistoryState()
    App-->>History: chartData and drawingData, copied in full
    App->>App: CitranaAspects.sync(), update the buttons
    Note over History: later: undo() or redo()
    History->>App: restoreHistoryState(state)
    App->>App: loadChartData(), restoreDrawings()
    App->>App: puts zoom and pan back
```

While a step is being restored, nothing is recorded. A new change after an undo removes the steps that could have been redone. What is covered is in [AGENT.md](AGENT.md#undo).

### Saving and opening a session

```mermaid
flowchart LR
    Save["Save Session"] --> Name["Save As:<br/>file name"] --> Capture["CitranaSession.capture()"] --> File[".citrana.json"]
    File --> Read["readFile()<br/>validate()"]
    Read -->|damaged| Notice["Message, canvas unchanged"]
    Read -->|fine| Replace{"Anything on<br/>the canvas?"}
    Replace -->|"Yes: asks first"| Restore["restoreSessionState()"]
    Replace -->|No| Restore
    Restore --> Fresh["Chart, Annotations, options, pins,<br/>zoom to fit, new undo timeline"]
```

### Exporting a PNG

| | Whole canvas | Save Chart Only, with a chart |
|---|---|---|
| Shows | What is on the screen, at its zoom | The chart, fitted |
| Background | White or transparent | Transparent |
| Border and watermark | Yes, 100 px | No |
| Captured by | `captureCanvas()` | `captureChartOnly()`, cropped with `getExportCropRect()` |

Both ask for a name, show progress, use twice the resolution, leave out outlines and handles, and put the view and the selection back, also when something fails.

### Zoom

- Buttons, keys, and the wheel all use `CitranaZoom.computeNextScale()`, between 0.1 and 5. Buttons and keys zoom around the middle, the wheel around the pointer.
- Zoom starts **locked**. While it is, the wheel is left to the browser.
- `zoomToFit()` always works. On screens of 600 px or less, the scale is fixed: 65% South, 82% North. Otherwise the chart fills 70% of the screen, at most at 200%.

### Presentation View

`togglePresentationView()` sets `body.presentation-view`, and CSS hides everything but the canvas. Open bars close and keep their changes. To leave it: Escape, the menu, Canvas Items, or on touch screens the **X** that a tap brings back. It is not saved, and Undo does not cover it.

## Delivery

```mermaid
flowchart LR
    Dev["Push to dev"] --> Tests["tests.yml<br/>5 set-ups × 3 machines"]
    Dev --> Test["Test site"]
    Tests --> PR["Pull request<br/>dev → main"]
    PR --> Check{"All tests<br/>passed?"}
    Check -->|Yes| Merge["Merge to main"]
    Merge --> Deploy["static.yml<br/>minify, then GitHub Pages"]
    Deploy --> Live["citrana.soothsayer.life"]
```

Only the deployed copy is minified. `main` keeps the readable files.

**As an app:** `assets/favicon/manifest.json` lets people install Citrana. It needs a connection; there is no offline mode.

## Known limitations

- **One chart per canvas**, by design. Another chart needs another tab.
- **Desktop first.** Phones work, and Canvas Items is the main way to do things there.
- **iPhone Home Screen:** the status bar setting is read only when the icon is added, and iOS may leave an empty band if Citrana is opened with the phone on its side ([WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=336512)).
- **Brave Shields** must be off for everything to work.
