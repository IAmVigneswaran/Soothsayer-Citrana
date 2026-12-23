# Changelog

All notable user-facing changes to Citrana are documented here.

---

## 2.1.0

**🎉 Released:** 23rd December 2026

Citrana 2.1.0 is built on a completely refactored codebase. It is now organised into smaller, focused files, backed by automated tests, and easier to maintain for both people and AI coding agents. This release introduces **Aspect Lines**: select a Graha and see at a glance which Bhavas it aspects, in both North and South Indian charts. Press **D** (for Drishti) to show or hide them.

### Aspect Lines

- **Show Aspect Lines** — press **D**, or turn it on in **Options**, then select a Graha. Dotted arrows lead to every Bhava it aspects. Off by default
- **Clear arrows** — all arrows of a Graha start at one dot in its colour, right beside it. Each points deep into the aspected Bhava, clear of other Grahas and numbers
- **Smart paths** — lines curve around Grahas and Bhava numbers, and cross each other as little as possible. The same chart looks the same on every device
- **Always moving with you** — drag a Graha and its lines follow, gliding to their new places. The dots flow towards the aspected Bhavas. For still lines, turn off **Animate Aspect Lines** in **Options**
- **Several Grahas at once** — **Shift-click** a Graha to pin its lines, or choose **Pin Aspect Lines** from its menu. **Canvas Items** can pin or unpin all of them
- **Shared Bhavas** — a Bhava aspected by several Grahas is divided into equal bands of their colours
- **Pournami Yoga** — while the Sun is in the 7th from the Moon, the Moon aspects the 6th, 7th, and 8th
- **Your tradition** — choose the aspects you follow for **Rahu and Ketu** (3rd, 5th, 7th, 9th, 11th, 12th) and for **Maandi** (2nd, 7th, 12th)
- **Navagrahas and Maandi only** — in English, Tamil, and Hindi. Other Grahas in the **Graha Library** have no aspect lines
- **Saved and exported** — **Save Session** keeps your choices and pins, and an exported PNG shows the lines you see

### Rahu and Ketu

- **Always opposite** — place or move one, and the other goes to the 7th from it. On by default; turn off **Link Rahu and Ketu** in **Options** to place them freely

### Annotations

- **Move arrows and lines** — drag them anywhere along their length, like every other Annotation. The end handles still adjust each end
- **Snap to 15°** — hold **Shift** while drawing an arrow or line, or while dragging an end handle
- **One selection outline** — selected arrows and lines now have the same dashed outline as everything else

### Easier to use

- **Canvas Items stays open** — delete several Grahas, clear Bhavas, or set the Lagna in one go. It closes when the next step is on the canvas
- **Create a chart first** — drag a Graha onto an empty canvas, and a message shows you how to create a chart
- **Leave Presentation View** — press **Escape**, or on touch devices, tap the screen and then the **X** in the top-right corner

### AI skill

- **Let an AI make your charts** — the new `skills` folder teaches your AI assistant to write session files. Give it the Graha positions, and open the result with **Open Session**. North and South Indian, in English, Tamil, or Hindi

### Bug fixes

**Charts and Annotations**

- Graha colours and positions are kept after undo, redo, and opening a session
- Text, headings, and the South Indian centre label keep their size, place, and style while you edit them, at any zoom
- **Bold**, **Italic**, and **Normal** work again for text and headings
- Pen strokes can be selected, edited, and deleted straight after drawing
- Annotations on South Indian charts stay in place when you open a session on another screen, or resize the window and undo. For files saved before 2.1.0, open them in the same window size and save them again
- Colours can still be changed when the colour picker fails to load

**Files**

- Exported PNGs no longer show selection outlines and end handles
- File names keep dates such as **12/05/1990** (saved as 12-05-1990)
- Damaged session files are refused with a clear message, and your chart stays as it was

**Screen and keyboard**

- Menus and windows fit on small screens, with equal space on both sides
- Browser shortcuts such as **Ctrl+P** / **Cmd+P** no longer switch tools
- Opened from the iPhone Home Screen, Citrana now reaches the bottom of the screen. If you already have the icon, use **Save Session** first, then remove it and add it again

### Under the hood

- **Modular codebase** — the app, the charts, and the drawing tools are split into smaller files, and both charts share one foundation
- **Automated tests** — more than 600 tests run on every update, in Chrome, Firefox, and Safari's engine, and at iPhone size

---

## 2.0.0

**🎉 Released:** 29th June 2026

Citrana 2.0.0 is a major update focused on chart workflow, Annotations, sessions, and a clearer experience on desktop and touch devices. Highlights include **Save Session**, undo/redo, the **Canvas Items** panel, **Presentation View**, and an expanded Graha library with Upagrahas.

### Charts and Grahas

- **Clearer Lagna setup** — South Indian: **Set as Lagna** on a Bhava. North Indian: **Set as First Bhava** or **Set Lagna as …** from the chart menu (same flyout on desktop and touch)
- **Bhava numbering** — South Indian menus and Canvas Items show Bhava numbers relative to Lagna
- **Clear Bhava** — remove every Graha from the Bhava you selected
- **60 Grahas** — Page 5 of the Graha Library adds nine Upagrahas before Uranus, Neptune, and Pluto
- **Edit or delete from the menu** — right-click any Graha for **Edit Graha** or **Delete Graha**
- **Retrograde Grahas** — shown with underlined text (no shortened labels)
- **Selection Pill** — a dashed highlight behind selected Grahas and Annotations so coloured labels stay readable
- **Graha Library shortcuts** — press **1**–**5** to switch library pages
- **Rashi icons** — zodiac icons in **Set Lagna as …** menus and South Indian Bhava rows in Canvas Items

