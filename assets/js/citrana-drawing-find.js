/**
 * citrana-drawing-find.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Finding the drawing under the mouse or finger
 */

/** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the drawing tools. */
const CitranaDrawingFind = {
    /**
     * Resolve a pick target to the real drawing node (never an invisible bounding box).
     * @param {Konva.Node|null} node
     * @returns {Konva.Node|null}
     */
    normalizeDrawingShape(node) {
        if (!node) {
            return null;
        }

        const name = node.name?.() || '';

        if (name.startsWith('bounding-box-')) {
            return node.actualShape || null;
        }

        if (name.startsWith('drawing-')) {
            return node;
        }

        return null;
    },

    getDrawingHitStrokeWidth() {
        return CitranaDevice.isMobileUA() ? 28 : 18;
    },

    applyDrawingHitTarget(shape, toolType) {
        if (!shape) {
            return;
        }

        if (toolType === 'line' || (toolType === 'pen' && !CitranaPen.isTaperedPen(shape))) {
            shape.hitStrokeWidth(this.getDrawingHitStrokeWidth());
        }
    },

    /**
     * Find the topmost drawing pick-rect or stroke under a layer-space point.
     * @param {{ x: number, y: number }} pos
     * @returns {Konva.Node|null}
     */
    findDrawingAtLayerPoint(pos) {
        if (!pos || !this.layer) {
            return null;
        }

        const boxes = this.layer.find((node) => {
            const name = node.name() || '';
            return name.startsWith('bounding-box-');
        });

        for (let i = boxes.length - 1; i >= 0; i--) {
            const box = boxes[i];
            const shape = box.actualShape;
            if (!shape?.getParent?.()) {
                continue;
            }

            const x = box.x();
            const y = box.y();
            const w = box.width();
            const h = box.height();
            if (w > 0 && h > 0 &&
                pos.x >= x && pos.x <= x + w &&
                pos.y >= y && pos.y <= y + h) {
                return shape;
            }
        }

        return null;
    },

    /**
     * Resolve a drawing node under the pointer when the event target is the stage/chart.
     * @param {Konva.KonvaEventObject} e
     * @returns {Konva.Node|null}
     */
    resolveDrawingHitTarget(e) {
        const direct = e?.target;
        const directName = direct?.name?.() || '';

        if (directName.startsWith('bounding-box-')) {
            return this.normalizeDrawingShape(direct);
        }

        if (directName.startsWith('drawing-')) {
            return direct;
        }

        const pos = this.getPrecisePositionFromKonva(e);
        const byPoint = pos ? this.findDrawingAtLayerPoint(pos) : null;
        if (byPoint) {
            return this.normalizeDrawingShape(byPoint) || byPoint;
        }

        const pointer = this.stage?.getPointerPosition?.();
        if (!pointer) {
            return null;
        }

        const hit = this.stage.getIntersection(pointer);
        return this.normalizeDrawingShape(hit);
    }
};
