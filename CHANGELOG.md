# Changelog

All notable user-facing changes to Citrana are documented here.

---

## 2.1.0

**🎉 Released:** TBC

Citrana 2.1.0 brings **Aspect Lines**: select a Graha and see which Bhavas it aspects, in both North and South Indian charts. Arrows and lines can now be moved like any other Annotation, there is a way out of **Presentation View** on touch devices, and many fixes make undo, sessions, and charts more dependable.

### Aspect Lines

- **Show Aspect Lines** — turn it on in **Options**, then select a Graha to see dotted arrows to every Bhava it aspects. Off by default
- **Clear arrows** — each arrow starts right beside its Graha and points deep into the aspected Bhava, stopping before any names and keeping clear of the numbers
- **Smart paths** — all the lines are planned together: they go around names and numbers and cross each other as little as possible. The same chart always gives the same lines, on every device
- **Gliding lines** — move a Graha and its lines glide to their new places
- **Flowing dots** — the dots move gently from the Graha towards the Bhavas it aspects. Turn off **Animate Aspect Lines** in **Options** for lines that neither flow nor glide; they are also still when your device is set to reduce motion
- **Shared Bhavas** — when several Grahas aspect the same Bhava, it is divided into equal bands of their colours, each under its own arrow
- **Live while you drag** — the lines follow the Graha from Bhava to Bhava, and stay up after you drop it
- **Navagrahas and Maandi** — only these have aspect lines, in English, Tamil, or Hindi, in both North and South Indian charts. All other Grahas in the **Graha Library** do not
- **Full Moon** — while the Sun is in the 7th from the Moon, the Moon aspects the 6th, 7th, and 8th
- **Your tradition** — choose the aspects you follow for **Rahu and Ketu** (3rd, 5th, 7th, 9th, 11th, 12th) and for **Maandi** (2nd, 7th, 12th)
- **Several Grahas at once** — pin a Graha to keep its lines up: **Shift-click** it, or choose **Pin Aspect Lines** from its menu or **Canvas Items**, where you can also pin or unpin all of them
- **Saved and exported** — your choices and pins are kept in **Save Session**, and visible lines appear in an exported PNG

### Annotations

- **Move arrows and lines** — drag them by their body with the Select tool, like pen strokes, text, and headings; the end handles still adjust each end
- **Same selection outline for every tool** — a selected arrow or line now has the dashed outline that Grahas, pen strokes, text, and headings have

### Presentation View

- **Exit on touch devices** — tap the screen to show an exit button in the top-right corner
- **Exit on desktop** — press **Escape**

### Welcome

- **A loading bar you can trust** — on a first visit, **Welcome** appears straight away and its bar follows the files as they really load. **Ready!** means everything has arrived, and if something could not be loaded it says so

### Bug fixes

**Charts and Grahas**

- Graha colours you choose are kept after undo, redo, and opening a session
- North Indian charts: a Graha dragged to another Bhava stays there after undo, redo, opening a session, or changing Lagna
- A selected Graha stays selected when its Bhava is redrawn
- Right-clicking where a Graha used to be opens the correct menu
- An emptied South Indian centre label stays empty after undo or opening a session

**Annotations**

- **Bold**, **Italic**, and **Normal** font buttons work again for text and headings
- Pen strokes can be selected, deleted, and double-tapped to edit straight after drawing
- Undo works after adding text or a heading, however long you press
- A heading emptied by mistake can still be seen and edited
- The end handles of arrows and lines no longer stay highlighted after dragging
- Selection outlines and end handles no longer appear in exported PNGs

**Sessions**

- Session files are checked more strictly before opening, with a clear message when a file is damaged
- A specially crafted session file can no longer run code
- File names keep dates such as **12/05/1990** or **12.05.1990** (saved as 12-05-1990 and 12.05.1990), and a name that is only the file ending is refused

**Menus and keyboard**

- Menus no longer open partly off-screen
- Browser shortcuts such as **Ctrl+P** / **Cmd+P** no longer switch tools
- Typing in a field, such as a colour code, no longer triggers shortcuts
- **Tab** stays inside an open window in Safari

**Layout**

- **Welcome** and **About** fit on small screens and scroll when needed, so the close button is always reachable
- Edit UI, Help, and Options use their intended compact sizes on mobile
- **Reset Graha Library Position** also restores the height of the library
- Reset and Clear messages no longer say they cannot be undone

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