### Annotations

- **Richer colour controls** — 16-colour palette, transparency, and eyedropper when editing Grahas or Annotations
- **Improved arrows** — unified shaft and head with even transparency
- **Natural pen strokes** — velocity-based taper for a more handwritten feel (saved in session files)
- **Select and move pen strokes** — use the Select tool to reposition pen Annotations
- **Multi-line text and headings** — **Shift+Enter** for a new line, **Enter** to finish
- **Hand-written style** — optional self-hosted **Shantell Sans** for text and headings, with **Normal** and **Hand-written** toggles; bold and italic use font weight and style
- **Text and heading styles** — bold, italic, alignment, and font mode stay in sync with the canvas
- **Arrow and line control points** — draggable endpoints on desktop with clear hover feedback
- **Laser Pointer** (**K**) — temporary highlight for presentations; not saved or undoable
- **Stroke defaults** — Pen, Arrow, and Line start at 4px

### Sessions, export, and options

- **Save and Open Session** — download or restore a `.citrana.json` working file (chart, Grahas, Annotations, and Options); save to any cloud storage and open on another device to resume where you left off
- **Save As dialogs** — choose or edit the file name before **Save Session** or **Export PNG**; timestamped defaults; `.citrana.json` and `.png` extensions enforced
- **Session open and errors in-app** — **Open Session** shows a dialog before the file picker; only `.citrana.json` files are accepted; invalid files show the same modal style
- **Fresh start on refresh** — each visit begins with a blank canvas unless you open a session
- **Options** (gear icon in the toolbar):
  - **Zoom Step** — **Fine (1%)** default, plus Small, Medium, and Large steps for zoom buttons, keyboard **+**/**−**, and scroll wheel
  - Hide North or South chart indicators
  - **Save Chart Only** — export only the chart area (fitted, transparent, no watermark)
- **Zoom lock** — on by default; unlock from the zoom bar when you need to zoom freely. **Reset Zoom** always works

### Canvas Items and presentation

- **Canvas Items** (**I**) — one panel for chart actions, Bhavas, Grahas, Annotations, and canvas controls on desktop and touch
  - **Section Anchors** jump between sections while the header stays fixed
  - Under the **Canvas** section: **Clear Selection**, **Context Menu** on/off, **Graha Library** on/off (green/red row tint), and **Reset Graha Library Position** (default layout)
  - Text and Heading rows offer separate **Edit text** and **Style** actions
- **Presentation View** — hide toolbar, zoom bar, Graha library, Help, and About for a clean on-screen chart
- **Graha Library visibility** — show or hide the library under Canvas Items (separate from Presentation View)
- **Context Menu on touch** — off by default on touch devices; enable under Canvas Items in the **Canvas** section
- **Graha Library paging** — swipe the dots bar on mobile (chevron hints; dots remain tappable)
- **Mobile toolbar** — Arrow, Line, Pen, and Laser Pointer on narrow screens; chevron scroll on the toolbar and Edit UI when controls overflow
- **Mobile layout** — improved spacing for iPhone home-screen install (notch and home bar); clearer default zoom on compact viewports
- **Canvas hints** — on a blank canvas, illustrated tips point to the Graha Library, toolbar, zoom bar, and Help; they hide after you create a chart, place a Graha, or add an Annotation

### Undo and redo

- Up to **50 steps** via toolbar buttons or **Ctrl+Z** / **Cmd+Z** and **Ctrl+Y** / **Cmd+Shift+Z**
- Tracks chart changes, Graha placement and edits, Lagna, resets, and Annotation edits
- Does not track zoom, pan, tool selection, laser pointer strokes, or Presentation View

### Accessibility

- Modals support screen readers, **Escape** to close, and **Tab** focus trapping
- Chart canvas and overlays use clearer roles and labels

### Bug fixes

**Chart and Graha placement**

- Grahas now drop into the Bhava under your pointer, not always Bhava 1
- Dragging a placed Graha while zoomed or panned targets the correct Bhava
- **Set as First Bhava** on North Indian charts sets the correct Lagna Rashi
- One-shot Bhava targeting for library drops clears correctly after tap on empty canvas

**Menus and touch**

- Long-press on mobile opens the Bhava menu, not the chart menu
- Graha and Bhava menus no longer open the wrong chart menu
- North Indian **Set Lagna as …** submenu works in Firefox
- Keyboard shortcuts no longer fire behind open dialogs

**Zoom, layout, and editing**

- Zoom percentage updates correctly when zooming or resetting
- **Reset Zoom** returns to the correct fit for each chart type
- Chart reset clears stale drop targets and closes the Edit UI
- Heading Annotations show the correct Edit UI when selected
- **Delete** removes the selected Graha first, then the selected Annotation
- Safari toolbar no longer drifts on resize; iPhone and desktop chrome positions corrected
- Welcome loading animation stops when the modal is closed early
- Touch drawing no longer stacks duplicate tap handlers

---

## 1.0.0

**🎉 Released:** 9th August 2025

First public release of **Citrana**.
