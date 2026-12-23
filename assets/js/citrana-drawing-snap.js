/**
 * citrana-drawing-snap.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Hold Shift to snap arrows and lines to every 15 degrees, while drawing them or moving one end
 */

/** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the drawing tools. */
const CitranaDrawingSnap = {
    /** Keeps up with the Shift key, also when it is pressed or let go while the mouse is still. */
    setupSnapping() {
        this.isSnapping = false;
        this.freePlace = null; // where the pointer wants the end that is moving
        const update = (isShift) => {
            if (this.isSnapping === isShift) return;
            this.isSnapping = isShift;
            this.applySnapping();
        };
        window.addEventListener('keydown', (e) => update(e.shiftKey));
        window.addEventListener('keyup', (e) => update(e.shiftKey));
        window.addEventListener('blur', () => update(false));
        // Before anything on the canvas moves: Shift may have changed while another window had the keyboard
        window.addEventListener('mousemove', (e) => update(e.shiftKey), true);
    },

    /** The nearest place in one of the 15 degree directions from the other end, just as far away. */
    snapPlace(from, to) {
        if (!this.isSnapping) return to;

        const STEP = Math.PI / 12;
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const angle = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / STEP) * STEP;
        return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
    },

    /** Where the end of the arrow or line that is being drawn belongs. */
    snapDrawingEnd(pos) {
        this.freePlace = pos;
        const [x, y] = CitranaArrow.isArrow(this.currentShape)
            ? CitranaArrow.getAnchors(this.currentShape)
            : this.currentShape.points();
        return this.snapPlace({ x, y }, pos);
    },

    /** Let a handle snap around the one at the other end. */
    bindHandleSnapping(circle, end) {
        const getOther = () => (end === 'start' ? this.controlPoints.endPoint : this.controlPoints.startPoint);
        circle.dragBoundFunc((place) => {
            this.freePlace = place;
            return this.snapPlace(getOther().absolutePosition(), place);
        });
    },

    /** Shift changed: move the end that is being drawn or dragged without waiting for the mouse. */
    applySnapping() {
        if (!this.freePlace) return;

        if (this.isDraggingControlPoint && this.selectedShape) {
            const end = this.draggedControlPoint;
            const circle = this.controlPoints[`${end}Point`];
            circle.absolutePosition(circle.dragBoundFunc()(this.freePlace));
            this.moveShapeEnd(this.selectedShape, end, circle.position());
        } else if (this.isDrawing && this.currentShape && this.currentTool === 'arrow') {
            this.updateArrow(this.snapDrawingEnd(this.freePlace));
        } else if (this.isDrawing && this.currentShape && this.currentTool === 'line') {
            this.updateLine(this.snapDrawingEnd(this.freePlace));
        }
    }
};
