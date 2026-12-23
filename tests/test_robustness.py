"""Long runs of random actions across the whole app, looking for anything left behind or lost."""
import json

import pytest

RUN = """async ([seed, steps]) => {
    let state = seed;
    const random = (n) => { state = (state * 48271) % 2147483647; return state % n; };
    const pick = (list) => list[random(list.length)];
    const tools = app.drawingTools;
    const template = () => app.contextMenu.getActiveChartTemplate();
    const grahas = () => (template() ? Object.entries(template().getHouseData())
        .flatMap(([h, d]) => (d.planets || []).map((g) => ({ ...g, h: Number(h) }))) : []);
    const spot = () => ({ x: 150 + random(400), y: 120 + random(400) });
    // Only the work itself: flags such as `draggable` depend on the current tool, and selecting a
    // drawing brings it to the front
    const IGNORED = ['draggable', 'listening', 'hitStrokeWidth', 'penSampleTimes'];
    const tidy = ({ chartData, drawingData }) => JSON.stringify({
        chartData,
        drawings: drawingData.map(({ className, attrs }) => [className, Object.keys(attrs)
            .filter((key) => !IGNORED.includes(key) && !(['x', 'y'].includes(key) && attrs[key] === 0) && attrs[key] !== undefined)
            .sort().map((key) => [key, attrs[key]])]).map((d) => JSON.stringify(d)).sort(),
    });
    const snapshot = () => tidy(JSON.parse(JSON.stringify(app.captureHistoryState())));
    const difference = (a, b) => { let i = 0; while (a[i] === b[i]) i += 1; return [a.slice(Math.max(0, i - 80), i + 80), b.slice(Math.max(0, i - 80), i + 80)]; };
    const drop = app.chartTemplates.resolveDropHouse;

    const draw = (tool) => {
        app.setTool(tool);
        let at = spot();
        tools.startDrawing(at, tool);
        for (let i = 0; i < 6; i += 1) { at = { x: at.x + random(40) - 10, y: at.y + random(40) - 10 }; tools.draw(at, tool); }
        tools.stopDrawing();
        app.setTool('select');
    };
    const actions = {
        chart() { random(2) ? app.chartTemplates.createSouthIndianChart() : app.chartTemplates.createNorthIndianChart(); app.recordHistory('Create'); },
        arrow() { draw('arrow'); }, line() { draw('line'); }, pen() { draw('pen'); }, text() { draw('text'); }, heading() { draw('heading'); }, laser() { draw('laser'); },
        place() { if (template()) app.planetSystem.placePlanetInHouse(pick(['Su', 'Mo', 'Ma', 'Sa', 'Lg', 'சனி', 'AK']), random(12) + 1); },
        moveGraha() {
            const g = pick(grahas());
            if (!g) return;
            const node = app.contextMenu.findPlanetTextNode(g.h, g.id);
            app.chartTemplates.resolveDropHouse = () => random(12) + 1;
            for (const type of ['dragstart', 'dragmove', 'dragend']) node.fire(type, { evt: {} });
            app.chartTemplates.resolveDropHouse = drop;
        },
        selectGraha() { const g = pick(grahas()); if (g) template().selectPlanet(app.contextMenu.findPlanetTextNode(g.h, g.id), g.h, g.abbr, g.id); },
        selectDrawing() { const s = pick(app.getDrawingShapes()); if (s) tools.selectShape(s); },
        moveDrawing() {
            const s = pick(app.getDrawingShapes());
            if (!s) return;
            tools.selectShape(s);
            s.fire('dragstart', { evt: {} }); s.move({ x: random(30), y: random(30) }); s.fire('dragmove', { evt: {} }); s.fire('dragend', { evt: {} });
        },
        style() {
            const s = pick(app.getDrawingShapes().filter((n) => !/text|heading/.test(n.name())));
            if (!s) return;
            tools.selectShape(s); tools.showEditUI(s, s.name().replace('drawing-', ''));
            tools.editUI.updateStrokeWidth(1 + random(9)); tools.editUI.updateStrokeColor(pick(['#112233', 'rgba(1, 2, 3, 0.5)']));
            tools.editUI.hide();
        },
        font() {
            const s = pick(app.getDrawingShapes().filter((n) => /text|heading/.test(n.name())));
            if (!s) return;
            CitranaAnnotationFonts.setMode(s, pick(['normal', 'handwritten'].map((m) => (m === 'normal' ? CitranaAnnotationFonts.MODE_NORMAL : CitranaAnnotationFonts.MODE_HANDWRITTEN))));
            CitranaAnnotationFonts.setBold(s, !!random(2)); CitranaAnnotationFonts.setItalic(s, !!random(2)); app.recordHistory('Font');
        },
        deleteKey() { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); },
        undo() { app.undo(); }, redo() { app.redo(); },
        lagna() { if (template()) app.chartTemplates.setLagnaHouse(random(12) + 1); },
        resetChart() { if (template()) app.resetChart(); }, resetDrawings() { app.resetDrawings(); }, clear() { app.clearChart(); },
        presentation() { app.togglePresentationView(); app.togglePresentationView(); },
        items() { app.itemsMenu.open(); app.itemsMenu.close(); },
        tool() { app.setTool(pick(['hand', 'pen', 'select'])); app.setTool('select'); },
        pin() { app.setShowAspectLines(true); CitranaAspects.pinAll(); },
        zoom() { app.zoomLocked = false; pick([() => app.zoomIn(), () => app.zoomOut(), () => app.zoomToFit()])(); },
        nothing() { app.clearCanvasSelection(); },
    };
    const often = ['arrow', 'line', 'pen', 'text', 'place', 'place', 'place', 'moveGraha', 'moveDrawing', 'selectDrawing', 'style', 'deleteKey', 'undo', 'undo', 'redo'];
    const names = [...often, ...often, ...Object.keys(actions)];
    const log = [];
    const count = (test) => app.layer.find((n) => test(n.name() || '')).length;

    for (let step = 0; step < steps; step += 1) {
        const name = pick(names);
        log.push(name);
        const fail = (problem, more = {}) => ({ problem, step, log: log.slice(-8), ...more });
        try { actions[name](); } catch (error) { return fail('threw ' + error.message); }

        const shapes = app.getDrawingShapes();
        const boxed = shapes.filter((s) => !/text|heading/.test(s.name()));
        const boxes = app.layer.find((n) => (n.name() || '').startsWith('bounding-box-'));
        if (boxes.length !== boxed.length || boxes.some((b) => !boxed.includes(b.actualShape))) return fail('pick areas do not match the drawings', { boxes: boxes.length, drawings: boxed.length });
        const all = grahas();
        if (count((n) => n.startsWith('planet-hit-')) !== all.length) return fail('Graha areas do not match the Grahas');
        const selection = app.getCanvasSelection();
        if (selection?.type === 'annotation' && !shapes[selection.shapeIndex]?.getLayer()) return fail('selected drawing is gone');
        if (tools.selectedShape && !tools.selectedShape.getLayer()) return fail('a deleted drawing is still selected');
        if (count((n) => n === 'selection-pill') > 1) return fail('more than one outline');
        const handles = count((n) => n.startsWith('control-point-'));
        const wanted = tools.selectedShape && tools.supportsControlPoints(tools.selectedShape) ? 2 : 0;
        if (handles !== wanted) return fail('handles do not match the selection', { handles, wanted });
        if (app.isDrawing || tools.isDrawing) return fail('still drawing');

        const before = snapshot();
        if (step % 5 === 0) {
            // What is on screen is exactly what undo would restore
            const { entries, index } = app.history;
            const top = tidy(entries[index].state);
            if (top !== before) return fail('the last undo step is out of date', { difference: difference(top, before) });
            if (app.history.canUndo()) { app.undo(); app.redo(); if (snapshot() !== before) return fail('undo then redo changed something', { difference: difference(before, snapshot()) }); }
        }
        if (step % 20 === 0) {
            // Saving and opening gives back the same work
            const file = JSON.parse(JSON.stringify(CitranaSession.capture(app)));
            app.restoreSessionState(CitranaSession.validate(file));
            if (snapshot() !== before) return fail('saving and opening changed something', { difference: difference(before, snapshot()) });
        }
    }
    return { done: log.length };
}"""


@pytest.mark.parametrize("seed", range(1, 9))
def test_random_actions(app, seed):
    result = app.js(RUN, [seed, 250])
    assert result == {"done": 250}, json.dumps(result, ensure_ascii=False)
