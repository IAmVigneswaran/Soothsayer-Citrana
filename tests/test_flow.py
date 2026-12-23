"""The dots of the Aspect Lines flow towards the aspected Bhavas, and only when they should."""
import base64

import pytest

LINE = "app.layer.findOne((n) => (n.name() || '').startsWith('aspect-line-'))"

# Frames drawn, and distinct dot positions seen, over a short while
WATCH = f"""async (ms) => {{
    const real = app.layer.drawScene;
    let frames = 0;
    app.layer.drawScene = function (...args) {{ frames += 1; return real.apply(this, args); }};
    const offsets = new Set();
    const end = performance.now() + ms;
    while (performance.now() < end) {{
        await new Promise((done) => requestAnimationFrame(done));
        offsets.add({LINE}?.dashOffset());
    }}
    delete app.layer.drawScene;
    return {{ frames, positions: offsets.size }};
}}"""


@pytest.fixture
def lines(app):
    app.create_chart("south")
    app.place("Sa", 1)
    app.js("app.setShowAspectLines(true); CitranaAspects.pinAll();")
    app.settle()
    return app


def watch(app, ms=500):
    return app.js(WATCH, ms)


def assert_moving(app):
    """However slowly this computer draws."""
    app.page.wait_for_function(f"""() => {{
        const offset = {LINE}?.dashOffset();
        window.seenOffsets = (window.seenOffsets ?? new Set()).add(offset);
        return window.seenOffsets.size > 4;
    }}""")
    app.js("delete window.seenOffsets")


# A clock that moves on by the same time for every frame, so that slow computers see the same
STEADY_CLOCK = """
    const realNow = performance.now.bind(performance);
    let clock = realNow();
    performance.now = () => clock;
    const nextFrame = async (ms) => { clock += ms; await new Promise((done) => requestAnimationFrame(done)); };
"""


def assert_still(app):
    app.settle()
    assert watch(app) == {"frames": 0, "positions": 1}


def test_dots_flow_by_default(lines):
    assert_moving(lines)
    assert watch(lines, 1000)["frames"] <= 40  # about 30 a second, never one for every screen refresh


def test_dots_move_towards_the_bhava(lines):
    """A falling offset moves a dash along the line, from its first point to its last."""
    steps = lines.js(f"""async () => {{
        {STEADY_CLOCK}
        const offsets = [];
        for (let i = 0; i < 40; i += 1) {{
            await nextFrame(50);
            offsets.push({LINE}.dashOffset());
        }}
        performance.now = realNow;
        return offsets.slice(1).map((offset, i) => offset - offsets[i]);
    }}""")
    # 14 pixels a second. It jumps back by one whole dot now and then, which cannot be seen.
    dot = 6.1
    assert len(steps) == 39
    assert all(step == pytest.approx(-0.7, abs=0.01) or step == pytest.approx(dot - 0.7, abs=0.01) for step in steps)


def test_only_the_dots_move(lines):
    where = """() => JSON.stringify(app.layer.find((n) => /^aspect-/.test(n.name() || ''))
        .map((n) => { const { dashOffset, ...rest } = n.getAttrs(); return rest; }))"""
    before = lines.js(where)
    lines.page.wait_for_timeout(300)
    assert lines.js(where) == before


@pytest.mark.parametrize("how", ["unpin", "option", "clear", "animate"])
def test_no_work_when_there_is_nothing_to_move(lines, how):
    lines.js({
        "unpin": "CitranaAspects.setPins([])",
        "option": "app.setShowAspectLines(false)",
        "clear": "app.clearChart()",
        "animate": "app.setAnimateAspectLines(false)",
    }[how])
    assert_still(lines)


def test_only_one_animation_runs(lines):
    lines.js("() => { for (let i = 0; i < 30; i += 1) CitranaAspects.sync(); }")
    lines.settle()
    assert watch(lines, 1000)["frames"] <= 40


def test_starts_again(lines):
    lines.js("app.setAnimateAspectLines(false)")
    assert_still(lines)
    assert lines.js(f"{LINE}.dashOffset()") == 0
    lines.js("app.setAnimateAspectLines(true)")
    assert_moving(lines)
    lines.js("app.clearChart()")
    lines.create_chart("north")
    lines.place("Ju", 4)
    lines.js("CitranaAspects.pinAll()")
    assert_moving(lines)


def test_only_the_option_stops_it(lines):
    """Not the device's own setting, such as Animation effects in Windows."""
    lines.page.emulate_media(reduced_motion="reduce")
    assert lines.js("matchMedia('(prefers-reduced-motion: reduce)').matches")
    assert_moving(lines)
    lines.reload()
    lines.create_chart("north")
    lines.place("Ju", 4)
    lines.js("CitranaAspects.pinAll()")
    assert_moving(lines)
    lines.js("app.setAnimateAspectLines(false)")
    assert_still(lines)


def test_option(app):
    toggle = app.page.locator("#animate-aspect-lines-toggle")
    app.page.locator("#options-btn").click()
    assert toggle.is_checked() and toggle.is_disabled()  # nothing to animate yet
    app.page.locator("#show-aspect-lines-toggle").click()
    toggle.click()
    app.page.locator("#options-modal-close").click()
    assert app.js("app.options.animateAspectLines") is False
    app.reload()
    assert app.js("app.options.animateAspectLines") is False
    app.page.locator("#options-btn").click()
    assert not toggle.is_checked()
    toggle.click()
    assert app.js("app.options.animateAspectLines") is True


