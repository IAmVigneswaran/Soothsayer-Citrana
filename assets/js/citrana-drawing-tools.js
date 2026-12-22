/**
 * citrana-drawing-tools.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Shared drawing core: tool dispatch, selection, pick rects, and restore (each tool lives in its own module)
 */
class DrawingTools {
    constructor(stage, layer) {
        this.stage = stage;
        this.layer = layer;
        this.isDrawing = false;
        this.currentShape = null;
        this.currentTool = null;
        this.lastPoint = null;
        this.isTouchDevice = CitranaDevice.isTouchDevice();
        this.selectedShape = null;

        // Track editing state to prevent conflicts
        this.isEditingPlanet = false;
        this.planetEditSession = null;

        // Control points functionality
        this.controlPoints = {
            startPoint: null,
            endPoint: null
        };
        this.isDraggingControlPoint = false;
        this.isBodyDragActive = false;
        this.draggedControlPoint = null;

        // Animation frame for bulletproof control point sync
        this.controlPointAnimationFrame = null;

        if (typeof CitranaLaser !== 'undefined') {
            CitranaLaser.init(stage);
        }

        // Initialize Edit UI
        this.editUI = new EditUI();

        // Do NOT call setupTouchEvents(); let citrana-app.js handle all mobile touch events
    }

    /**
     * Get precise position from Konva event
     * @param {KonvaEvent} e - Konva event
     * @returns {Object} Precise position {x, y}
     */
    getPrecisePositionFromKonva(e) {
        const pos = this.stage.getPointerPosition();
        if (!pos) return null;

        // Account for stage transformations
        const scaleX = this.stage.scaleX();
        const scaleY = this.stage.scaleY();
        const stageX = this.stage.x();
        const stageY = this.stage.y();

        // Ensure we get pixel-perfect positioning
        const finalX = Math.round((pos.x - stageX) / scaleX * 100) / 100;
        const finalY = Math.round((pos.y - stageY) / scaleY * 100) / 100;

        return {
            x: finalX,
            y: finalY
        };
    }

    startDrawing(pos, tool) {
        if (!pos || !this.stage || !this.layer) return;

        // Validate position coordinates
        if (typeof pos.x !== 'number' || typeof pos.y !== 'number' ||
            isNaN(pos.x) || isNaN(pos.y)) {
            console.warn('Invalid position coordinates:', pos);
            return;
        }

        if (tool === 'laser' && !this.isLaserToolAvailable()) {
            this.isDrawing = false;
            return;
        }

        this.isDrawing = true;
        this.currentTool = tool;
        this.lastPoint = pos;

        switch (tool) {
            case 'arrow':
                this.startArrow(pos);
                break;
            case 'line':
                this.startLine(pos);
                break;
            case 'pen':
                this.startPen(pos);
                break;
            case 'laser':
                this.startLaser(pos);
                break;
            case 'text':
                this.startText(pos);
                break;
            case 'heading':
                this.startHeading(pos);
                break;
        }
    }

    draw(pos, tool) {
        if (!this.isDrawing || !pos) return;
        if (tool !== 'laser' && !this.currentShape) return;

        // Validate position coordinates
        if (typeof pos.x !== 'number' || typeof pos.y !== 'number' ||
            isNaN(pos.x) || isNaN(pos.y)) {
            console.warn('Invalid position coordinates in draw:', pos);
            return;
        }

        const minDistance = tool === 'laser' ? CitranaLaser.MIN_POINT_DISTANCE : 1;

        if (tool === 'pen' && this.lastPoint) {
            if (this.shouldSkipPenSample(pos)) {
                return;
            }
        } else if (this.lastPoint && this.getDistance(pos, this.lastPoint) < minDistance) {
            return;
        }

        switch (tool) {
            case 'arrow':
                this.updateArrow(pos);
                break;
            case 'line':
                this.updateLine(pos);
                break;
            case 'pen':
                this.updatePen(pos);
                break;
            case 'laser':
                this.updateLaser(pos);
                break;
        }

        this.lastPoint = pos;
    }

