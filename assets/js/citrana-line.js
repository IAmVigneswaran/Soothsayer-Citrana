/**
 * citrana-line.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Line tool — straight two-point annotation
 */
const CitranaLine = (() => {
    /** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the DrawingTools. */
    const toolMethods = {
        startLine(pos) {
            const line = new Konva.Line({
                points: [pos.x, pos.y, pos.x, pos.y],
                stroke: '#FF0000',
                strokeWidth: 4,
                name: 'drawing-line',
                perfectDrawEnabled: true,
                listening: true,
                draggable: false // Will be enabled when select tool is active
            });

            // Create invisible bounding box for easier selection
            const boundingBox = this.createBoundingBox(line, 'line');
            line.boundingBox = boundingBox;

            line.on('click', () => {
                this.showEditUI(line, 'line');
            });

            this.currentShape = line;
            this.applyDrawingHitTarget(line, 'line');
            this.layer.add(line);
            this.layer.add(boundingBox);
            this.layer.batchDraw();
        },

        updateLine(pos) {
            if (!this.currentShape) return;

            const points = this.currentShape.points();
            points[2] = pos.x;
            points[3] = pos.y;
            this.currentShape.points(points);

            // Update bounding box if it exists
            if (this.currentShape.boundingBox) {
                this.updateBoundingBox(this.currentShape.boundingBox, this.currentShape);
            }

            this.layer.batchDraw();
        }
    };

    return {
        toolMethods
    };
})();
