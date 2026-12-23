/**
 * citrana-drawing-restore.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Bringing drawings back after undo, or from a session
 */

/** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the drawing tools. */
const CitranaDrawingRestore = {
    restorePersistedDrawings(drawingData) {
        this.clearAll();
        if (!Array.isArray(drawingData) || drawingData.length === 0) {
            return;
        }

        drawingData.forEach((obj) => {
            let shape = Konva.Node.create(obj);
            const shapeName = shape.name();

            if (shapeName && shapeName.startsWith('bounding-box-')) {
                return;
            }

            if (shape instanceof Konva.Arrow) {
                shape = CitranaArrow.fromLegacyNode(shape);
            }

            if (obj.attrs?.points && typeof shape.points === 'function' && !CitranaArrow.isArrow(shape)) {
                shape.points(obj.attrs.points.slice());
            }

            if (CitranaArrow.isArrow(shape)) {
                if (obj.attrs?.arrowAnchors) {
                    shape.setAttr('arrowAnchors', obj.attrs.arrowAnchors.slice(0, 4));
                }
                if (obj.attrs?.arrowStrokeWidth !== undefined) {
                    shape.setAttr('arrowStrokeWidth', obj.attrs.arrowStrokeWidth);
                }
                if (obj.attrs?.arrowPointerLength !== undefined) {
                    shape.setAttr('arrowPointerLength', obj.attrs.arrowPointerLength);
                }
                if (obj.attrs?.arrowPointerWidth !== undefined) {
                    shape.setAttr('arrowPointerWidth', obj.attrs.arrowPointerWidth);
                }
                CitranaArrow.rebuild(shape);
                CitranaColorPicker.applyToKonvaArrow(shape, CitranaColorPicker.fromKonvaShape(shape));
            }
            if (obj.attrs?.x !== undefined && typeof shape.x === 'function') {
                shape.x(obj.attrs.x);
            }
            if (obj.attrs?.y !== undefined && typeof shape.y === 'function') {
                shape.y(obj.attrs.y);
            }
            if (obj.attrs?.text !== undefined && typeof shape.text === 'function') {
                shape.text(obj.attrs.text);
            }

            this.layer.add(shape);

            if (shapeName === 'drawing-arrow' || shapeName === 'drawing-line' || shapeName === 'drawing-pen') {
                const toolType = shapeName.replace('drawing-', '');
                const boundingBox = this.createBoundingBox(shape, toolType);
                this.layer.add(boundingBox);
            }

            this.bindRestoredDrawingInteractions(shape);
        });

        this.syncBoundingBoxListening();
        this.raiseDrawingsAboveChart();
        this.updateDrawingObjectsDraggable(this.currentTool === 'select');
        this.layer.batchDraw();
    },

    /**
     * Re-attach interaction handlers after undo/redo or session restore.
     * @param {Konva.Node} shape
     */
    bindRestoredDrawingInteractions(shape) {
        if (!shape || !shape.name()) {
            return;
        }

        const shapeName = shape.name();
        let toolType = null;

        if (shapeName === 'drawing-text') {
            toolType = 'text';
            this.makeTextEditable(shape);
            shape.on('click', (e) => {
                e.cancelBubble = true;
                this.showEditUI(shape, 'text');
            });
            if (this.isTouchDevice) {
                this.addDoubleTapSupport(shape, 'text');
            }
        } else if (shapeName === 'drawing-heading') {
            toolType = 'heading';
            this.makeHeadingEditable(shape);
        } else if (shapeName.includes('drawing-arrow')) {
            toolType = 'arrow';
            shape.on('click', () => {
                this.showEditUI(shape, 'arrow');
            });
        } else if (shapeName === 'drawing-line') {
            toolType = 'line';
            shape.on('click', () => {
                this.showEditUI(shape, 'line');
            });
        } else if (shapeName.includes('drawing-pen')) {
            toolType = 'pen';
            if (CitranaPen.isTaperedPen(shape)) {
                CitranaPen.configureTaperedPenShape(shape);
            }
            if (shape.boundingBox) {
                this.updateBoundingBox(shape.boundingBox, shape);
            }
        } else {
            shape.on('click tap', (e) => {
                e.cancelBubble = true;
                this.showEditUIForShape(shape);
            });
        }

        this.makeShapeSelectable(shape, toolType);
        if (toolType === 'line' || toolType === 'pen') {
            this.applyDrawingHitTarget(shape, toolType);
        }
        this.syncBoundingBoxListening();
    }
};
