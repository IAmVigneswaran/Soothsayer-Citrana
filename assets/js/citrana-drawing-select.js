/**
 * citrana-drawing-select.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Selecting drawings: clicks, taps, the outline, the Edit UI, and deleting
 */

/** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the drawing tools. */
const CitranaDrawingSelect = {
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
    },

    getAnnotationSelectionExtraPadding(shape) {
        return shape?.name?.()?.includes('drawing-pen') || this.supportsControlPoints(shape) ? 8 : 0;
    },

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
    },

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
    },

    detachAnnotationSelectionPill(shape) {
        if (shape && this.supportsAnnotationSelectionPill(shape)) {
            CitranaSelection?.detach?.(shape);
        }
    },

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
    },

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
    },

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
    },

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

        clickedShape = this.resolveDrawingHitTarget(e) || clickedShape;

        // Check if clicked on a drawing object or its bounding box
        if (clickedShape && clickedShape.name() && clickedShape.name().startsWith('drawing-')) {
            this.selectShape(clickedShape);
        } else {
            // Clicked on empty space, clear selection
            this.clearSelection();
        }
    },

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

        clickedShape = this.resolveDrawingHitTarget(e) || clickedShape;

        if (clickedShape && clickedShape.name() && clickedShape.name().startsWith('drawing-')) {
            this.selectShape(clickedShape);

            // Add double-tap detection for Edit UI
            this.setupDoubleTapForEditUI(clickedShape);
        } else {
            // Clicked on empty space, clear selection
            this.clearSelection();
        }
    },

    /**
     * Handle touch up for select tool
     */
    handleSelectTouchUp() {
    },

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
    },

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
    },

    /**
     * Handle mouse up for select tool
     */
    handleSelectMouseUp() {
    },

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
    },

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
    },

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
    },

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
    },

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
    }
};
