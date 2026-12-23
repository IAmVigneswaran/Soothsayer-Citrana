from xml.etree import ElementTree

import pytest


@pytest.fixture
def in_presentation_view(app):
    app.create_chart("south")
    app.items("toggle-presentation-view")
    assert not app.page.locator(".floating-top-toolbar").is_visible()
    return app


@pytest.mark.touch
def test_leave_presentation_view_by_touch(in_presentation_view):
    app = in_presentation_view
    button = app.page.locator("#presentation-exit-btn")
    app.page.wait_for_function("!document.querySelector('#presentation-exit-btn').classList.contains('is-visible')")
    app.page.touchscreen.tap(100, 500)
    app.page.wait_for_function("getComputedStyle(document.querySelector('#presentation-exit-btn')).opacity === '1'")
    button.tap()
    assert app.page.locator(".floating-top-toolbar").is_visible()
    assert not button.is_visible()
    assert app.chart == "south-indian"


@pytest.mark.desktop
def test_leave_presentation_view_with_escape(in_presentation_view):
    app = in_presentation_view
    toolbar = app.page.locator(".floating-top-toolbar")
    assert not app.page.locator("#presentation-exit-btn").is_visible()

    # Escape closes an open menu first
    app.click(40, 40, button="right")
    app.page.keyboard.press("Escape")
    assert not app.page.locator("#context-menu").is_visible()
    assert not toolbar.is_visible()

    app.page.keyboard.press("Escape")
    assert toolbar.is_visible()


@pytest.mark.desktop
@pytest.mark.parametrize("corner", [(1275, 795), (1275, 400), (640, 795)])
def test_context_menu_stays_on_screen(app, corner):
    app.js("([x, y]) => app.contextMenu.showChartMenu(x, y)", corner)
    menu = app.page.locator("#context-menu").bounding_box()
    assert menu["x"] >= 0 and menu["y"] >= 0
    assert menu["x"] + menu["width"] <= 1280 and menu["y"] + menu["height"] <= 800


@pytest.mark.desktop
def test_tool_shortcuts(app):
    for key, tool in {"a": "arrow", "l": "line", "p": "pen", "h": "hand", "v": "select"}.items():
        app.page.keyboard.press(key)
        assert app.tool == tool


@pytest.mark.desktop
@pytest.mark.parametrize("modifier", ["ctrlKey", "metaKey"])
def test_browser_shortcuts_are_left_alone(app, modifier):
    blocked = app.js("""(modifier) => ['a', 'p', 'l', 'v', '0'].filter((key) => {
        const event = new KeyboardEvent('keydown', { key, [modifier]: true, bubbles: true, cancelable: true });
        document.dispatchEvent(event);
        return event.defaultPrevented;
    })""", modifier)
    assert blocked == []
    assert app.tool == "select"


@pytest.mark.desktop
def test_undo_and_redo_shortcuts(app):
    app.create_chart("south")
    app.page.keyboard.press("Control+z")
    assert app.chart is None
    app.page.keyboard.press("Control+Shift+Z")
    assert app.chart == "south-indian"


@pytest.mark.desktop
def test_typing_in_a_field_does_not_switch_tools(app):
    app.js("document.body.insertAdjacentHTML('beforeend', '<input id=\"probe\" style=\"position:fixed;z-index:99999\">')")
    app.page.locator("#probe").press_sequentially("ap1")
    assert app.page.locator("#probe").input_value() == "ap1"
    assert app.tool == "select"


def test_reset_library_position(app):
    app.js("""() => {
        const library = document.getElementById('graha-library');
        Object.assign(library.style, { left: '300px', top: '300px', minHeight: '400px', maxHeight: '400px' });
    }""")
    app.items("reset-graha-library-position")
    assert app.js("document.getElementById('graha-library').style.length") == 0


@pytest.mark.desktop
def test_zoom_lock(app):
    zoom = app.page.locator("#zoom-level")
    before = zoom.inner_text()
    app.page.keyboard.press("+")
    assert zoom.inner_text() == before
    app.page.locator("#zoom-lock").click()
    app.page.locator("#zoom-in").click()
    assert zoom.inner_text() != before


