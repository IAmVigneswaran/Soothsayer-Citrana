import pytest


@pytest.fixture
def options(app):
    """Open Options, change something, and close it again."""
    def change(action):
        app.page.locator("#options-btn").click()
        action(app.page)
        app.page.locator("#options-modal-close").click()
        app.settle()
    return change


def toggle(name):
    return lambda page: page.locator(f"#{name}-toggle").click()


VISIBLE = {
    "north": "app.layer.findOne((n) => n.name() === 'RashiNumberTextNorth1').isVisible()",
    "south": """['bhavaNumberSouthText-1', 'rashiNumberSouthText-1', 'lagna-line-1']
        .some((name) => app.layer.findOne((n) => n.name() === name)?.isVisible())""",
}


@pytest.mark.parametrize("kind", ["north", "south"])
def test_hide_indicators_and_remember_it(app, options, kind):
    app.create_chart(kind)
    assert app.js(VISIBLE[kind])
    options(toggle(f"{kind}-hide-indicators"))
    assert not app.js(VISIBLE[kind])

    # Still hidden after changing Lagna and after coming back later
    app.items("set-lagna", '[data-house="1"]')
    assert not app.js(VISIBLE[kind])
    app.reload()
    app.create_chart(kind)
    assert not app.js(VISIBLE[kind])

    options(toggle(f"{kind}-hide-indicators"))
    assert app.js(VISIBLE[kind])


@pytest.mark.parametrize("step,shown", [("fine", "101%"), ("small", "110%"), ("medium", "120%"), ("large", "125%")])
def test_zoom_step(app, options, step, shown):
    options(lambda page: page.locator("#zoom-step-select").select_option(step))
    app.reload()
    app.page.locator("#zoom-lock").click()
    app.page.locator("#zoom-in").click()
    assert app.page.locator("#zoom-level").inner_text() == shown


def test_save_chart_only_locks_transparency(app, options):
    options(toggle("save-chart-only"))
    button = app.page.locator("#toggle-transparency-btn")
    assert button.is_disabled()
    app.reload()
    assert button.is_disabled()
    options(toggle("save-chart-only"))
    assert button.is_enabled()


def test_session_brings_its_options(app, options, tmp_path):
    app.create_chart("south")
    options(toggle("south-hide-indicators"))
    options(lambda page: page.locator("#zoom-step-select").select_option("large"))
    path = tmp_path / "options.citrana.json"
    app.download("#save-session-btn").save_as(path)

    app.js("() => { localStorage.removeItem('citrana_south_hide_indicators'); localStorage.removeItem('citrana_zoom_step'); }")
    app.reload()
    assert app.js("app.options.southHideIndicators") is False
    app.open_session(path)
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    assert app.js("app.options.southHideIndicators") is True
    assert app.js("app.options.zoomStep") == "large"
    assert not app.js(VISIBLE["south"])


def test_context_menu_switch_is_remembered(app):
    enabled = "app.contextMenu.isCanvasContextMenuEnabled()"
    before = app.js(enabled)
    app.items("toggle-context-menu")
    assert app.js(enabled) is not before
    app.reload()
    assert app.js(enabled) is not before
