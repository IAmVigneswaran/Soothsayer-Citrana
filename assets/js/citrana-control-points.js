/**
 * citrana-control-points.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Draggable start/end handles for arrow and line annotations
 */
const CitranaControlPoints = (() => {
    /** Part of DrawingTools: these functions are added to it in citrana-drawing-tools.js. `this` is the DrawingTools. */
    const toolMethods = {
        /**
         * Check if a shape supports control points
         * @param {KonvaObject} shape - The shape to check
         * @returns {boolean} True if shape supports control points
         */
        supportsControlPoints(shape) {
            if (!shape || !shape.name()) {
                return false;
            }

            const name = shape.name();
            if (name.includes('drawing-pen')) {
                return false;
            }

            return name.includes('drawing-arrow') || name.includes('drawing-line');
        },

        getControlPointBaseRadius() {
            return CitranaDevice.isMobileUA() ? 12 : 6;
        },

        /**
         * @param {Konva.Circle} circle
         * @param {'idle'|'hover'|'active'} state
         * @param {number} [baseRadius]
         */
        applyControlPointStyle(circle, state, baseRadius) {
            if (!circle) {
                return;
            }

            const radius = baseRadius ?? circle._cpBaseRadius ?? this.getControlPointBaseRadius();

            if (state === 'hover') {
                circle.fill('#000000');
                circle.stroke('#ffffff');
                circle.strokeWidth(2);
                circle.radius(radius * 1.2);
            } else if (state === 'active') {
                circle.fill('#000000');
                circle.stroke('#ffffff');
                circle.strokeWidth(2);
                circle.radius(radius * 1.15);
            } else {
                circle.fill('#ffffff');
                circle.stroke('#000000');
                circle.strokeWidth(2);
                circle.radius(radius);
            }
        },

        /**
         * @param {number} x
         * @param {number} y
         * @param {string} name
         * @param {number} baseRadius
         * @returns {Konva.Circle}
         */
        createControlPointCircle(x, y, name, baseRadius) {
            const circle = new Konva.Circle({
                x,
                y,
                radius: baseRadius,
                fill: '#ffffff',
                stroke: '#000000',
                strokeWidth: 2,
                name,
                listening: true,
                draggable: true,
                hitStrokeWidth: CitranaDevice.isMobileUA() ? 0 : 10
            });

            circle._cpBaseRadius = baseRadius;
            this.bindControlPointHover(circle);
            return circle;
        },

        /**
         * Desktop hover and drag feedback for arrow/line control points.
         * @param {Konva.Circle} circle
         */
        bindControlPointHover(circle) {
            const container = document.getElementById('canvas-container');
            const supportsHover = typeof window !== 'undefined' &&
                window.matchMedia('(hover: hover) and (pointer: fine)').matches;

            const resetToIdle = () => {
                this.applyControlPointStyle(circle, 'idle');
                this.restoreCanvasCursor();
                this.layer?.batchDraw();
            };

            const setActive = () => {
                this.applyControlPointStyle(circle, 'active');
                if (container) {
                    container.style.cursor = 'grabbing';
                }
                this.layer?.batchDraw();
            };

            if (supportsHover) {
                circle.on('mouseenter', () => {
                    if (this.isDraggingControlPoint) {
                        return;
                    }

                    this.applyControlPointStyle(circle, 'hover');
                    if (container) {
                        container.style.cursor = 'grab';
                    }
                    this.layer?.batchDraw();
                });

                circle.on('mouseleave', () => {
                    if (!this.isDraggingControlPoint) {
                        resetToIdle();
                    }
                });
            }

            circle.on('dragstart', setActive);
            circle.on('dragend', () => {
                requestAnimationFrame(() => {
                    const stage = circle.getStage();
                    const isPointerOver = () => {
                        const pointer = stage?.getPointerPosition();
                        return Boolean(pointer) && stage.getIntersection(pointer) === circle;
                    };

                    if (!supportsHover || !isPointerOver()) {
                        resetToIdle();
                        return;
                    }

                    this.applyControlPointStyle(circle, 'hover');
                    if (container) {
                        container.style.cursor = 'grab';
                    }
                    this.layer?.batchDraw();

                    // Konva forgets what the pointer is over during a drag, so it would not report
                    // it leaving. Check the next move here; after that, mouseleave works again.
                    stage.off('mousemove.handleLeave');
                    stage.on('mousemove.handleLeave', () => {
                        stage.off('mousemove.handleLeave');
                        if (!isPointerOver()) {
                            resetToIdle();
                        }
                    });
                });
            });
        },

        /**
         * Create control points for arrow or line shapes
         * @param {KonvaObject} shape - The shape to add control points to
         */
        createControlPoints(shape) {
            if (!shape || !shape.points) return;

            const points = CitranaArrow.isArrow(shape)
                ? CitranaArrow.getControlPoints(shape)
                : shape.points();
            if (points.length < 4) return;

            const cpRadius = this.getControlPointBaseRadius();

            // Clear existing control points
            this.clearControlPoints();

            // Create start control point
            this.controlPoints.startPoint = this.createControlPointCircle(
                points[0],
                points[1],
                'control-point-start',
                cpRadius
            );

            // Create end control point
            this.controlPoints.endPoint = this.createControlPointCircle(
                points[2],
                points[3],
                'control-point-end',
                cpRadius
            );

            // Add drag event handlers for start point
            this.controlPoints.startPoint.on('dragstart', () => {
                this.isDraggingControlPoint = true;
                this.draggedControlPoint = 'start';
                shape._cpDragStartPoints = CitranaArrow.isArrow(shape)
                    ? CitranaArrow.getAnchors(shape).slice()
                    : shape.points().slice();
            });

            this.controlPoints.startPoint.on('dragmove', () => {
                if (this.isDraggingControlPoint && this.selectedShape) {
                    // Get the control point position in stage coordinates
                    const controlX = this.controlPoints.startPoint.x();
                    const controlY = this.controlPoints.startPoint.y();

                    // Convert to shape's local coordinates
                    const shapeX = this.selectedShape.x();
                    const shapeY = this.selectedShape.y();
                    const scaleX = this.selectedShape.scaleX();
                    const scaleY = this.selectedShape.scaleY();

                    // Remove shape's position offset
                    let localX = controlX - shapeX;
                    let localY = controlY - shapeY;

                    // Apply inverse scale
                    localX = localX / scaleX;
                    localY = localY / scaleY;

                    // Update shape points
                    if (CitranaArrow.isArrow(this.selectedShape)) {
                        CitranaArrow.setAnchor(this.selectedShape, 'start', localX, localY);
                    } else {
                        const newPoints = this.selectedShape.points();
                        newPoints[0] = localX;
                        newPoints[1] = localY;
                        this.selectedShape.points(newPoints);
                    }

                    // Update bounding box if it exists
                    if (this.selectedShape.boundingBox) {
                        this.updateBoundingBox(this.selectedShape.boundingBox, this.selectedShape);
                    }

                    this.syncAnnotationSelectionPill();
                    this.layer.batchDraw();
                }
            });

            this.controlPoints.startPoint.on('dragend', () => {
                this.commitControlPointAdjust(shape);
            });

            // Add drag event handlers for end point
            this.controlPoints.endPoint.on('dragstart', () => {
                this.isDraggingControlPoint = true;
                this.draggedControlPoint = 'end';
                shape._cpDragStartPoints = CitranaArrow.isArrow(shape)
                    ? CitranaArrow.getAnchors(shape).slice()
                    : shape.points().slice();
            });

            this.controlPoints.endPoint.on('dragmove', () => {
                if (this.isDraggingControlPoint && this.selectedShape) {
                    // Get the control point position in stage coordinates
                    const controlX = this.controlPoints.endPoint.x();
                    const controlY = this.controlPoints.endPoint.y();

                    // Convert to shape's local coordinates
                    const shapeX = this.selectedShape.x();
                    const shapeY = this.selectedShape.y();
                    const scaleX = this.selectedShape.scaleX();
                    const scaleY = this.selectedShape.scaleY();

                    // Remove shape's position offset
                    let localX = controlX - shapeX;
                    let localY = controlY - shapeY;

                    // Apply inverse scale
                    localX = localX / scaleX;
                    localY = localY / scaleY;

                    // Update shape points
                    if (CitranaArrow.isArrow(this.selectedShape)) {
                        CitranaArrow.setAnchor(this.selectedShape, 'end', localX, localY);
                    } else {
                        const newPoints = this.selectedShape.points();
                        newPoints[2] = localX;
                        newPoints[3] = localY;
                        this.selectedShape.points(newPoints);
                    }

                    // Update bounding box if it exists
                    if (this.selectedShape.boundingBox) {
                        this.updateBoundingBox(this.selectedShape.boundingBox, this.selectedShape);
                    }

                    this.syncAnnotationSelectionPill();
                    this.layer.batchDraw();
                }
            });

            this.controlPoints.endPoint.on('dragend', () => {
                this.commitControlPointAdjust(shape);
            });

            // Add control points to layer
            this.updateControlPointsPosition(shape);
            this.layer.add(this.controlPoints.startPoint);
            this.layer.add(this.controlPoints.endPoint);
            this.syncBoundingBoxListening();
            this.layer.batchDraw();
        },

        /**
         * Clear control points
         */
        clearControlPoints() {
            if (this.controlPoints.startPoint) {
                this.controlPoints.startPoint.destroy();
                this.controlPoints.startPoint = null;
            }
            if (this.controlPoints.endPoint) {
                this.controlPoints.endPoint.destroy();
                this.controlPoints.endPoint = null;
            }
            this.isDraggingControlPoint = false;
            this.draggedControlPoint = null;
        },

        /**
         * Update control points position when shape is moved
         * @param {KonvaObject} shape - The shape to update control points for
         */
        updateControlPointsPosition(shape) {
            if (!shape || !shape.points || !this.controlPoints.startPoint || !this.controlPoints.endPoint) return;

            const points = CitranaArrow.isArrow(shape)
                ? CitranaArrow.getControlPoints(shape)
                : shape.points();
            if (points.length < 4) return;

            const shapeX = shape.x();
            const shapeY = shape.y();
            const scaleX = shape.scaleX();
            const scaleY = shape.scaleY();

            const startPoint = {
                x: points[0] * scaleX,
                y: points[1] * scaleY
            };

            const endPoint = {
                x: points[2] * scaleX,
                y: points[3] * scaleY
            };

            this.controlPoints.startPoint.x(shapeX + startPoint.x);
            this.controlPoints.startPoint.y(shapeY + startPoint.y);
            this.controlPoints.endPoint.x(shapeX + endPoint.x);
            this.controlPoints.endPoint.y(shapeY + endPoint.y);

            this.layer.batchDraw();
        },

        // Start per-frame sync for control points
        startControlPointSyncLoop(shape) {
            if (!shape || !this.supportsControlPoints(shape)) return;
            this.stopControlPointSyncLoop();
            const sync = () => {
                if (this.selectedShape === shape && this.controlPoints.startPoint && this.controlPoints.endPoint) {
                    if (!this.isDraggingControlPoint) {
                        this.updateControlPointsPosition(shape);
                    }
                    this.controlPointAnimationFrame = requestAnimationFrame(sync);
                }
            };
            this.controlPointAnimationFrame = requestAnimationFrame(sync);
        },

        // Stop per-frame sync
        stopControlPointSyncLoop() {
            if (this.controlPointAnimationFrame) {
                cancelAnimationFrame(this.controlPointAnimationFrame);
                this.controlPointAnimationFrame = null;
            }
        },

        /**
         * Keep arrow/line endpoint handles above invisible pick rects so they stay draggable.
         */
        raiseControlPointsAbovePickRects() {
            this.controlPoints.startPoint?.moveToTop();
            this.controlPoints.endPoint?.moveToTop();
        },

        pointsChanged(before, after) {
            if (!before || !after || before.length !== after.length) {
                return true;
            }
            return before.some((value, index) => value !== after[index]);
        },

        commitControlPointAdjust(shape) {
            this.isDraggingControlPoint = false;
            this.draggedControlPoint = null;

            const startPoints = shape?._cpDragStartPoints;
            const endPoints = CitranaArrow.isArrow(shape)
                ? CitranaArrow.getAnchors(shape).slice()
                : (shape?.points?.() ? shape.points().slice() : null);
            shape._cpDragStartPoints = null;

            if (startPoints && endPoints && this.pointsChanged(startPoints, endPoints)) {
                window.app?.recordHistory('Adjust drawing');
            }
        }
    };

    return {
        toolMethods
    };
})();
