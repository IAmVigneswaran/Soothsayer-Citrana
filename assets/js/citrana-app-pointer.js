/**
 * citrana-app-pointer.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Mouse, touch, and scroll wheel on the canvas
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppPointer = {
    /** Everything on the canvas itself. */
    setupPointerListeners() {
        // Canvas events
        this.stage.on('mousedown', (e) => {
            if (this.currentTool === 'select') {
                const hit = this.drawingTools?.resolveDrawingHitTarget?.(e);
                this._selectPointerDownOnDrawing = !!(hit?.name?.()?.startsWith('drawing-'));
            } else {
                this._selectPointerDownOnDrawing = false;
            }

            if (this.isEmptyCanvasTarget(e.target)) {
                this.clearCanvasSelection();
            } else {
                const editUI = this.drawingTools?.editUI;
                if (editUI?.isEditUIVisible()) {
                    const pickerOpen = typeof CitranaColorPicker !== 'undefined' &&
                        CitranaColorPicker.isPickerDialogOpen();
                    if (!pickerOpen) {
                        editUI.hide();
                    }
                }
                if (this.drawingTools.isEditingPlanet) {
                    this.drawingTools.dismissPlanetEditing();
                }
            }

            this.handleMouseDown(e);
        });
        this.stage.on('dblclick', (e) => {
            this.drawingTools.handleSelectDoubleClick(e);
        });
        this.stage.on('click', (e) => {
            if (this.currentTool === 'select') {
                this.drawingTools.handleSelectPenClick(e);
            }
        });
        this.stage.on('mousemove', (e) => this.handleMouseMove(e));
        this.stage.on('mouseup', (e) => this.handleMouseUp(e));
        this.stage.on('wheel', (e) => this.handleWheel(e));

        // Touch events for mobile
        this.stage.on('touchstart', (e) => this.handleTouchStart(e));
        this.stage.on('touchmove', (e) => this.handleTouchMove(e));
        this.stage.on('touchend', (e) => this.handleTouchEnd(e));

        // Tap-outside-to-deselect for mobile (and Konva tap after mouseup)
        this.stage.on('tap', (e) => {
            if (this.currentTool === 'select' &&
                this.isEmptyCanvasTarget(e.target) &&
                !this._selectPointerDownOnDrawing) {
                this.clearCanvasSelection();
            }
            this._selectPointerDownOnDrawing = false;
        });
    },

    handleMouseDown(e) {
        const pos = this.drawingTools.getPrecisePositionFromKonva(e);

        if (this.currentTool === 'hand') {
            // Safari-specific: Ensure stage is draggable for hand tool
            this.stage.draggable(true);
            this.setCanvasCursor('grabbing');
        } else if (this.currentTool === 'select') {
            this.drawingTools.handleSelectMouseDown(pos, e);
        } else if (pos) {
            // Pen stays active after a stroke — do not start on top of an existing annotation
            if (this.currentTool === 'pen' && this.isAnnotationTarget(e.target)) {
                return;
            }

            if (this.currentTool === 'pen' && !this.isEmptyCanvasTarget(e.target)) {
                e.cancelBubble = true;
            }

            this.lastPoint = pos;
            this.drawingTools.startDrawing(pos, this.currentTool);
            this.isDrawing = this.drawingTools.isDrawing;
        }
    },

    handleMouseMove(e) {
        const pos = this.drawingTools.getPrecisePositionFromKonva(e);

        if (this.isDrawing && pos) {
            this.drawingTools.draw(pos, this.currentTool);
            this.lastPoint = pos;
        }
    },

    handleMouseUp(e) {
        if (this.currentTool === 'hand') {
            // Safari-specific: Disable stage dragging when hand tool is released
            this.stage.draggable(false);
            this.setCanvasCursor('grab');
        } else if (this.currentTool === 'select') {
            this.drawingTools.handleSelectMouseUp();
        } else {
            this.isDrawing = false;
            this.drawingTools.stopDrawing();
        }
    },

    /**
     * Handle touch start events for mobile
     * @param {KonvaEvent} e - Konva touch event
     */
    handleTouchStart(e) {
        const preserveTouchDrag = this.drawingTools?.shouldPreserveTouchDrag(e.target);

        // Allow Konva drag on Grahas, drawings, and pen pick rects; block scroll elsewhere
        if (!preserveTouchDrag) {
            e.evt.preventDefault();
        }

        if (this.currentTool === 'hand') {
            // Enable stage dragging for hand tool
            this.stage.draggable(true);
            this.setCanvasCursor('grabbing');
        } else if (this.currentTool === 'select') {
            const pos = this.drawingTools.getPrecisePositionFromKonva(e);
            if (this.isEmptyCanvasTarget(e.target)) {
                this.clearCanvasSelection();
            }
            this.drawingTools.handleSelectTouchDown(pos, e);
        } else {
            // For drawing tools, use the existing touch handling
            const pos = this.drawingTools.getPrecisePositionFromKonva(e);
            if (this.currentTool === 'pen' && this.isAnnotationTarget(e.target)) {
                return;
            }
            if (pos) {
                this.lastPoint = pos;
                this.drawingTools.startDrawing(pos, this.currentTool);
                this.isDrawing = this.drawingTools.isDrawing;
            }
        }
    },

    /**
     * Handle touch move events for mobile
     * @param {KonvaEvent} e - Konva touch event
     */
    handleTouchMove(e) {
        const preserveTouchDrag = this.drawingTools?.shouldPreserveTouchDrag(e.target);

        if (!preserveTouchDrag) {
            e.evt.preventDefault();
        }

        if (this.isDrawing) {
            const pos = this.drawingTools.getPrecisePositionFromKonva(e);
            if (pos) {
                this.drawingTools.draw(pos, this.currentTool);
                this.lastPoint = pos;
            }
        }
        // Hand tool panning is handled automatically by Konva's draggable
    },

    /**
     * Handle touch end events for mobile
     * @param {KonvaEvent} e - Konva touch event
     */
    handleTouchEnd(e) {
        // Prevent default to avoid browser gestures
        e.evt.preventDefault();

        if (this.currentTool === 'hand') {
            // Disable stage dragging when hand tool is released
            this.stage.draggable(false);
            this.setCanvasCursor('grab');
        } else if (this.currentTool === 'select') {
            this.drawingTools.handleSelectTouchUp();
        } else {
            this.isDrawing = false;
            this.drawingTools.stopDrawing();

            // After drawing is complete, ensure the shape can be selected
            if (this.drawingTools.currentShape) {
                // Small delay to ensure the shape is fully created
                setTimeout(() => {
                    this.drawingTools.currentShape.setAttrs({
                        listening: true,
                        draggable: false // Will be enabled when select tool is active
                    });
                }, 100);
            }
        }
    },

    handleWheel(e) {
        // Allow pinch-to-zoom on mobile devices
        if (this.isTouchDevice()) {
            return;
        }

        if (this.zoomLocked) {
            return;
        }

        const pointer = this.stage.getPointerPosition();
        if (!pointer) {
            return;
        }

        e.evt.preventDefault();

        const oldScale = this.stage.scaleX();
        const direction = e.evt.deltaY > 0 ? 'out' : 'in';
        const newScale = CitranaZoom.computeNextScale(oldScale, direction, this.options.zoomStep);

        if (newScale === oldScale) {
            return;
        }

        this.chartTemplates?.applyZoomAtAnchor(oldScale, newScale, pointer);
    }
};