def test_kept_in_sessions(lines):
    session = lines.js("() => { app.setAnimateAspectLines(false); return CitranaSession.capture(app); }")
    assert session["options"]["animateAspectLines"] is False
    lines.js("app.setAnimateAspectLines(true)")
    lines.js("(options) => CitranaSession.applyOptions(app, options)", session["options"])
    assert lines.js("app.options.animateAspectLines") is False
    # An older session says nothing about it, so the choice stays
    lines.js("(options) => CitranaSession.applyOptions(app, options)", {**session["options"], "animateAspectLines": None})
    assert lines.js("app.options.animateAspectLines") is False


def test_every_export_is_the_same_picture(lines):
    pictures = []
    for _ in range(3):
        with open(lines.download("#export-btn").path(), "rb") as file:
            pictures.append(base64.b64encode(file.read()))
        lines.page.wait_for_function("!app.isExporting")
        lines.page.wait_for_timeout(130)
    lines.js("app.setAnimateAspectLines(false)")
    with open(lines.download("#export-btn").path(), "rb") as file:
        pictures.append(base64.b64encode(file.read()))
    assert len(set(pictures)) == 1


def test_not_an_undo_step(lines):
    steps = "app.history.entries?.length ?? app.history.index"
    before = lines.js(steps)
    lines.page.wait_for_timeout(300)
    assert lines.js(steps) == before


TIPS = """() => Object.fromEntries(app.layer.find((n) => (n.name() || '').startsWith('aspect-head-'))
    .map((n) => [`${n.getParent().name()} ${n.name()}`, [n.x(), n.y()]]))"""


@pytest.mark.parametrize("kind", ["south", "north"])
def test_lines_glide_to_their_new_place(app, kind):
    """They leave from where they were, pass through places in between, and end exactly right."""
    app.create_chart(kind)
    app.place("Su", 2)
    app.js("app.setShowAspectLines(true); CitranaAspects.pinAll();")
    app.settle()
    path = app.js("""async () => {""" + STEADY_CLOCK + """
        const tip = () => { const n = app.layer.findOne((x) => (x.name() || '').startsWith('aspect-head-')); return [n.x(), n.y()]; };
        const seen = [tip()];
        const template = app.contextMenu.getActiveChartTemplate();
        const graha = template.getHouseData()[2].planets[0];
        CitranaAspects.previewDrag(graha, 3);
        seen.push(tip());
        for (let i = 0; i < 12; i += 1) {
            await nextFrame(40);
            seen.push(tip());
        }
        performance.now = realNow;
        app.setAnimateAspectLines(false);
        return { seen, place: tip() };
    }""")
    seen, place = path["seen"], path["place"]
    assert seen[1] == pytest.approx(seen[0], abs=0.01)  # no jump at the start
    assert seen[-1] == pytest.approx(place, abs=0.01)
    assert len({tuple(point) for point in seen}) > 6
    left = [((x - place[0]) ** 2 + (y - place[1]) ** 2) ** 0.5 for x, y in seen]
    assert left[0] > 50 and all(b <= a + 0.01 for a, b in zip(left, left[1:]))  # always closer


def test_no_glide_when_still(lines):
    lines.js("app.setAnimateAspectLines(false)")
    lines.settle()
    before, at_once = lines.js(f"""() => {{
        const tips = {TIPS};
        const before = tips();
        const graha = app.contextMenu.getActiveChartTemplate().getHouseData()[1].planets[0];
        CitranaAspects.previewDrag(graha, 6);
        return [before, tips()];
    }}""")
    assert before != at_once
    lines.page.wait_for_timeout(200)
    assert lines.js(TIPS) == at_once


def test_glide_can_change_its_mind(lines):
    """Moving on before the lines have arrived: they turn from where they are, without a jump."""
    jumps, end, place = lines.js(f"""async () => {{
        const tips = {TIPS};
        const list = () => app.layer.find((n) => (n.name() || '').startsWith('aspect-head-')).map((n) => [n.x(), n.y()]);
        const graha = app.contextMenu.getActiveChartTemplate().getHouseData()[1].planets[0];
        let jump = 0;
        for (const bhava of [2, 3, 4, 5, 9, 1, 12]) {{
            const before = list();
            CitranaAspects.previewDrag(graha, bhava);
            list().forEach(([x, y], i) => {{ jump = Math.max(jump, Math.hypot(x - before[i][0], y - before[i][1])); }});
            await new Promise((done) => setTimeout(done, 70));
        }}
        await new Promise((done) => setTimeout(done, 700));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const end = tips();
        app.setAnimateAspectLines(false);
        return [jump, end, tips()];
    }}""")
    assert jumps < 0.01
    assert end == place


def test_export_does_not_wait_for_the_glide(lines):
    """A picture taken while the lines are moving shows them in their place."""
    moving, still = lines.js("""() => {
        const picture = () => { CitranaAspects.restForExport(); return app.stage.toDataURL(); };
        const graha = app.contextMenu.getActiveChartTemplate().getHouseData()[1].planets[0];
        CitranaAspects.previewDrag(graha, 6);
        const moving = picture();
        app.setAnimateAspectLines(false);
        return [moving, picture()];
    }""")
    assert moving == still


def test_no_glide_from_an_older_chart(lines):
    """New lines appear in their place, not from wherever the last ones were."""
    lines.js("app.clearChart()")
    lines.create_chart("north")
    lines.place("Sa", 1)
    lines.js("CitranaAspects.pinAll()")
    first = lines.js(TIPS)
    lines.page.wait_for_timeout(500)
    assert lines.js(TIPS) == first