@pytest.mark.touch
def test_mobile_sizes(app):
    sizes = app.js("""() => {
        app.openModal(document.getElementById('help-modal'));
        const button = document.createElement('button');
        button.className = 'edit-btn';
        document.getElementById('edit-ui-content').append(button);
        document.getElementById('edit-ui-container').style.display = 'flex';
        return [getComputedStyle(button).width, getComputedStyle(document.querySelector('.help-modal-content')).paddingTop];
    }""")
    assert sizes == ["28px", "20px"]


@pytest.mark.parametrize("height", [450, 1500])
@pytest.mark.parametrize("name, part", [
    ("help", ".help-shortcut"), ("options", ".options-toggle-row"), ("items", ".help-modal-description"),
    ("about", ".about-modal-header"), ("welcome", ".welcome-modal-header"),
    ("confirmation", ".confirmation-modal-title, .confirmation-modal-close"),
    ("export-progress", ".export-progress-container"),
])
def test_windows_have_the_same_sides(app, name, part, height):
    """The same space left and right in every window, in the middle of the screen, with or without a scrollbar."""
    width = app.page.viewport_size["width"]
    app.page.set_viewport_size({"width": width, "height": height})
    left, right, off_centre = app.js("""([name, part]) => {
        const modal = document.getElementById(`${name}-modal`);
        if (name === 'export-progress') app.showProgressModal('Exporting', 'Please wait');
        else app.openModal(modal);
        const box = modal.querySelector('[class$="modal-content"]').getBoundingClientRect();
        const parts = [...modal.querySelectorAll(part)].map((element) => element.getBoundingClientRect());
        return [
            Math.min(...parts.map((rect) => rect.left)) - box.left - 1,
            box.right - Math.max(...parts.map((rect) => rect.right)) - 1,
            (box.left + box.right - innerWidth) / 2,
        ];
    }""", [name, part])
    assert left == pytest.approx(right, abs=0.6)
    assert off_centre == pytest.approx(0, abs=0.6)
    small = name in ("confirmation", "export-progress")
    expected = 20 if width <= 768 else 24 if small else 32
    # On a phone, a scrollbar that takes up space (iPhones have none) may add its 8px to both sides
    assert left == pytest.approx(expected, abs=0.6) or (width <= 768 and not small and left == pytest.approx(28, abs=0.6))


def test_iphone_home_screen_uses_the_whole_screen(app):
    """With black-translucent, iOS leaves a strip at the bottom where nothing can be drawn."""
    style = app.page.locator("meta[name=apple-mobile-web-app-status-bar-style]").get_attribute("content")
    assert style == "default"


def test_help_opens_and_closes(app):
    app.page.locator("#help-btn").click()
    assert app.page.locator("#help-modal").is_visible()
    app.page.locator("#help-modal-close").click()
    assert not app.page.locator("#help-modal").is_visible()


@pytest.mark.parametrize("height", [560, 700])
@pytest.mark.parametrize("name", ["welcome", "about", "help", "options"])
def test_windows_fit_on_small_screens(app, name, height):
    app.page.set_viewport_size({"width": app.page.viewport_size["width"], "height": height})
    app.js("(name) => app.openModal(document.getElementById(`${name}-modal`))", name)
    window = app.page.locator(f"#{name}-modal .{name}-modal-content")
    window.wait_for()
    box = window.bounding_box()
    assert box["y"] >= 0 and box["y"] + box["height"] <= height

    # Everything can be reached: no text is cut off without a way to scroll to it
    assert app.js("""(name) => {
        const el = document.querySelector(`#${name}-modal .${name}-modal-content`);
        el.scrollTop = el.scrollHeight;
        return Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight - 1;
    }""", name)
    app.page.locator(f"#{name}-modal-close").click()
    window.wait_for(state="hidden")


def test_first_visit_shows_welcome(browser, browser_context_args, site_url):
    context = browser.new_context(**browser_context_args)
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(site_url) else route.abort())
    page.goto(site_url)
    page.locator("#welcome-modal.active").wait_for()
    page.locator("#welcome-modal-close").click()
    page.reload()
    page.wait_for_function("window.app?.chartTemplates")
    assert page.locator("#welcome-modal.active").count() == 0
    context.close()


