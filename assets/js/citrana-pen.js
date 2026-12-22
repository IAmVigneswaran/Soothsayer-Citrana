/**
 * citrana-pen.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Pen tool — tapered freehand strokes, their pick rects, and select/drag/edit gestures
 */
const CitranaPen = (() => {
    /** Minimum px between sampled pen points when drawing slowly (more detail) */
    const PEN_MIN_POINT_DISTANCE = 2;
    /** Wider spacing on fast strokes — avoids dense jitter and keeps curves natural */
    const PEN_MIN_POINT_DISTANCE_FAST = 5;
    /** px/ms above which pen sampling uses the fast spacing */
    const PEN_SPEED_FAST_THRESHOLD = 0.85;
    /** Konva spline tension — 0 is straight segments; ~0.5–0.6 gives smooth marker curves */
    const PEN_TENSION = 0.55;
    const PEN_DEFAULT_STROKE_WIDTH = 4;
    /** Shared double-click window for pen edit gesture detectors (bbox click, stage click). */
    const PEN_EDIT_ACTIVATION_MS = 450;

    function getPenHitMinWidth() {
        return typeof CitranaDevice !== 'undefined' && CitranaDevice.isMobileUA() ? 28 : 18;
    }

    function isTaperedPen(shape) {
        return shape?.getAttr?.('penTaper') === true;
    }

    function getPenStrokeWidth(shape) {
        if (isTaperedPen(shape)) {
            return shape.getAttr('penBaseWidth') || PEN_DEFAULT_STROKE_WIDTH;
        }

        return shape?.strokeWidth?.() || PEN_DEFAULT_STROKE_WIDTH;
    }

    function getPenStrokeColor(shape) {
        if (isTaperedPen(shape)) {
            return shape.getAttr('penStrokeColor') || '#FF0000';
        }

        return shape?.stroke?.() || '#FF0000';
    }

    function smoothPenWidths(widths) {
        if (!widths || widths.length < 3) {
            return widths;
        }

        const smoothed = [widths[0]];
        for (let i = 1; i < widths.length - 1; i++) {
            smoothed.push(0.25 * widths[i - 1] + 0.5 * widths[i] + 0.25 * widths[i + 1]);
        }
        smoothed.push(widths[widths.length - 1]);
        return smoothed;
    }

    /**
     * Per-vertex width from stroke tips and drawing speed.
     * @param {number[]} flatPoints
     * @param {number[]} sampleTimes
     * @param {number} baseWidth
     * @returns {number[]}
     */
    function computePenTaperWidths(flatPoints, sampleTimes, baseWidth) {
        const count = flatPoints.length / 2;
        if (count < 2) {
            return [baseWidth];
        }

        if (count === 2) {
            const tip = Math.max(0.6, baseWidth * 0.45);
            return [tip, tip];
        }

        const minWidth = Math.max(0.45, baseWidth * 0.12);
        const widths = new Array(count);

        for (let i = 0; i < count; i++) {
            const t = i / (count - 1);
            const endFactor = Math.pow(Math.sin(Math.PI * t), 0.82);

            let velocityFactor = 1;
            if (i > 0) {
                const dx = flatPoints[i * 2] - flatPoints[i * 2 - 2];
                const dy = flatPoints[i * 2 + 1] - flatPoints[i * 2 - 1];
                const dist = Math.hypot(dx, dy);
                const dt = Math.max(8, (sampleTimes[i] ?? sampleTimes[sampleTimes.length - 1] ?? 0)
                    - (sampleTimes[i - 1] ?? 0));
                const speed = dist / dt;
                velocityFactor = Math.max(0.42, Math.min(1.12, 1.1 - speed * 0.42));
            }

            widths[i] = Math.max(minWidth, baseWidth * endFactor * velocityFactor);
        }

        return smoothPenWidths(widths);
    }

    function drawTaperedPenPath(context, points, widths, color) {
        if (!points || points.length < 4 || !widths?.length) {
            return;
        }

        context.save();
        context.strokeStyle = color;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.globalAlpha = 1;

        for (let i = 0; i < points.length - 2; i += 2) {
            const index = i / 2;
            const width = Math.max(0.35, (widths[index] + widths[index + 1]) / 2);
            context.lineWidth = width;
            context.beginPath();
            context.moveTo(points[i], points[i + 1]);
            context.lineTo(points[i + 2], points[i + 3]);
            context.stroke();
        }

        context.restore();
    }

    function configureTaperedPenShape(shape) {
        shape.sceneFunc((context, node) => {
            drawTaperedPenPath(
                context,
                node.getAttr('penTaperPoints'),
                node.getAttr('penTaperWidths'),
                node.getAttr('penStrokeColor') || '#FF0000'
            );
        });

        shape.hitFunc((context, node) => {
            const points = node.getAttr('penTaperPoints');
            const widths = node.getAttr('penTaperWidths');
            if (!points || points.length < 4 || !widths?.length) {
                return;
            }

            const hitPad = 4;
            const minHit = getPenHitMinWidth();
            context.lineCap = 'round';
            context.lineJoin = 'round';

            for (let i = 0; i < points.length - 2; i += 2) {
                const index = i / 2;
                const segmentWidth = Math.max(0.35, (widths[index] + widths[index + 1]) / 2);
                const width = Math.max(minHit, segmentWidth + hitPad);
                context.beginPath();
                context.lineWidth = width;
                context.moveTo(points[i], points[i + 1]);
                context.lineTo(points[i + 2], points[i + 3]);
                context.strokeShape(node);
            }
        });
    }

    function toLocalPenPoints(flatPoints, offsetX, offsetY) {
        const local = [];
        for (let i = 0; i < flatPoints.length; i += 2) {
            local.push(flatPoints[i] - offsetX, flatPoints[i + 1] - offsetY);
        }
        return local;
    }

    /**
     * Chaikin corner-cutting — one pass yields smoother, more natural curves.
     * @param {number[]} flatPoints
     * @returns {number[]}
     */
    function chaikinPenPoints(flatPoints) {
        if (!flatPoints || flatPoints.length < 8) {
            return flatPoints;
        }

        const next = [flatPoints[0], flatPoints[1]];

        for (let i = 0; i < flatPoints.length - 4; i += 2) {
            const x0 = flatPoints[i];
            const y0 = flatPoints[i + 1];
            const x1 = flatPoints[i + 2];
            const y1 = flatPoints[i + 3];
            next.push(
                0.75 * x0 + 0.25 * x1,
                0.75 * y0 + 0.25 * y1,
                0.25 * x0 + 0.75 * x1,
                0.25 * y0 + 0.75 * y1
            );
        }

        next.push(flatPoints[flatPoints.length - 2], flatPoints[flatPoints.length - 1]);
        return next;
    }

    /** Part of DrawingTools: these functions are added to it in citrana-drawing-tools.js. `this` is the DrawingTools. */
    const toolMethods = {
        startPen(pos) {
            this.penLastSampleTime = performance.now();

            const line = new Konva.Line({
                points: [pos.x, pos.y],
                stroke: '#FF0000',
                strokeWidth: PEN_DEFAULT_STROKE_WIDTH,
                lineCap: 'round',
                lineJoin: 'round',
                name: 'drawing-pen',
                opacity: 1,
                perfectDrawEnabled: false,
                listening: true,
                draggable: false, // Will be enabled when select tool is active
                tension: PEN_TENSION
            });
            line.setAttr('penSampleTimes', [this.penLastSampleTime]);

            // Create invisible bounding box for easier selection
            const boundingBox = this.createBoundingBox(line, 'pen');
            line.boundingBox = boundingBox;

            this.currentShape = line;
            this.applyDrawingHitTarget(line, 'pen');
            this.layer.add(line);
            this.layer.add(boundingBox);
            this.raiseDrawingsAboveChart();
            this.layer.batchDraw();
        },

        /**
         * True when a new pointer sample is too close to the last one to be worth keeping.
         * @param {{ x: number, y: number }} pos
         * @returns {boolean}
         */
        shouldSkipPenSample(pos) {
            const dist = this.getDistance(pos, this.lastPoint);
            const now = performance.now();
            const dt = Math.max(8, now - (this.penLastSampleTime || now));
            const speed = dist / dt;
            const penMinDistance = speed > PEN_SPEED_FAST_THRESHOLD
                ? PEN_MIN_POINT_DISTANCE_FAST
                : PEN_MIN_POINT_DISTANCE;

            if (dist < penMinDistance) {
                return true;
            }

            this.penLastSampleTime = now;
            return false;
        },

        updatePen(pos) {
            if (!this.currentShape) return;

            const points = this.currentShape.points();
            points.push(pos.x, pos.y);
            this.currentShape.points(points);

            const sampleTimes = this.currentShape.getAttr('penSampleTimes') || [];
            sampleTimes.push(performance.now());
            this.currentShape.setAttr('penSampleTimes', sampleTimes);

            // Update bounding box if it exists
            if (this.currentShape.boundingBox) {
                this.updateBoundingBox(this.currentShape.boundingBox, this.currentShape);
            }

            this.layer.batchDraw();
        },

        /**
         * Light 3-point moving average on pen points (endpoints unchanged).
         * @param {number[]} flatPoints
         * @returns {number[]}
         */
        smoothPenPoints(flatPoints) {
            if (!flatPoints || flatPoints.length < 8) {
                return flatPoints;
            }

            const smoothed = [flatPoints[0], flatPoints[1]];
            for (let i = 2; i < flatPoints.length - 2; i += 2) {
                const x0 = flatPoints[i - 2];
                const y0 = flatPoints[i - 1];
                const x1 = flatPoints[i];
                const y1 = flatPoints[i + 1];
                const x2 = flatPoints[i + 2];
                const y2 = flatPoints[i + 3];
                smoothed.push(
                    0.25 * x0 + 0.5 * x1 + 0.25 * x2,
                    0.25 * y0 + 0.5 * y1 + 0.25 * y2
                );
            }
            smoothed.push(flatPoints[flatPoints.length - 2], flatPoints[flatPoints.length - 1]);
            return smoothed;
        },

        /**
         * Finalise a pen stroke: smooth, taper width, and render as a custom shape.
         * @param {Konva.Line|Konva.Shape} line
         * @returns {Konva.Shape|Konva.Line}
         */
        finishPenStroke(line) {
            if (!line || typeof line.points !== 'function') {
                return line;
            }

            let points = this.smoothPenPoints(line.points());
            points = chaikinPenPoints(points);

            if (points.length < 4) {
                line.opacity(1);
                line.tension(PEN_TENSION);
                if (line.boundingBox) {
                    this.updateBoundingBox(line.boundingBox, line);
                }
                return line;
            }

            const sampleTimes = line.getAttr('penSampleTimes') || [];
            const baseWidth = line.strokeWidth() || PEN_DEFAULT_STROKE_WIDTH;
            const color = line.stroke();
            const widths = computePenTaperWidths(points, sampleTimes, baseWidth);

            return this.replaceWithTaperedPen(line, points, widths, color, baseWidth);
        },

        /**
         * @param {Konva.Line} line
         * @param {number[]} points
         * @param {number[]} widths
         * @param {string} color
         * @param {number} baseWidth
         * @returns {Konva.Shape}
         */
        replaceWithTaperedPen(line, points, widths, color, baseWidth) {
            const layer = this.layer;
            const zIndex = line.zIndex();
            const boundingBox = line.boundingBox;
            const offsetX = line.x();
            const offsetY = line.y();

            const shape = new Konva.Shape({
                name: 'drawing-pen',
                x: offsetX,
                y: offsetY,
                rotation: line.rotation(),
                scaleX: line.scaleX(),
                scaleY: line.scaleY(),
                draggable: line.draggable(),
                listening: line.listening(),
                opacity: 1,
                perfectDrawEnabled: false
            });

            shape.setAttr('penTaper', true);
            shape.setAttr('penTaperPoints', toLocalPenPoints(points, offsetX, offsetY));
            shape.setAttr('penTaperWidths', widths);
            shape.setAttr('penStrokeColor', color);
            shape.setAttr('penBaseWidth', baseWidth);
            configureTaperedPenShape(shape);

            layer.add(shape);
            shape.zIndex(zIndex);

            if (boundingBox) {
                boundingBox.actualShape = shape;
                shape.boundingBox = boundingBox;
                this.updateBoundingBox(boundingBox, shape);
                boundingBox.moveToTop();
            }

            line.destroy();
            return shape;
        },

        syncPenTaperWidth(shape, newBaseWidth) {
            if (!isTaperedPen(shape)) {
                return;
            }

            const oldBase = shape.getAttr('penBaseWidth') || PEN_DEFAULT_STROKE_WIDTH;
            if (!oldBase) {
                return;
            }

            const ratio = newBaseWidth / oldBase;
            const widths = shape.getAttr('penTaperWidths') || [];
            shape.setAttr('penBaseWidth', newBaseWidth);
            shape.setAttr('penTaperWidths', widths.map((width) => width * ratio));
            shape.getLayer()?.batchDraw();

            if (shape.boundingBox) {
                this.updateBoundingBox(shape.boundingBox, shape);
            }
        },

        /**
         * Layer-space bounds for tapered pen shapes (getClientRect is empty on custom Konva.Shape).
         * @param {Konva.Shape} shape
         * @returns {{ x: number, y: number, width: number, height: number }}
         */
        getTaperedPenBoundsInLayer(shape) {
            const points = shape.getAttr('penTaperPoints') || [];
            if (points.length < 4) {
                return shape.getClientRect({ relativeTo: this.layer });
            }

            const widths = shape.getAttr('penTaperWidths') || [];
            const ox = shape.x();
            const oy = shape.y();
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;

            for (let i = 0; i < points.length; i += 2) {
                const index = i / 2;
                const half = Math.max(2, ((widths[index] || 0) + (widths[index + 1] || widths[index] || 0)) / 2);
                const px = points[i] + ox;
                const py = points[i + 1] + oy;
                minX = Math.min(minX, px - half);
                minY = Math.min(minY, py - half);
                maxX = Math.max(maxX, px + half);
                maxY = Math.max(maxY, py + half);
            }

            return {
                x: minX,
                y: minY,
                width: Math.max(8, maxX - minX),
                height: Math.max(8, maxY - minY)
            };
        },

        syncPenSelectionPill(shape) {
            const pill = shape?._selectionPill;
            const parent = shape?.getParent();
            if (!pill || !parent || !isTaperedPen(shape)) {
                return;
            }

            pill.fillEnabled(false);

            const bounds = this.getTaperedPenBoundsInLayer(shape);
            const pad = (CitranaSelection?.getPadding?.() || 4) + this.getAnnotationSelectionExtraPadding(shape);

            pill.setAttrs({
                x: bounds.x - pad,
                y: bounds.y - pad,
                width: Math.max(8, bounds.width + pad * 2),
                height: Math.max(8, bounds.height + pad * 2),
                cornerRadius: 3
            });
            pill.moveToTop();
            shape.moveToTop();
            this.layer?.batchDraw();
        },

        /**
         * Track double-click / double-tap activation for pen edit (click-based detectors).
         * @param {number|string} shapeId
         * @param {number} [windowMs]
         * @returns {boolean} True when this event completes a double-activation.
         */
        trackPenEditActivation(shapeId, windowMs = PEN_EDIT_ACTIVATION_MS) {
            const now = Date.now();

            if (this._penEditActivation?.id === shapeId && now - this._penEditActivation.time < windowMs) {
                this._penEditActivation = null;
                return true;
            }

            this._penEditActivation = { id: shapeId, time: now };
            return false;
        },

        /**
         * True while waiting for a second click/tap to open pen edit (suppresses drag start).
         * @param {number|string} shapeId
         * @param {number} [windowMs]
         * @returns {boolean}
         */
        isPenEditActivationPending(shapeId, windowMs = PEN_EDIT_ACTIVATION_MS) {
            const activation = this._penEditActivation;
            if (!activation || activation.id !== shapeId) {
                return false;
            }

            return Date.now() - activation.time < windowMs;
        },

        /**
         * Single gesture entry for pen edit — all double-click/tap detectors funnel here.
         * @param {Konva.Node} shape
         * @param {Konva.KonvaEventObject} [evt]
         * @param {{ cancelPendingDrag?: () => void }} [options]
         */
        requestPenEdit(shape, evt, options = {}) {
            if (evt) {
                evt.cancelBubble = true;
            }

            options.cancelPendingDrag?.();

            const penShape = this.normalizeDrawingShape(shape);
            penShape?.stopDrag?.();
            this.editPenAnnotation(penShape, evt);
        },

        /**
         * Open pen style controls — same path as Canvas Items → Edit.
         * @param {Konva.Node} shape
         * @param {Konva.KonvaEventObject} [e]
         */
        editPenAnnotation(shape, e) {
            shape = this.normalizeDrawingShape(shape);
            if (!shape?.name?.()?.includes('drawing-pen')) {
                return;
            }

            const now = Date.now();
            if (this._penEditLast?.id === shape._id && now - this._penEditLast.time < 120) {
                return;
            }
            this._penEditLast = { id: shape._id, time: now };

            if (e) {
                e.cancelBubble = true;
            }

            this.clearControlPoints();
            shape.stopDrag?.();

            if (window.app?.currentTool !== 'select') {
                window.app?.setTool?.('select');
            }

            this.selectShape(shape);
            this.showEditUI(shape, 'pen');
            this.raiseDrawingsAboveChart();
        },

        /**
         * Select tool: double-click a pen stroke to open Edit UI (stage-level fallback).
         * @param {Konva.KonvaEventObject} e
         */
        handleSelectDoubleClick(e) {
            if (window.app?.currentTool !== 'select') {
                return;
            }

            const shape = this.resolveDrawingHitTarget(e);
            // Two quick drags also count as a Konva dblclick — those are moves, not edits
            if (shape?.name?.()?.includes('drawing-pen') && !shape.boundingBox?._wasDragged) {
                this.requestPenEdit(shape, e);
            }
        },

        /**
         * Manual double-click detection for pen strokes (Konva dblclick is unreliable).
         * @param {Konva.KonvaEventObject} e
         */
        handleSelectPenClick(e) {
            if (window.app?.currentTool !== 'select' || !e) {
                return;
            }

            const shape = this.resolveDrawingHitTarget(e) || this.selectedShape;
            if (!shape?.name?.()?.includes('drawing-pen')) {
                this._penEditActivation = null;
                return;
            }

            if (this.trackPenEditActivation(shape._id)) {
                this.requestPenEdit(shape, e);
            }
        },

        /**
         * Pen pick rect: click selects, double-click opens Edit UI. Dragging is shared
         * with arrows and lines — see bindPickRectDrag().
         * @param {Konva.Rect} boundingBox
         * @param {() => void} cancelPendingDrag
         */
        bindPenPickRectClick(boundingBox, cancelPendingDrag) {
            boundingBox.on('click', (evt) => {
                if (window.app?.currentTool !== 'select') {
                    return;
                }

                evt.cancelBubble = true;

                // finishPenStroke() swaps the drawn line for a tapered shape — always use the current one
                const penShape = boundingBox.actualShape;
                if (!penShape || boundingBox._wasDragged) {
                    return;
                }

                if (this.trackPenEditActivation(penShape._id)) {
                    this.requestPenEdit(penShape, evt, { cancelPendingDrag });
                    return;
                }

                this.selectShape(penShape);
            });
        },

        /**
         * Remove orphan pen pick rects and refresh links/sizes for tapered strokes.
         */
        repairPenPickRects() {
            if (!this.layer) {
                return;
            }

            this.layer.find((node) => {
                const name = node.name() || '';
                return name.startsWith('bounding-box-pen');
            }).forEach((box) => {
                const shape = box.actualShape;
                if (!shape?.getParent?.()) {
                    box.destroy();
                }
            });

            this.layer.find((node) => {
                const name = node.name() || '';
                return name.includes('drawing-pen');
            }).forEach((shape) => {
                if (shape.boundingBox && !shape.boundingBox.getParent()) {
                    shape.boundingBox = null;
                }

                if (shape.boundingBox) {
                    shape.boundingBox.actualShape = shape;
                    this.updateBoundingBox(shape.boundingBox, shape);
                }
            });
        }
    };

    return {
        isTaperedPen,
        configureTaperedPenShape,
        toolMethods
    };
})();
