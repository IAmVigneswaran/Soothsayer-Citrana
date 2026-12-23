"""Every Lagna position, in both charts. A wrong Rashi or Bhava number is the worst mistake
this app could make, so the expected values here are written out independently of the app."""
import pytest

NUMBERS = list(range(1, 13))


def counted_from(first):
    """1 to 12 starting at any number, e.g. 11, 12, 1, 2 …"""
    return NUMBERS[first - 1:] + NUMBERS[:first - 1]


def label(app, prefix, number):
    return app.js("(name) => app.layer.findOne((n) => n.name() === name).text()", f"{prefix}{number}")


def test_north_every_lagna(app):
    app.create_chart("north")
    app.place("Su", 1)  # placed while Lagna is Rashi 1, so the Sun is in Rashi 1
    assert app.grahas()["Su"]["rashi"] == 1
    for lagna in NUMBERS:
        app.items("set-lagna", f'[data-house="{lagna}"]')
        shown = [int(label(app, "RashiNumberTextNorth", bhava)) for bhava in NUMBERS]
        assert shown == counted_from(lagna), f"Lagna in Rashi {lagna}"
        # The Sun stays in Rashi 1, wherever that now is
        assert app.grahas()["Su"] == {**app.grahas()["Su"], "rashi": 1, "bhava": shown.index(1) + 1}


def test_south_every_lagna(app):
    app.create_chart("south")
    app.place("Su", 1)
    for lagna in NUMBERS:
        app.items("set-lagna", f'[data-house="{lagna}"]')
        bhavas = {cell: int(label(app, "bhavaNumberSouthText-", cell)) for cell in NUMBERS}
        assert [bhavas[cell] for cell in counted_from(lagna)] == NUMBERS, f"Lagna in cell {lagna}"
        # Menus and Canvas Items use the same numbers as the chart
        assert app.js("(cells) => cells.map((c) => app.itemsMenu.getBhavaLabel('south-indian', c))", NUMBERS) == list(bhavas.values())
        # Rashis never move in a South Indian chart, and neither do Grahas
        assert [int(label(app, "rashiNumberSouthText-", cell)) for cell in NUMBERS] == NUMBERS
        assert app.grahas()["Su"]["bhava"] == 1
        # Exactly one cell carries the Lagna line
        lines = app.js("[...new Set(app.layer.find((n) => (n.name() || '').startsWith('lagna-line-')).map((n) => n.name()))]")
        assert lines == [f"lagna-line-{lagna}"]


def test_north_set_as_first_bhava(app):
    app.create_chart("north")
    app.items("set-lagna", '[data-house="3"]')
    app.items("set-first-house", '[data-house="5"]')  # the fifth Bhava holds Rashi 7
    assert label(app, "RashiNumberTextNorth", 1) == "7"


def test_south_cells_run_clockwise_from_pisces(app):
    """Pisces is top left, and the Rashis run clockwise around the edge."""
    app.create_chart("south")
    points = {cell: app.bhava_point(cell) for cell in NUMBERS}
    columns = sorted({round(x) for x, _ in points.values()})
    rows = sorted({round(y) for _, y in points.values()})
    grid = {cell: (columns.index(round(x)), rows.index(round(y))) for cell, (x, y) in points.items()}
    assert [grid[cell] for cell in [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]] == [
        (0, 0), (1, 0), (2, 0), (3, 0), (3, 1), (3, 2), (3, 3), (2, 3), (1, 3), (0, 3), (0, 2), (0, 1),
    ]


def test_north_bhavas_run_anticlockwise_from_the_top(app):
    app.create_chart("north")
    points = {bhava: app.bhava_point(bhava) for bhava in NUMBERS}
    centre = [(points[1][i] + points[7][i]) / 2 for i in (0, 1)]
    side = {bhava: (x - centre[0], y - centre[1]) for bhava, (x, y) in points.items()}
    assert abs(side[1][0]) < 5 and side[1][1] < 0   # top
    assert abs(side[4][1]) < 5 and side[4][0] < 0   # left
    assert abs(side[7][0]) < 5 and side[7][1] > 0   # bottom
    assert abs(side[10][1]) < 5 and side[10][0] > 0  # right
    assert all(side[b][0] < 0 for b in (2, 3, 5, 6)) and all(side[b][0] > 0 for b in (8, 9, 11, 12))


@pytest.mark.parametrize("kind", ["south", "north"])
def test_lagna_undo_and_redo(app, kind):
    app.create_chart(kind)
    lagna = "app.chartTemplates.getChartData().lagnaHouse"
    app.items("set-lagna", '[data-house="8"]')
    assert app.js(lagna) == 8
    app.undo()
    assert app.js(lagna) == 1
    app.redo()
    assert app.js(lagna) == 8
