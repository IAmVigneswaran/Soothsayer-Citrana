/**
 * citrana-drawing-move.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Moving drawings: the invisible boxes people grab, and dragging
 */

/** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the drawing tools. */
const CitranaDrawingMove = {
    /**
     * Record undo step when pen strokes, text, or headings are repositioned by drag
     * @param {KonvaShape} shape - The shape being dragged
     */
    bindMoveDragHistory(shape) {
        if (!shape || shape._moveDragHistoryBound || this.supportsControlPoints(shape)) {
            return;
        }

        const name = shape.name() || '';
        const supportsMoveHistory = name.includes('drawing-pen') ||
            name === 'drawing-text' ||
            name === 'drawing-heading';
        if (!supportsMoveHistory) {
            return;
        }

        shape._moveDragHistoryBound = true;
        shape.on('dragend', () => {
            if (this.selectedShape === shape && window.app?.recordHistory) {
                window.app.recordHistory('Move drawing');
            }
        });
    },

    getDistance(pos1, pos2) {
        const dx = pos1.x - pos2.x;
        const dy = pos1.y - pos2.y;
        return Math.sqrt(dx * dx + dy * dy);
    },

    /**
     * Client coordinates from mouse or touch DOM events.
     * @param {MouseEvent|TouchEvent} domEvt
     * @returns {{ x: number, y: number }}
     */
    getDomEventClientXY(domEvt) {
        const touch = domEvt?.touches?.[0] || domEvt?.changedTouches?.[0];
        if (touch) {
            return { x: touch.clientX, y: touch.clientY };
        }

        return { x: domEvt.clientX, y: domEvt.clientY };
    },

    /**
     * Whether touch handlers should skip preventDefault so Konva drag can run.
     * @param {Konva.Node|null} target
     * @returns {boolean}
     */
    shouldPreserveTouchDrag(target) {
        const name = target?.name?.() || '';

        if (name === 'control-point-start' ||
            name === 'control-point-end' ||
            name.startsWith('planet-') ||
            name.startsWith('planet-hit-')) {
            return true;
        }

        if (this.isDraggingControlPoint || this.isBodyDragActive) {
            return true;
        }

        if (window.app?.currentTool === 'select') {
            return name.startsWith('bounding-box-') || name.startsWith('drawing-');
        }

        return false;
    },

    syncBoundingBoxListening() {
        this.repairPenPickRects();

        const enablePick = this.currentTool === 'select' || window.app?.currentTool === 'select';

        this.layer.find((node) => {
            const name = node.name();
            return name && name.startsWith('bounding-box-');
        }).forEach((box) => {
            // Invisible on canvas (opacity 0) but hittable — avoids faint grey from rgba(0,0,0,0.01).
            const fill = box.fill?.();
            if (box.opacity?.() !== 0 ||
                fill === 'rgba(0,0,0,0.01)' ||
                fill === 'rgba(0,0,0,0)' ||
                box.fillEnabled?.() === false) {
                box.fill('#000000');
                box.opacity(0);
                box.fillEnabled(true);
            }
            if (!box._pickHitFuncBound) {
                box._pickHitFuncBound = true;
                box.hitFunc((context, node) => {
                    context.beginPath();
                    context.rect(0, 0, node.width(), node.height());
                    context.closePath();
                    context.fillStrokeShape(node);
                });
            }
            // Invisible pick rects block Graha drag when listening — only enable in Select tool.
            box.listening(enablePick);
            if (enablePick) {
                box.moveToTop();
            }
        });

        this.layer.find((node) => {
            const name = node.name() || '';
            return name.includes('drawing-pen');
        }).forEach((shape) => {
            if (shape.boundingBox) {
                this.updateBoundingBox(shape.boundingBox, shape);
            }
        });

        this.raiseControlPointsAbovePickRects();
    },

    /**
     * Update draggable state for all drawing objects
     * @param {boolean} draggable - Whether objects should be draggable
     */
    updateDrawingObjectsDraggable(draggable) {
        const drawingObjects = this.layer.find(node =>
            node.name() && node.name().startsWith('drawing-')
        );

        drawingObjects.forEach(obj => {
            obj.draggable(draggable);
        });

        citranaDebug(`Updated ${drawingObjects.length} drawing objects to draggable: ${draggable}`);
    },

    /**
     * Shape bounds in layer space (immune to stage zoom/pan).
     * @param {Konva.Node} shape
     * @returns {{ x: number, y: number, width: number, height: number }}
     */
    getShapeBoundsInLayer(shape) {
        if (CitranaPen.isTaperedPen(shape)) {
            return this.getTaperedPenBoundsInLayer(shape);
        }

        return shape.getClientRect({ relativeTo: this.layer });
    },

    /**
     * Create an invisible bounding box around a drawing object for easier selection
     * @param {KonvaShape} shape - The shape to create a bounding box for
     * @param {string} toolType - The type of drawing tool
     * @returns {KonvaRect} The invisible bounding box
     */
    createBoundingBox(shape, toolType) {
        // Use larger padding for mobile devices for easier double-tap/selection
        let padding = 15;
        if (CitranaDevice.isMobileUA()) {
            padding = 40; // Much larger for mobile
        }
        const bounds = this.getShapeBoundsInLayer(shape);

        const boundingBox = new Konva.Rect({
            x: bounds.x - padding,
            y: bounds.y - padding,
            width: Math.max(8, bounds.width + (padding * 2)),
            height: Math.max(8, bounds.height + (padding * 2)),
            fill: '#000000',
            opacity: 0,
            stroke: 'transparent',
            strokeWidth: 0,
            name: `bounding-box-${toolType}`,
            listening: false,
            draggable: false,
            perfectDrawEnabled: false
        });

        boundingBox.hitFunc((context, node) => {
            context.beginPath();
            context.rect(0, 0, node.width(), node.height());
            context.closePath();
            context.fillStrokeShape(node);
        });

        // Establish two-way relationship
        shape.boundingBox = boundingBox;
        boundingBox.actualShape = shape;

        const delegateEdit = (evt) => {
            if (evt) {
                evt.cancelBubble = true;
            }

            // The click that ends a drag is not a request to edit
            if (boundingBox._wasDragged) {
                return;
            }

            this.selectShape(shape);
            this.showEditUI(shape, toolType);
        };

        const cancelPendingDrag = this.bindPickRectDrag(boundingBox);

        if (toolType !== 'pen') {
            boundingBox.on('click', delegateEdit);
            boundingBox.on('dblclick', delegateEdit);
            boundingBox.on('dbltap', delegateEdit);
        } else {
            this.bindPenPickRectClick(boundingBox, cancelPendingDrag);
        }

        boundingBox.on('tap', (evt) => {
            // Delegate tap events to the current shape (finishing a pen stroke replaces it)
            const tapHandler = boundingBox.actualShape?._tapHandler;
            if (tapHandler && !boundingBox._wasDragged) {
                tapHandler(evt);
            }
        });

        // Update bounding box position when shape moves
        shape.on('dragmove', () => {
            this.updateBoundingBox(boundingBox, shape);
        });

        return boundingBox;
    },

    /**
     * Drag an arrow, line, or pen stroke by its pick rect (Select tool). The drag starts only
     * after a small move, so click and double-click are not swallowed.
     * @param {Konva.Rect} boundingBox
     * @returns {() => void} Cancels a drag that is still waiting for the move threshold
     */
    bindPickRectDrag(boundingBox) {
        const dragThreshold = CitranaDevice.isMobileUA() ? 10 : 6;
        let activeDragCleanup = null;

        const cancelPendingDrag = () => {
            if (activeDragCleanup) {
                activeDragCleanup();
                activeDragCleanup = null;
            }
        };

        boundingBox.on('mousedown touchstart', (evt) => {
            boundingBox._wasDragged = false;

            if (window.app?.currentTool !== 'select') {
                return;
            }

            const shape = boundingBox.actualShape;
            const stage = boundingBox.getStage();
            if (!shape || !stage || !evt?.evt) {
                return;
            }

            cancelPendingDrag();

            const origin = this.getDomEventClientXY(evt.evt);

            const cleanup = () => {
                stage.off('mousemove.pickRect touchmove.pickRect', onMove);
                stage.off('mouseup.pickRect touchend.pickRect touchcancel.pickRect', onUp);
                if (activeDragCleanup === cleanup) {
                    activeDragCleanup = null;
                }
            };
            activeDragCleanup = cleanup;

            const onMove = (moveEvt) => {
                if (window.app?.currentTool !== 'select') {
                    cleanup();
                    return;
                }

                const pointer = this.getDomEventClientXY(moveEvt.evt);
                const dx = pointer.x - origin.x;
                const dy = pointer.y - origin.y;
                if (Math.hypot(dx, dy) >= dragThreshold) {
                    cleanup();
                    boundingBox._wasDragged = true;
                    this._penEditActivation = null;
                    this.beginManualDrag(shape, boundingBox, evt);
                }
            };

            const onUp = () => cleanup();

            stage.on('mousemove.pickRect touchmove.pickRect', onMove);
            stage.on('mouseup.pickRect touchend.pickRect touchcancel.pickRect', onUp);
        });

        return cancelPendingDrag;
    },

    /**
     * Move a drawing by pointer delta (Konva startDrag is unreliable after touchmove).
     * @param {Konva.Node} shape
     * @param {Konva.Rect} boundingBox
     * @param {Konva.KonvaEventObject} startEvt
     */
    beginManualDrag(shape, boundingBox, startEvt) {
        const stage = shape.getStage();
        if (!stage || !startEvt?.evt) {
            return;
        }

        let last = this.getDomEventClientXY(startEvt.evt);
        this.isBodyDragActive = true;
        shape.fire('dragstart', { evt: startEvt.evt });

        const onDragMove = (moveEvt) => {
            const cur = this.getDomEventClientXY(moveEvt.evt);
            const scale = stage.scaleX() || 1;
            shape.position({
                x: shape.x() + (cur.x - last.x) / scale,
                y: shape.y() + (cur.y - last.y) / scale
            });
            last = cur;
            this.updateBoundingBox(boundingBox, shape);
            shape.fire('dragmove', { evt: moveEvt.evt });
            this.layer.batchDraw();
        };

        const onDragEnd = (upEvt) => {
            stage.off('mousemove.manualDrag touchmove.manualDrag', onDragMove);
            stage.off('mouseup.manualDrag touchend.manualDrag touchcancel.manualDrag', onDragEnd);
            this.isBodyDragActive = false;
            shape.fire('dragend', { evt: upEvt?.evt });
        };

        stage.on('mousemove.manualDrag touchmove.manualDrag', onDragMove);
        stage.on('mouseup.manualDrag touchend.manualDrag touchcancel.manualDrag', onDragEnd);
    },

    /**
     * Update bounding box position when shape moves
     * @param {KonvaRect} boundingBox - The bounding box to update
     * @param {KonvaShape} shape - The shape being moved
     */
    updateBoundingBox(boundingBox, shape) {
        // Use same padding logic as createBoundingBox
        let padding = 15;
        if (CitranaDevice.isMobileUA()) {
            padding = 40;
        }
        const bounds = this.getShapeBoundsInLayer(shape);

        boundingBox.setAttrs({
            x: bounds.x - padding,
            y: bounds.y - padding,
            width: Math.max(8, bounds.width + (padding * 2)),
            height: Math.max(8, bounds.height + (padding * 2))
        });

        this.layer.batchDraw();
    }
};