def test_every_file_loads(page, site_url):
    missing = []
    page.on("response", lambda r: missing.append(r.url) if r.url.startswith(site_url) and r.status >= 400 else None)
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(site_url) else route.abort())
    page.goto(site_url, wait_until="load")
    assert [url for url in missing if not url.endswith("/favicon.ico")] == []


def test_sitemap_and_tile_icons_are_valid(page, site_url):
    ElementTree.fromstring(page.request.get(f"{site_url}sitemap.xml").body())
    tiles = ElementTree.fromstring(page.request.get(f"{site_url}assets/favicon/browserconfig.xml").body())
    icons = [node.get("src") for node in tiles.iter() if node.get("src")]
    assert icons
    for icon in icons:
        assert page.request.get(site_url.rstrip("/") + icon).ok, icon


@pytest.mark.desktop
def test_keyboard_stays_inside_an_open_window(app):
    # Opened by keyboard, because Safari does not focus a button that is clicked
    app.page.locator("#help-btn").focus()
    app.page.keyboard.press("Enter")
    app.page.wait_for_function("document.activeElement.id === 'help-modal-close'")
    for _ in range(6):
        app.page.keyboard.press("Tab")
        assert app.js("!!document.activeElement.closest('#help-modal')")

    # Tool keys do nothing, Escape closes, and focus returns to where it was
    app.page.keyboard.press("a")
    assert app.tool == "select"
    app.page.keyboard.press("Escape")
    assert not app.page.locator("#help-modal").is_visible()
    assert app.js("document.activeElement.id") == "help-btn"


@pytest.mark.desktop
def test_help_and_canvas_items_keys(app):
    app.page.keyboard.press("?")
    assert app.page.locator("#help-modal").is_visible()
    app.page.keyboard.press("Escape")
    for visible in (True, False):
        app.page.keyboard.press("i")
        assert app.page.locator("#items-modal").is_visible() is visible


def test_hints_disappear_after_the_first_chart(app):
    hints = app.page.locator(".citrana-canvas-hints")
    app.page.wait_for_function("!document.querySelector('.citrana-canvas-hints').classList.contains('is-hidden')")
    app.create_chart("south")
    assert "is-hidden" in hints.get_attribute("class")


def test_canvas_items_lists_everything(app):
    app.create_chart("south")
    app.place("Su", 1)
    app.draw("line", *app.canvas_spot())
    app.page.locator("#items-menu-btn").click()
    panel = app.page.locator("#items-modal-body")
    assert panel.locator('[data-action="edit-graha"]').count() == 1
    assert panel.locator('[data-action="edit-annotation"]').count() == 1
    assert panel.locator('[data-action="select-bhava"]').count() == 12
    panel.locator('[data-action="delete-annotation"]').click()
    assert app.drawings() == []


def test_undo_goes_back_fifty_steps(app):
    app.create_chart("south")
    for _ in range(60):
        app.js("app.planetSystem.placePlanetInHouse('Su', 1)")
    steps = app.js("() => { let n = 0; while (app.history.canUndo()) { app.undo(); n += 1; } return n; }")
    assert steps in (49, 50)


def test_canvas_follows_the_window_size(app):
    app.create_chart("south")
    app.page.set_viewport_size({"width": 700, "height": 600})
    app.page.wait_for_function("app.stage.width() === 700 && app.stage.height() === 600")


def test_about_shows_the_version_in_the_changelog(app, page, site_url):
    from conftest import ROOT
    changelog = ROOT / "CHANGELOG.md"
    if not changelog.exists():
        pytest.skip("not part of the minified build")
    released = next(line[3:].strip() for line in changelog.read_text().splitlines() if line.startswith("## ") and line[3].isdigit())
    assert released in app.page.locator(".about-version").text_content()


