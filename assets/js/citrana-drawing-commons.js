/**
 * citrana-drawing-commons.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * What all drawing tools share: starting, drawing, and finishing. Selecting, moving, finding, and restoring
 * drawings are in citrana-drawing-*.js, and each tool has its own file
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

        CitranaLaser.init(stage);
        this.setupSnapping();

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
        this.freePlace = null;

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
                this.updateArrow(this.snapDrawingEnd(pos));
                break;
            case 'line':
                this.updateLine(this.snapDrawingEnd(pos));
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

        if (completedTool === 'laser') {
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
        const cursors = { hand: 'grab', select: 'default' };
        window.app.setCanvasCursor(cursors[window.app.currentTool] ?? 'crosshair');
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
}

// The parts below and each tool add their own functions; load them before this file.
Object.assign(
    DrawingTools.prototype,
    CitranaDrawingSelect,
    CitranaDrawingMove,
    CitranaDrawingFind,
    CitranaDrawingRestore,
    CitranaDrawingSnap,
    CitranaArrow.toolMethods,
    CitranaLine.toolMethods,
    CitranaPen.toolMethods,
    CitranaLaser.toolMethods,
    CitranaText.toolMethods,
    CitranaHeading.toolMethods,
    CitranaControlPoints.toolMethods,
    CitranaGrahaEditor.toolMethods
);