    stopDrawing() {
        if (!this.isDrawing) return;

        // Store the current tool and shape before resetting state
        const completedTool = this.currentTool;
        const completedShape = this.currentShape;

        this.isDrawing = false;
        this.currentShape = null;
        this.currentTool = null;
        this.lastPoint = null;

        if (completedTool === 'laser' && typeof CitranaLaser !== 'undefined') {
            CitranaLaser.endStroke();
        }

        // Bind selection/drag handlers once when the stroke is complete (not per mousemove)
        let finishedShape = completedShape;
        if (finishedShape && completedTool === 'pen') {
            finishedShape = this.finishPenStroke(finishedShape) || finishedShape;
        }
        if (finishedShape && (completedTool === 'arrow' || completedTool === 'line' || completedTool === 'pen')) {
            this.makeShapeSelectable(finishedShape, completedTool);
        }

        // Ensure the layer is updated
        this.layer.batchDraw();

        const drawLabels = {
            arrow: 'Draw arrow',
            line: 'Draw line',
            pen: 'Draw pen stroke',
            text: 'Add text',
            heading: 'Add heading'
        };
        if (completedTool && completedTool !== 'laser' && window.app?.recordHistory) {
            window.app.recordHistory(drawLabels[completedTool] || 'Draw');
        }

        // Pen and Laser stay active; every other tool hands over to Select. Done here, once the step
        // is recorded for undo — not on a timer, which a slow press could overtake.
        if (window.app && ['arrow', 'line', 'text', 'heading'].includes(completedTool)) {
            window.app.setTool('select');
        }

        if (completedTool && completedTool !== 'laser' && completedTool !== 'text' && completedTool !== 'heading') {
            this.raiseDrawingsAboveChart();
        }

        if (completedTool && completedTool !== 'laser') {
            window.app?.notifyCanvasContentCreated?.();
        }

        citranaDebug('Drawing stopped');
    }