def test_no_part_of_the_app_replaces_another(app):
    """The app and the drawing tools are put together from several files. If two of them used the
    same name, the later one would silently replace the earlier one."""
    twice = app.js("""() => {
        const parts = {
            app: [CitranaAppDialogs, CitranaAppExport, CitranaAppOptions, CitranaAppShortcuts, CitranaAppPointer,
                CitranaAppHistory, CitranaAppScreen],
            tools: [CitranaArrow, CitranaLine, CitranaPen, CitranaLaser, CitranaText, CitranaHeading,
                CitranaControlPoints, CitranaGrahaEditor].map((tool) => tool.toolMethods),
        };
        const twice = [];
        for (const [name, prototype] of [['app', CitranaApp.prototype], ['tools', DrawingTools.prototype]]) {
            const names = parts[name].flatMap(Object.keys);
            twice.push(...names.filter((key, i) => names.indexOf(key) !== i));
            // Methods of the class itself cannot be listed, unless a part has replaced them
            const own = new Set((prototype.constructor.toString().match(/^    (?:async )?\\w+(?=\\(.*\\) \\{$)/gm) || [])
                .map((key) => key.trim().replace('async ', '')));
            twice.push(...names.filter((key) => own.has(key)));
        }
        return twice;
    }""")
    assert twice == []


@pytest.mark.parametrize("name", ["welcome", "about", "help", "options", "items", "confirmation"])
def test_focus_moves_in_however_slowly_a_window_appears(app, name):
    """Browsers ignore a request to focus something that is still hidden, as at the start of a fade."""
    app.js("""(name) => {
        const modal = document.getElementById(`${name}-modal`);
        modal.style.transition = 'visibility 0s linear 0.3s';
        modal.getBoundingClientRect();
        app.openModal(modal);
    }""", name)
    inside = "(name) => document.getElementById(`${name}-modal`).contains(document.activeElement)"
    app.page.wait_for_function(inside, arg=name, timeout=5000)
    app.page.wait_for_timeout(500)
    assert app.js(inside, name)  # and stays: Firefox may drop it again
    app.page.keyboard.press("Tab")
    assert app.js(inside, name)


def test_focus_is_not_pulled_into_a_closed_window(app):
    app.js("""() => {
        const modal = document.getElementById('help-modal');
        modal.style.transition = 'visibility 0s linear 0.3s';
        modal.getBoundingClientRect();
        app.openModal(modal);
        app.closeModal(modal);
    }""")
    app.page.wait_for_timeout(600)
    assert not app.js("document.getElementById('help-modal').contains(document.activeElement)")


def test_focus_moves_into_the_progress_window(app):
    app.js("app.showProgressModal('Exporting', 'Please wait')")
    app.page.wait_for_function("document.getElementById('export-progress-modal').contains(document.activeElement)", timeout=5000)


@pytest.mark.parametrize("kind", ["south", "north"])
def test_d_shows_and_hides_aspect_lines(app, kind):
    lines = "app.layer.find((n) => (n.name() || '').startsWith('aspect-line-')).length"
    app.create_chart(kind)
    app.place("Sa", 7)
    app.place("Ma", 2)
    app.click(*app.graha_point("Sa"))
    assert app.js(lines) == 0
    for key in ("d", "D"):
        app.page.keyboard.press(key)
        app.settle()
        assert app.js(lines) == 3
        assert app.js("app.options.showAspectLines") is True
        app.page.keyboard.press(key)
        app.settle()
        assert app.js(lines) == 0

    # Pins are kept while the lines are hidden, and the choice is the one in Options
    app.js("CitranaAspects.pinAll()")
    app.page.keyboard.press("d")
    app.settle()
    assert app.js(lines) == 0
    app.page.keyboard.press("d")
    app.settle()
    assert app.js(lines) == 6
    app.page.locator("#options-btn").click()
    assert app.page.locator("#show-aspect-lines-toggle").is_checked()
    # Not while a window is open
    app.page.keyboard.press("d")
    assert app.js("app.options.showAspectLines") is True
    app.page.locator("#options-modal-close").click()
    app.reload()
    assert app.js("app.options.showAspectLines") is True


def test_d_is_left_alone_elsewhere(app):
    """Typing, browser shortcuts, and holding the key down."""
    state = "app.options.showAspectLines"
    for combination in ("Control+d", "Meta+d", "Alt+d"):
        app.page.keyboard.press(combination)
        assert app.js(state) is False
    app.create_chart("south")
    app.place("Su", 7)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.keyboard.type("d")
    app.page.keyboard.press("Escape")
    assert app.js(state) is False
    for _ in range(5):
        app.page.keyboard.down("d")  # repeats after the first
    app.page.keyboard.up("d")
    assert app.js(state) is True
