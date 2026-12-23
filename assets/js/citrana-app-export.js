/**
 * citrana-app-export.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * PNG export — drawing the picture, watermark, progress, and download
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppExport = {
    buildChartExportFileName(date = new Date()) {
        const timestamp = typeof CitranaSession?.formatTimestamp === 'function'
            ? CitranaSession.formatTimestamp(date)
            : date.toISOString().replace(/[:.]/g, '-');
        return `citrana-chart-${timestamp}.png`;
    },

    exportChart() {
        if (this.isExporting || this.isSessionBusy) {
            citranaDebug('Export already in progress, ignoring duplicate request');
            return;
        }

        this.showSaveAsDialog({
            title: 'Export PNG',
            message: 'Choose a file name for your chart image.',
            defaultFileName: this.buildChartExportFileName(),
            requiredExtension: '.png',
            onSave: (fileName) => this.runExportChart(fileName)
        });
    },

    runExportChart(fileName) {
        if (this.isExporting || this.isSessionBusy) {
            citranaDebug('Export already in progress, ignoring duplicate request');
            return;
        }

        this.isExporting = true;
        this.showExportProgress();
        requestAnimationFrame(() => {
            try {
                const chartOnly = this.options.saveChartOnly === true && this.chartTemplates?.hasActiveChart();
                this.updateExportProgress(50, chartOnly ? 'Generating chart image...' : 'Generating high-resolution image...');
                const dataURL = chartOnly ? this.captureChartOnly() : this.captureCanvas();
                this.updateExportProgress(chartOnly ? 85 : 80, chartOnly
                    ? 'Preparing download...'
                    : 'Adding padding and watermark...');
                this.finalizeExportImage(dataURL, { chartOnly, fileName });
            } catch (error) {
                console.error('Error exporting chart:', error);
                this.failExport();
            }
        });
    },

    /** Say that it failed, and allow another try. */
    failExport() {
        this.updateExportProgress(0, 'Export failed. Please try again.');
        this.endExport(1000);
    },

    endExport(delay) {
        setTimeout(() => {
            this.hideExportProgress();
            this.isExporting = false;
            this._lastDownloadedFile = null;
        }, delay);
    },

    /** A picture of everything on the screen. @returns {string} data URL */
    captureCanvas() {
        let background = null;
        if (this.exportWithWhiteBg) {
            background = new Konva.Rect({
                x: 0,
                y: 0,
                width: this.stage.width(),
                height: this.stage.height(),
                fill: 'white',
                listening: false,
                name: 'export-bg-rect'
            });
            this.layer.add(background);
            background.moveToBottom();
        }
        try {
            return this.captureStage();
        } finally {
            background?.destroy();
            this.layer.batchDraw();
        }
    },

    /** A picture of the chart alone, whatever the zoom is now. @returns {string} data URL */
    captureChartOnly() {
        const { stage, drawingTools } = this;
        const view = { scale: stage.scale(), position: stage.position() };
        const selectedShape = drawingTools?.selectedShape ?? null;
        drawingTools?.clearControlPoints();
        try {
            this.chartTemplates.zoomToFit();
            const crop = this.chartTemplates.getExportCropRect();
            if (!crop) {
                throw new Error('Could not determine chart bounds for export');
            }
            return this.captureStage({
                x: Math.floor(crop.x),
                y: Math.floor(crop.y),
                width: Math.ceil(crop.width),
                height: Math.ceil(crop.height)
            });
        } finally {
            stage.scale(view.scale);
            stage.position(view.position);
            stage.batchDraw();
            this.updateZoomLevel();
            if (selectedShape && drawingTools.supportsControlPoints(selectedShape)) {
                drawingTools.createControlPoints(selectedShape);
            }
        }
    },

    /** @param {object} [area] - part of the screen; all of it when missing */
    captureStage(area = {}) {
        CitranaAspects.restForExport();
        // A picture shows the work, not what happens to be selected
        const selectionMarks = this.layer.find((node) => node.visible()
            && [CitranaSelection.PILL_NAME, 'control-point-start', 'control-point-end'].includes(node.name()));
        try {
            selectionMarks.forEach((node) => node.hide());
            return this.stage.toDataURL({ pixelRatio: 2, mimeType: 'image/png', ...area });
        } finally {
            selectionMarks.forEach((node) => node.show());
        }
    },

    finalizeExportImage(dataURL, { chartOnly = false, fileName } = {}) {
        const image = new window.Image();
        image.onload = () => {
            try {
                this.updateExportProgress(90, 'Creating final image...');
                const picture = this.addBorderAndWatermark(image, chartOnly);
                this.updateExportProgress(95, 'Preparing download...');

                const normalized = CitranaSession.normalizeDownloadFileName(fileName, '.png');
                this.downloadFile(picture, normalized.ok ? normalized.fileName : this.buildChartExportFileName());
                this.updateExportProgress(100, 'Export completed successfully!');
                this.endExport(300);
            } catch (error) {
                console.error('Error processing export:', error);
                this.failExport();
            }
        };
        image.onerror = () => {
            console.error('Error loading image for export');
            this.failExport();
        };
        image.src = dataURL;
    },

    /** Space around the picture and a line of text below it. A picture of the chart alone has neither. */
    addBorderAndWatermark(image, chartOnly) {
        const padding = chartOnly ? 0 : 100;
        const canvas = document.createElement('canvas');
        canvas.width = image.width + padding * 2;
        canvas.height = image.height + padding * 2;
        const context = canvas.getContext('2d');
        if (!chartOnly && this.exportWithWhiteBg) {
            context.fillStyle = 'white';
            context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.drawImage(image, padding, padding);
        if (!chartOnly) {
            context.font = '24px sans-serif';
            context.fillStyle = '#888';
            context.textAlign = 'center';
            context.textBaseline = 'bottom';
            context.fillText('Generated using Citrana - https://citrana.soothsayer.life/', canvas.width / 2, canvas.height - 30);
        }
        return canvas.toDataURL('image/png');
    },

    showExportProgress() {
        this.showProgressModal('Exporting Chart', 'Preparing chart for export...');
    },

    updateExportProgress(percentage, message) {
        this.updateProgressModal(percentage, message);
    },

    hideExportProgress() {
        this.hideProgressModal();
    },

    downloadFile(dataURL, filename) {
        if (this._lastDownloadedFile === filename) {
            citranaDebug('File already downloaded, skipping duplicate:', filename);
            return;
        }
        this._lastDownloadedFile = filename;

        const link = document.createElement('a');
        link.download = filename;
        link.style.display = 'none';
        document.body.appendChild(link);

        // Chrome and Brave limit the length of an address, so large pictures need a blob
        const isChrome = /Chrome/.test(navigator.userAgent) && /Google Inc/.test(navigator.vendor);
        if (!isChrome && !navigator.brave) {
            link.href = dataURL;
            link.click();
            link.remove();
            return;
        }

        link.href = window.URL.createObjectURL(this.dataURLToBlob(dataURL));
        setTimeout(() => {
            link.click();
            // The browser needs the address for a moment longer
            setTimeout(() => {
                window.URL.revokeObjectURL(link.href);
                link.remove();
            }, 200);
        }, 10);
    },

    dataURLToBlob(dataURL) {
        const [header, content] = dataURL.split(',');
        const characters = atob(content);
        const bytes = new Uint8Array(characters.length);
        for (let i = 0; i < characters.length; i += 1) {
            bytes[i] = characters.charCodeAt(i);
        }
        return new Blob([bytes], { type: header.split(':')[1].split(';')[0] });
    }
};