    /**
     * Ensure drawing objects are properly selectable after creation
     * @param {KonvaShape} shape - The shape to make selectable
     * @param {string} [toolForTap] - Tool type for touch double-tap (when currentTool is already cleared)
     */
    makeShapeSelectable(shape, toolForTap = null) {
        if (!shape) return;

        // Ensure the shape is listening for events
        shape.setAttrs({
            listening: true,
            draggable: false // Will be enabled when select tool is active
        });

        // Add drag event handlers for shapes that support control points
        if (this.supportsControlPoints(shape)) {
            if (!shape._shapeDragHistoryBound) {
                shape._shapeDragHistoryBound = true;

                // Add dragmove handler to update control points when shape is dragged
                shape.on('dragmove', () => {
                    if (this.selectedShape === shape && this.controlPoints.startPoint && this.controlPoints.endPoint) {
                        this.updateControlPointsPosition(shape);
                    }
                });

                // Add dragend handler to add to undo stack and update control points
                shape.on('dragend', () => {
                    if (this.selectedShape === shape) {
                        this.updateControlPointsPosition(shape);
                        if (window.app?.recordHistory) {
                            window.app.recordHistory('Move drawing');
                        }
                    }
                });
            }
        }

        this.bindMoveDragHistory(shape);
        this.bindAnnotationPillSync(shape);

        // Touch double-tap for Edit UI — bind once per shape
        if (this.isTouchDevice && !shape._editUiDoubleTapBound) {
            const tapTool = toolForTap ?? this.currentTool;
            setTimeout(() => {
                if (shape.getLayer()) {
                    this.addDoubleTapSupport(shape, tapTool);
                }
            }, 150);
        }

        const resolvedTool = toolForTap ?? (shape.name() || '').replace('drawing-', '');
        if (resolvedTool === 'line' || resolvedTool === 'pen') {
            this.applyDrawingHitTarget(shape, resolvedTool);
        }
        this.syncBoundingBoxListening();
        this.raiseDrawingsAboveChart();
    }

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
    }

    /**
     * Whether a drawing shape uses the shared Selection Pill.
     * @param {KonvaShape} shape
     * @returns {boolean}
     */
    supportsAnnotationSelectionPill(shape) {
        const name = shape?.name?.() || '';
        return name === 'drawing-text' ||
            name === 'drawing-heading' ||
            name.includes('drawing-pen') ||
            this.supportsControlPoints(shape);
    }

    getAnnotationSelectionExtraPadding(shape) {
        return shape?.name?.()?.includes('drawing-pen') || this.supportsControlPoints(shape) ? 8 : 0;
    }

    syncAnnotationSelectionPill() {
        const shape = this.selectedShape;
        if (!shape || !this.supportsAnnotationSelectionPill(shape)) {
            return;
        }

        if (CitranaPen.isTaperedPen(shape)) {
            this.syncPenSelectionPill(shape);
            return;
        }

        CitranaSelection?.sync?.(shape, this.getAnnotationSelectionExtraPadding(shape));
        // That brings the shape to the front; its end handles belong above it
        this.raiseControlPointsAbovePickRects();
    }

    attachAnnotationSelectionPill(shape) {
        if (!this.supportsAnnotationSelectionPill(shape)) {
            return;
        }

        const parent = shape.getParent();
        if (!parent || typeof CitranaSelection === 'undefined') {
            return;
        }

        if (CitranaPen.isTaperedPen(shape)) {
            if (!shape._selectionPill) {
                const pill = new Konva.Rect({
                    name: CitranaSelection.PILL_NAME,
                    fillEnabled: false,
                    stroke: 'rgba(107, 114, 128, 0.75)',
                    strokeWidth: 1.5,
                    dash: [4, 3],
                    listening: false,
                    cornerRadius: 3
                });
                parent.add(pill);
                shape._selectionPill = pill;
            } else {
                shape._selectionPill.fillEnabled(false);
            }
            this.syncPenSelectionPill(shape);
            return;
        }

        CitranaSelection.attach(shape, parent, this.getAnnotationSelectionExtraPadding(shape));
        this.raiseControlPointsAbovePickRects();
    }

    detachAnnotationSelectionPill(shape) {
        if (shape && this.supportsAnnotationSelectionPill(shape)) {
            CitranaSelection?.detach?.(shape);
        }
    }

    bindAnnotationPillSync(shape) {
        if (!shape || shape._annotationPillSyncBound || !this.supportsAnnotationSelectionPill(shape)) {
            return;
        }

        shape._annotationPillSyncBound = true;
        shape.on('dragmove', () => {
            if (this.selectedShape === shape) {
                this.syncAnnotationSelectionPill();
            }
        });
    }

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
    }

    getDistance(pos1, pos2) {
        const dx = pos1.x - pos2.x;
        const dy = pos1.y - pos2.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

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
    }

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
    }

    clearAll() {
        this.clearLaser();
        this.clearSelection();

        const drawingObjects = this.layer.find(node => {
            const name = node.name();
            return name && (
                name.startsWith('drawing-') ||
                name.startsWith('bounding-box-') ||
                name === CitranaSelection?.PILL_NAME
            );
        });

        drawingObjects.forEach(shape => {
            shape.destroy();
        });

        this.clearControlPoints();
        this.layer.batchDraw();
    }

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
    }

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

    getDrawingHitStrokeWidth() {
        return CitranaDevice.isMobileUA() ? 28 : 18;
    }

    applyDrawingHitTarget(shape, toolType) {
        if (!shape) {
            return;
        }

        if (toolType === 'line' || (toolType === 'pen' && !CitranaPen.isTaperedPen(shape))) {
            shape.hitStrokeWidth(this.getDrawingHitStrokeWidth());
        }
    }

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
    }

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
    }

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

    /**
     * Keep annotations above North Indian rashi indicator boxes (and chart content).
     */
    raiseDrawingsAboveChart() {
        if (!this.layer) {
            return;
        }

        const drawingNodes = this.layer.find((node) => {
            const name = node.name() || '';
            return name.startsWith('drawing-') ||
                name.startsWith('bounding-box-') ||
                name === CitranaSelection?.PILL_NAME ||
                name === 'control-point-start' ||
                name === 'control-point-end';
        });

        drawingNodes.forEach((node) => node.moveToTop());
        this.controlPoints.startPoint?.moveToTop();
        this.controlPoints.endPoint?.moveToTop();

        // Pick rects must sit above tapered pen Konva.Shape nodes for reliable hit testing.
        this.layer.find((node) => {
            const name = node.name() || '';
            return name.startsWith('drawing-');
        }).forEach((shape) => {
            shape.boundingBox?.moveToTop();
        });

        this.raiseControlPointsAbovePickRects();
    }

    restoreCanvasCursor() {
        const tool = window.app?.currentTool;
        if (window.app?.setCanvasCursor) {
            if (tool === 'hand') {
                window.app.setCanvasCursor('grab');
            } else if (tool === 'select') {
                window.app.setCanvasCursor('default');
            } else {
                window.app.setCanvasCursor('crosshair');
            }
            return;
        }

        const container = document.getElementById('canvas-container');
        if (!container) {
            return;
        }

        if (tool === 'hand') {
            container.style.cursor = 'grab';
        } else if (tool === 'select') {
            container.style.cursor = 'default';
        } else {
            container.style.cursor = 'crosshair';
        }
    }

    /**
     * Set the current tool
     * @param {string} tool - Tool name
     */
    setTool(tool) {
        this.currentTool = tool;

        // Clear selection when switching tools
        this.clearSelection();

        // Enable/disable dragging for all drawing objects based on tool
        this.updateDrawingObjectsDraggable(tool === 'select');
        this.syncBoundingBoxListening();
    }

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
    }

    /**
     * Clear current selection
     */
    clearSelection() {
        this.stopControlPointSyncLoop();
        if (this.selectedShape) {
            this.detachAnnotationSelectionPill(this.selectedShape);
            this.selectedShape = null;
        }
        this.clearControlPoints();
        this.syncBoundingBoxListening(null);
        this.layer.batchDraw();
        window.app?.notifyCanvasSelectionChanged?.();
    }

    /**
     * Select a drawing object
     * @param {KonvaObject} shape - The shape to select
     */
    selectShape(shape) {
        shape = this.normalizeDrawingShape(shape);
        window.app?.clearPlanetSelection?.();
        this.clearSelection();

        if (shape && shape.name() && shape.name().startsWith('drawing-')) {
            this.selectedShape = shape;

            if (window.app?.currentTool === 'select' && shape.name().includes('drawing-pen')) {
                shape.draggable(true);
            }

            // Show control points for arrow and line shapes
            if (this.supportsControlPoints(shape)) {
                this.createControlPoints(shape);
                this.updateControlPointsPosition(shape); // Immediate sync
                this.startControlPointSyncLoop(shape); // Per-frame sync
            }

            if (this.supportsAnnotationSelectionPill(shape)) {
                this.attachAnnotationSelectionPill(shape);
            }

            this.syncBoundingBoxListening();
            this.layer.batchDraw();
        }
        window.app?.notifyCanvasSelectionChanged?.();
    }

    /**
     * Handle mouse down for select tool (desktop)
     * @param {Object} pos - Mouse position
     * @param {KonvaEvent} e - Konva event
     */
    handleSelectMouseDown(pos, e) {
        if (!pos) return;

        let clickedShape = e.target;

        // Check if clicked on a control point
        if (clickedShape && (
                clickedShape.name() === 'control-point-start' ||
                clickedShape.name() === 'control-point-end'
            )) {
            // Let the control point handle its own dragging
            return;
        }

        const resolved = this.resolveDrawingHitTarget(e);
        if (resolved) {
            clickedShape = resolved;
        } else if ((e.target?.name?.() || '').startsWith('bounding-box-')) {
            const fromBox = this.normalizeDrawingShape(e.target);
            if (fromBox) {
                clickedShape = fromBox;
            }
        }

        // Check if clicked on a drawing object or its bounding box
        if (clickedShape && clickedShape.name() && clickedShape.name().startsWith('drawing-')) {
            this.selectShape(clickedShape);
        } else {
            // Clicked on empty space, clear selection
            this.clearSelection();
        }
    }

    /**
     * Handle touch down for select tool (mobile)
     * @param {Object} pos - Touch position
     * @param {KonvaEvent} e - Konva event
     */
    handleSelectTouchDown(pos, e) {
        if (!pos) return;

        let clickedShape = e.target;

        // Check if clicked on a control point
        if (clickedShape && (
                clickedShape.name() === 'control-point-start' ||
                clickedShape.name() === 'control-point-end'
            )) {
            // Let the control point handle its own dragging
            return;
        }

        const resolved = this.resolveDrawingHitTarget(e);
        if (resolved) {
            clickedShape = resolved;
        } else if ((e.target?.name?.() || '').startsWith('bounding-box-')) {
            const fromBox = this.normalizeDrawingShape(e.target);
            if (fromBox) {
                clickedShape = fromBox;
            }
        }

        if (clickedShape && clickedShape.name() && clickedShape.name().startsWith('drawing-')) {
            this.selectShape(clickedShape);

            // Add double-tap detection for Edit UI
            this.setupDoubleTapForEditUI(clickedShape);
        } else {
            // Clicked on empty space, clear selection
            this.clearSelection();
        }
    }

    /**
     * Handle touch up for select tool
     */
    handleSelectTouchUp() {
    }

    /**
     * Setup double-tap detection for showing Edit UI
     * @param {KonvaObject} shape - The shape to monitor
     */
    setupDoubleTapForEditUI(shape) {
        if (shape._editUiDoubleTapBound) return;
        shape._editUiDoubleTapBound = true;

        let lastTap = 0;
        let tapCount = 0;
        let tapTimer = null;

        const handleTap = (e) => {
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;

            if (tapLength < 500 && tapLength > 0) {
                // Double tap detected
                tapCount++;
                if (tapCount === 2) {
                    clearTimeout(tapTimer);
                    tapCount = 0;
                    const target = this.normalizeDrawingShape(shape);
                    if (target?.name?.()?.includes('drawing-pen')) {
                        this.requestPenEdit(target, e);
                    } else {
                        this.showEditUIForShape(shape);
                    }
                }
            } else {
                tapCount = 1;
            }

            lastTap = currentTime;

            // Reset tap count after a delay
            if (tapTimer) clearTimeout(tapTimer);
            tapTimer = setTimeout(() => {
                tapCount = 0;
            }, 500);
        };

        // Add tap event listener
        shape.on('tap', handleTap);

        // Store the handler for cleanup
        shape._tapHandler = handleTap;
    }

    /**
     * Show Edit UI for a specific shape
     * @param {KonvaObject} shape - The shape to show Edit UI for
     */
    showEditUIForShape(shape) {
        if (!shape || !shape.name()) return;

        // Determine tool type from shape name
        let toolType = 'text'; // default
        if (shape.name().includes('drawing-arrow')) {
            toolType = 'arrow';
        } else if (shape.name().includes('drawing-line')) {
            toolType = 'line';
        } else if (shape.name().includes('drawing-pen')) {
            toolType = 'pen';
        } else if (shape.name().includes('drawing-heading')) {
            toolType = 'heading';
        } else if (shape.name().includes('drawing-text')) {
            toolType = 'text';
        }

        // Show Edit UI
        if (this.editUI) {
            this.editUI.hide();
            // Set up delete callback to properly handle control points
            this.editUI.onDelete = (element) => {
                // Set the selected shape to the element being deleted
                this.selectedShape = element;
                // Use the existing deleteSelectedShape method which properly handles control points
                this.deleteSelectedShape();
            };
            this.editUI.show(shape, toolType);
        }
    }

    /**
     * Handle mouse up for select tool
     */
    handleSelectMouseUp() {
    }

    /**
     * Delete the currently selected shape
     */
    deleteSelectedShape() {
        if (!this.selectedShape) return;

        this.clearControlPoints();
        this.detachAnnotationSelectionPill(this.selectedShape);

        // Remove bounding box if it exists
        if (this.selectedShape.boundingBox) {
            this.selectedShape.boundingBox.destroy();
            this.selectedShape.boundingBox = null;
        }

        // Remove the shape
        this.selectedShape.destroy();
        this.selectedShape = null;

        // Hide Edit UI
        if (this.editUI) {
            this.editUI._skipHistoryOnHide = true;
            this.editUI.hide();
        }

        this.repairPenPickRects();
        this.syncBoundingBoxListening();
        this.raiseDrawingsAboveChart();
        this.layer.batchDraw();

        // Trigger snapshot for undo/redo
        if (window.app?.recordHistory) {
            window.app.recordHistory('Delete drawing');
        }
    }

    /**
     * Open the inline textarea editor for text or heading annotations.
     * @param {Konva.Text} shape
     */
    startInlineContentEdit(shape) {
        if (!shape || !shape.name()) {
            return;
        }

        const name = shape.name();
        if (name.includes('drawing-heading')) {
            this.editHeading(shape);
        } else if (name.includes('drawing-text')) {
            this.editText(shape);
        }
    }

    /**
     * Focus an inline Konva textarea and open the mobile keyboard when possible.
     * @param {HTMLTextAreaElement} textarea
     * @param {boolean} allowRetry
     */
    focusInlineTextarea(textarea, allowRetry = true) {
        if (!textarea) {
            return;
        }

        textarea.focus({ preventScroll: true });

        try {
            const length = textarea.value.length;
            textarea.setSelectionRange(0, length);
        } catch (_) {
            textarea.select();
        }

        if (this.isTouchDevice && allowRetry) {
            setTimeout(() => {
                if (document.activeElement !== textarea) {
                    this.focusInlineTextarea(textarea, false);
                }
            }, 100);
        }
    }

    /**
     * Match inline textarea height to its content (multi-line headings).
     * @param {HTMLTextAreaElement} textarea
     * @param {number} minHeightPx
     */
    syncInlineTextareaHeight(textarea, minHeightPx) {
        if (!textarea) {
            return;
        }

        textarea.style.height = '0px';
        textarea.style.height = Math.max(minHeightPx, textarea.scrollHeight) + 'px';
    }

    /**
     * Show floating Edit UI for style controls (stroke, font, colour, delete).
     * Content edits use inline editors (editText / editHeading).
     * @param {Object} element - The Konva element to edit
     * @param {string} tool - The tool type
     */
    showEditUI(element, tool) {
        element = this.normalizeDrawingShape(element);
        if (!element) {
            return;
        }

        citranaDebug(`[EDIT UI] Showing Edit UI for ${tool} tool, element:`, element);

        // Dismiss any open Graha edit bar before showing drawing Edit UI (commits if edited)
        this.dismissPlanetEditing();

        // Hide any existing Edit UI first
        this.editUI.hide();

        // Set up delete callback
        this.editUI.setDeleteCallback(() => {
            this.deleteSelectedShape();
        });

        // Show Edit UI for the clicked element
        this.editUI.show(element, tool);
    }

    /**
     * Add double-tap support for Konva shapes
     * @param {KonvaShape} shape - The Konva shape to add double-tap support to
     * @param {string} tool - The tool type (e.g., 'arrow', 'line', 'pen')
     */
    addDoubleTapSupport(shape, tool) {
        if (!this.isTouchDevice) return;
        if (shape._editUiDoubleTapBound) return;
        shape._editUiDoubleTapBound = true;

        let lastTap = 0;
        let tapCount = 0;
        let tapTimer = null;
        let isProcessingTap = false;

        const handleTap = (e) => {
            // Prevent event bubbling and default behavior
            e.cancelBubble = true;
            e.evt.preventDefault();
            e.evt.stopPropagation();

            // Prevent processing if already handling a tap
            if (isProcessingTap) return;

            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;

            if (tapLength < 500 && tapLength > 0) {
                // Double tap detected
                tapCount++;
                if (tapCount === 2) {
                    clearTimeout(tapTimer);
                    tapCount = 0;
                    isProcessingTap = true;

                    // Small delay to ensure drawing is complete
                    setTimeout(() => {
                        const target = this.normalizeDrawingShape(shape);
                        if (target?.name?.()?.includes('drawing-pen')) {
                            this.requestPenEdit(target, e);
                        } else {
                            this.showEditUIForShape(shape);
                        }
                        isProcessingTap = false;
                    }, 50);
                }
            } else {
                tapCount = 1;
            }

            lastTap = currentTime;

            // Reset tap count after a delay
            if (tapTimer) clearTimeout(tapTimer);
            tapTimer = setTimeout(() => {
                tapCount = 0;
                isProcessingTap = false;
            }, 500);
        };

        // Add tap event listener with higher priority
        shape.on('tap', handleTap);
        shape._tapHandler = handleTap; // Store handler for cleanup

        // Also add click handler for desktop compatibility
        shape.on('click', (e) => {
            // Only handle click if not on mobile
            if (!this.isTouchDevice) {
                this.showEditUIForShape(shape);
            }
        });
    }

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
    }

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
    }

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
    }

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
    }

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
}

// Each tool module contributes its own methods; load them before this file.
Object.assign(
    DrawingTools.prototype,
    CitranaArrow.toolMethods,
    CitranaLine.toolMethods,
    CitranaPen.toolMethods,
    CitranaLaser.toolMethods,
    CitranaText.toolMethods,
    CitranaHeading.toolMethods,
    CitranaControlPoints.toolMethods,
    CitranaGrahaEditor.toolMethods
);
