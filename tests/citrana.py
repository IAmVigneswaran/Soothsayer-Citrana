"""Helpers that drive Citrana the way a person would: menus, mouse, touch, and keyboard."""


class Citrana:
    def __init__(self, page):
        self.page = page

    # --- Reading state ---

    def js(self, code, arg=None):
        return self.page.evaluate(code, arg)

    def settle(self):
        """Wait until the canvas has drawn, including its hit areas, and short timers have run."""
        self.js("""async () => {
            await new Promise((done) => setTimeout(done, 40));
            // Aspect lines are planned in the background
            while (CitranaAspects.isPlanning()) await new Promise((done) => setTimeout(done, 10));
            app.layer.draw();
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }""")

    @property
    def tool(self):
        return self.js("app.currentTool")

    @property
    def chart(self):
        return self.js("app.chartTemplates.currentChartType")

    def grahas(self):
        """Every placed Graha as {abbr: {bhava, label, color, rashi, retrograde}}."""
        return self.js("""() => {
            const template = app.contextMenu.getActiveChartTemplate();
            const found = {};
            for (const [bhava, data] of Object.entries(template?.getHouseData() || {})) {
                for (const g of data.planets || []) {
                    found[g.abbr] = { bhava: Number(bhava), label: g.label, color: g.color, rashi: g.rashiNumber, retrograde: g.retrograde };
                }
            }
            return found;
        }""")

    def drawings(self):
        """Names of all annotations, e.g. ['arrow', 'pen']."""
        return self.js("app.getDrawingShapes().map((s) => s.name().replace('drawing-', '')).sort()")

    def box(self, tool):
        """Position of an annotation on the page, in pixels."""
        return self.js("""(tool) => {
            const shape = app.layer.findOne((n) => n.name() === 'drawing-' + tool);
            const b = app.drawingTools.getShapeBoundsInLayer(shape);
            const p = app.layer.getAbsoluteTransform().point({ x: b.x, y: b.y });
            return { x: p.x, y: p.y, width: b.width * app.stage.scaleX(), height: b.height * app.stage.scaleY() };
        }""", tool)

    def middle(self, tool):
        b = self.box(tool)
        return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

    def selected(self):
        return self.js("app.getCanvasSelection()")

    def bhava_point(self, bhava):
        """Centre of a Bhava on the page."""
        p = self.js("""(bhava) => {
            const template = app.contextMenu.getActiveChartTemplate();
            const h = template.getHouseData()[bhava];
            // South stores the corner of each square, North the centre of each polygon
            const isSouth = app.chartTemplates.currentChartType === 'south-indian';
            const centre = isSouth ? { x: h.x + h.width / 2, y: h.y + h.height / 2 } : { x: h.x, y: h.y };
            return template.getChartGroup().getAbsoluteTransform().point(centre);
        }""", bhava)
        return p["x"], p["y"]

    def graha_point(self, abbr):
        """Centre of a Graha's text on the page."""
        p = self.js("""(abbr) => {
            const r = app.layer.findOne((n) => (n.name() || '').startsWith(`planet-${abbr}-`)).getClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }""", abbr)
        return p["x"], p["y"]

    # --- Doing things ---

    def items(self, action, extra=""):
        """Use a button in the Canvas Items panel (works on desktop and touch)."""
        self.page.locator("#items-menu-btn").click()
        self.page.locator(f'#items-modal-body [data-action="{action}"]{extra}').first.click()
        # The panel stays open after these, for more of the same
        if action in ("set-lagna", "set-first-house", "clear-house", "clear-selection", "delete-graha", "reset-graha-library-position"):
            self.page.locator("#items-modal-close").click()
        self.settle()

    def create_chart(self, kind):
        self.items(f"create-{kind}-indian")

    def confirm(self):
        self.page.locator("#confirmation-yes").click()
        self.settle()

    def place(self, abbr, bhava):
        """Place a Graha directly. test_charts covers dragging one from the library."""
        self.js("([abbr, bhava]) => app.planetSystem.placePlanetInHouse(abbr, bhava)", [abbr, bhava])
        self.settle()

    def use(self, tool):
        self.page.locator(f"#{tool}-tool").click()
        # The canvas refreshes what can be clicked on its next frame
        self.settle()

    def reload(self):
        self.page.reload()
        self.page.wait_for_function("window.app?.chartTemplates")

    def undo(self):
        self.page.locator("#undo-btn").click()
        self.settle()

    def redo(self):
        self.page.locator("#redo-btn").click()
        self.settle()

    def drag(self, *points):
        mouse = self.page.mouse
        mouse.move(*points[0])
        mouse.down()
        for point in points[1:]:
            mouse.move(*point, steps=5)
        mouse.up()
        self.settle()

    def click(self, x, y, **options):
        self.page.mouse.click(x, y, **options)
        self.settle()

    def touch(self, kind, x, y, selector=None):
        """Send a touch to the canvas, or to another part of the page."""
        self.js("""([kind, x, y, selector]) => {
            const target = selector ? document.querySelector(selector) : app.stage.content;
            const point = { identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y };
            const event = new Event(kind, { bubbles: true, cancelable: true });
            const active = kind === 'touchend' ? [] : [point];
            Object.defineProperties(event, {
                touches: { value: active }, targetTouches: { value: active }, changedTouches: { value: [point] },
            });
            target.dispatchEvent(event);
        }""", [kind, x, y, selector])

    def touch_drag(self, start, end, selector=None, steps=6):
        self.touch("touchstart", *start, selector)
        for i in range(1, steps + 1):
            self.touch("touchmove", *(a + (b - a) * i / steps for a, b in zip(start, end)), selector)
        self.touch("touchend", *end, selector)
        self.settle()

    def tap(self, x, y, times=1):
        # Sent in one go, so a slow computer cannot turn a double-tap into two single taps
        self.js("""async ([x, y, times]) => {
            const target = app.stage.content;
            const point = { identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y };
            for (let i = 0; i < times; i += 1) {
                for (const kind of ['touchstart', 'touchend']) {
                    const active = kind === 'touchend' ? [] : [point];
                    const event = new Event(kind, { bubbles: true, cancelable: true });
                    Object.defineProperties(event, {
                        touches: { value: active }, targetTouches: { value: active }, changedTouches: { value: [point] },
                    });
                    target.dispatchEvent(event);
                }
                await new Promise((done) => setTimeout(done, 80));
            }
        }""", [x, y, times])
        self.settle()

    def swipe(self, start, end):
        """Drag with whichever input this device has."""
        if self.js("'ontouchstart' in window"):
            self.touch_drag(start, end)
        else:
            self.drag(start, end)

    def canvas_spot(self, down=0):
        """Start and end of a stroke in an area that no panel covers, on any screen size."""
        left, right = (60, 260) if self.js("window.innerWidth") < 600 else (500, 700)
        return (left, 240 + down), (right, 300 + down)

    def draw(self, tool, start, end):
        self.use(tool)
        self.swipe(start, end)

    def download(self, button):
        """Click a save button, accept the file name, and return the finished download."""
        self.page.locator(button).click()
        self.settle()
        with self.page.expect_download() as download:
            self.page.locator("#confirmation-yes").click()
        self.page.wait_for_function("!app.isExporting && !app.isSessionBusy")
        return download.value

    def open_session(self, path):
        self.page.locator("#open-session-input").set_input_files(path)
