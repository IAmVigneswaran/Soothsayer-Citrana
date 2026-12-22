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

        citranaDebug('=== Starting export process ===');
        this.isExporting = true;
        this.showExportProgress();

        const performExport = () => {
            const chartOnly = this.options.saveChartOnly === true && this.chartTemplates?.hasActiveChart();
            let savedView = null;
            let selectedShape = null;

            try {
                this.updateExportProgress(50, chartOnly
                    ? 'Generating chart image...'
                    : 'Generating high-resolution image...');

                if (chartOnly) {
                    savedView = {
                        scaleX: this.stage.scaleX(),
                        scaleY: this.stage.scaleY(),
                        x: this.stage.x(),
                        y: this.stage.y()
                    };
                    selectedShape = this.drawingTools?.selectedShape ?? null;
                    this.drawingTools?.clearControlPoints();
                    this.chartTemplates.zoomToFit();
                }

                const crop = chartOnly ? this.chartTemplates.getExportCropRect() : null;
                if (chartOnly && !crop) {
                    throw new Error('Could not determine chart bounds for export');
                }

                const stageWidth = this.stage.width();
                const stageHeight = this.stage.height();
                let bgRect = null;

                if (!chartOnly && this.exportWithWhiteBg) {
                    bgRect = new Konva.Rect({
                        x: 0,
                        y: 0,
                        width: stageWidth,
                        height: stageHeight,
                        fill: 'white',
                        listening: false,
                        name: 'export-bg-rect'
                    });
                    this.layer.add(bgRect);
                    bgRect.moveToBottom();
                    this.layer.batchDraw();
                }

                this.stage.batchDraw();

                const exportConfig = {
                    pixelRatio: 2,
                    mimeType: 'image/png'
                };
                if (chartOnly && crop) {
                    exportConfig.x = Math.floor(crop.x);
                    exportConfig.y = Math.floor(crop.y);
                    exportConfig.width = Math.ceil(crop.width);
                    exportConfig.height = Math.ceil(crop.height);
                }

                CitranaAspects.restForExport();
                // A picture shows the work, not what happens to be selected
                const selectionMarks = this.layer.find((node) => node.visible()
                    && [CitranaSelection.PILL_NAME, 'control-point-start', 'control-point-end'].includes(node.name()));
                let dataURL;
                try {
                    selectionMarks.forEach((node) => node.hide());
                    dataURL = this.stage.toDataURL(exportConfig);
                } finally {
                    selectionMarks.forEach((node) => node.show());
                }

                if (bgRect) {
                    bgRect.destroy();
                    this.layer.batchDraw();
                }

                if (savedView) {
                    this.stage.scale({ x: savedView.scaleX, y: savedView.scaleY });
                    this.stage.position({ x: savedView.x, y: savedView.y });
                    this.stage.batchDraw();
                    this.updateZoomLevel();
                    if (selectedShape && this.drawingTools?.supportsControlPoints(selectedShape)) {
                        this.drawingTools.createControlPoints(selectedShape);
                    }
                }

                this.updateExportProgress(chartOnly ? 85 : 80, chartOnly
                    ? 'Preparing download...'
                    : 'Adding padding and watermark...');

                this.finalizeExportImage(dataURL, { chartOnly, fileName });
            } catch (error) {
                console.error('Error exporting chart:', error);
                if (savedView) {
                    this.stage.scale({ x: savedView.scaleX, y: savedView.scaleY });
                    this.stage.position({ x: savedView.x, y: savedView.y });
                    this.stage.batchDraw();
                    this.updateZoomLevel();
                    if (selectedShape && this.drawingTools?.supportsControlPoints(selectedShape)) {
                        this.drawingTools.createControlPoints(selectedShape);
                    }
                }
                this.updateExportProgress(0, 'Export failed. Please try again.');
                setTimeout(() => {
                    this.hideExportProgress();
                    this.isExporting = false;
                    this._lastDownloadedFile = null;
                }, 1000);
            }
        };

        requestAnimationFrame(performExport);
    },

    finalizeExportImage(dataURL, { chartOnly = false, fileName } = {}) {
        const img = new window.Image();
        img.onload = () => {
            try {
                this.updateExportProgress(90, 'Creating final image...');

                const padding = chartOnly ? 0 : 100;
                const paddedWidth = img.width + padding * 2;
                const paddedHeight = img.height + padding * 2;
                const offscreen = document.createElement('canvas');
                offscreen.width = paddedWidth;
                offscreen.height = paddedHeight;
                const ctx = offscreen.getContext('2d');

                const useWhiteBg = chartOnly ? false : this.exportWithWhiteBg;

                if (useWhiteBg) {
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, paddedWidth, paddedHeight);
                } else {
                    ctx.clearRect(0, 0, paddedWidth, paddedHeight);
                }

                ctx.drawImage(img, padding, padding);

                if (!chartOnly) {
                    ctx.font = '24px sans-serif';
                    ctx.fillStyle = '#888';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'bottom';
                    const watermark = 'Generated using Citrana - https://citrana.soothsayer.life/';
                    ctx.fillText(watermark, paddedWidth / 2, paddedHeight - 30);
                }

                this.updateExportProgress(95, 'Preparing download...');

                const finalDataURL = offscreen.toDataURL('image/png');
                const normalized = CitranaSession?.normalizeDownloadFileName?.(fileName, '.png');
                const resolvedFileName = normalized?.ok
                    ? normalized.fileName
                    : this.buildChartExportFileName();

                this.downloadFile(finalDataURL, resolvedFileName);
                this.updateExportProgress(100, 'Export completed successfully!');

                setTimeout(() => {
                    this.hideExportProgress();
                    this.isExporting = false;
                    this._lastDownloadedFile = null;
                    citranaDebug(`Chart exported successfully as: ${resolvedFileName}`);
                }, 300);
            } catch (error) {
                console.error('Error processing export:', error);
                this.updateExportProgress(0, 'Export failed. Please try again.');
                setTimeout(() => {
                    this.hideExportProgress();
                    this.isExporting = false;
                    this._lastDownloadedFile = null;
                }, 1000);
            }
        };

        img.onerror = () => {
            console.error('Error loading image for export');
            this.updateExportProgress(0, 'Export failed. Please try again.');
            setTimeout(() => {
                this.hideExportProgress();
                this.isExporting = false;
                this._lastDownloadedFile = null;
            }, 1000);
        };

        img.src = dataURL;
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
        // Chrome-specific fix: Use a more robust download method
        citranaDebug('Starting download for:', filename);

        // Prevent multiple downloads of the same file
        if (this._lastDownloadedFile === filename) {
            citranaDebug('File already downloaded, skipping duplicate:', filename);
            return;
        }
        this._lastDownloadedFile = filename;

        // Detect Chrome/Brave
        const isChrome = /Chrome/.test(navigator.userAgent) && /Google Inc/.test(navigator.vendor);
        const isBrave = navigator.brave && navigator.brave.isBrave();

        if (isChrome || isBrave) {
            // Chrome/Brave specific method: Use blob with proper cleanup
            citranaDebug('Using Chrome/Brave specific download method');

            // Convert dataURL to blob
            const byteString = atob(dataURL.split(',')[1]);
            const mimeString = dataURL.split(',')[0].split(':')[1].split(';')[0];
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);

            for (let i = 0; i < byteString.length; i++) {
                ia[i] = byteString.charCodeAt(i);
            }

            const blob = new Blob([ab], {
                type: mimeString
            });
            const url = window.URL.createObjectURL(blob);

            // Chrome/Brave specific: Use a more robust approach
            // Create download link with unique ID to prevent conflicts
            const linkId = 'download-link-' + Date.now();
            const link = document.createElement('a');
            link.id = linkId;
            link.href = url;
            link.download = filename;
            link.style.display = 'none';
            link.style.position = 'absolute';
            link.style.left = '-9999px';
            link.style.top = '-9999px';
            link.style.zIndex = '-9999';

            // Add to DOM
            document.body.appendChild(link);

            // Chrome/Brave specific: Use a more reliable click method
            const triggerDownload = () => {
                try {
                    // Try the standard click method first
                    link.click();
                    citranaDebug('Standard click triggered for Chrome/Brave');
                } catch (clickError) {
                    console.error('Standard click failed, trying alternative:', clickError);

                    // Alternative: Create a mouse event
                    const clickEvent = new MouseEvent('click', {
                        view: window,
                        bubbles: true,
                        cancelable: true
                    });
                    link.dispatchEvent(clickEvent);
                    citranaDebug('Mouse event triggered for Chrome/Brave');
                }

                // Cleanup after a shorter delay for Chrome/Brave
                setTimeout(() => {
                    const linkElement = document.getElementById(linkId);
                    if (linkElement) {
                        document.body.removeChild(linkElement);
                    }
                    window.URL.revokeObjectURL(url);
                    citranaDebug('Chrome/Brave download completed for:', filename);
                }, 200); // Reduced from 500ms to 200ms
            };

            // Use a shorter delay for Chrome/Brave to ensure DOM is ready
            setTimeout(triggerDownload, 10); // Reduced from 50ms to 10ms

        } else {
            // Standard method for other browsers
            citranaDebug('Using standard download method');

            try {
                const link = document.createElement('a');
                link.download = filename;
                link.href = dataURL;
                link.style.display = 'none';

                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);

                citranaDebug('Standard download completed for:', filename);

            } catch (error) {
                console.error('Standard download failed, trying blob method:', error);

                // Fallback to blob method
                try {
                    const response = fetch(dataURL);
                    response.then(res => res.blob()).then(blob => {
                        const url = window.URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.download = filename;
                        link.style.display = 'none';
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        window.URL.revokeObjectURL(url);
                        citranaDebug('Blob download completed for:', filename);
                    });
                } catch (blobError) {
                    console.error('All download methods failed:', blobError);

                    // Last resort: Open in new window
                    const newWindow = window.open(dataURL, '_blank');
                    if (newWindow) {
                        citranaDebug('Opened image in new window as last resort');
                    }
                }
            }
        }
    }
};
