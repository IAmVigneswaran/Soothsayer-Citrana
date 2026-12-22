/**
 * citrana-heading.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Heading tool — multi-line heading annotation and its inline editor
 */
const CitranaHeading = (() => {
    /** Methods mixed into DrawingTools.prototype — `this` is the DrawingTools instance. */
    const toolMethods = {
        startHeading(pos) {
            const heading = new Konva.Text({
                x: pos.x,
                y: pos.y,
                text: 'Rashi Chart 1\nD1',
                fontSize: 18,
                fontFamily: 'Arial Black, Arial, sans-serif',
                fontWeight: 'bold',
                fill: '#000000',
                draggable: true,
                name: 'drawing-heading',
                align: 'center',
                verticalAlign: 'middle',
                listening: true,
                padding: 4
            });
            this.currentShape = heading;
            this.layer.add(heading);
            this.layer.batchDraw();
            // Make heading editable on click/double-tap
            this.makeHeadingEditable(heading);
            this.makeShapeSelectable(heading);
            // Auto-switch to select tool after creating heading
            setTimeout(() => {
                if (window.app) {
                    window.app.setTool('select');
                }
            }, 100);
        },

        makeHeadingEditable(heading) {
            // Double-click to edit (desktop)
            heading.on('dblclick', () => {
                this.editHeading(heading);
            });
            // Double-tap to edit (mobile)
            let lastTap = 0;
            let tapCount = 0;
            let tapTimer = null;
            heading.on('tap', (e) => {
                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;
                if (tapLength < 500 && tapLength > 0) {
                    tapCount++;
                    if (tapCount === 2) {
                        clearTimeout(tapTimer);
                        tapCount = 0;
                        this.editHeading(heading);
                    }
                } else {
                    tapCount = 1;
                }
                lastTap = currentTime;
                if (tapTimer) clearTimeout(tapTimer);
                tapTimer = setTimeout(() => {
                    tapCount = 0;
                }, 500);
            });
            // Show Edit UI on click (desktop)
            heading.on('click', (e) => {
                e.cancelBubble = true;
                this.showEditUI(heading, 'heading');
            });
        },

        /**
         * Inline heading editor (double-click / double-tap). Supports multiple lines (Shift+Enter).
         * @param {Konva.Text} heading
         */
        editHeading(heading) {
            // Prevent multiple textareas
            const existingTextarea = document.querySelector('.konva-textarea');
            if (existingTextarea) {
                existingTextarea.remove();
            }

            this.editUI?.hide();

            // Get the absolute position of the heading
            const textPosition = heading.absolutePosition();
            const stageBox = this.stage.container().getBoundingClientRect();
            // Calculate position relative to viewport
            const areaPosition = {
                x: stageBox.left + textPosition.x,
                y: stageBox.top + textPosition.y
            };
            // Create textarea
            const textarea = document.createElement('textarea');
            textarea.className = 'konva-textarea';
            document.body.appendChild(textarea);
            const initialText = heading.text();
            textarea.value = initialText;
            // Style the textarea
            textarea.style.position = 'absolute';
            textarea.style.top = areaPosition.y + 'px';
            textarea.style.left = areaPosition.x + 'px';
            textarea.style.width = Math.max(150, heading.width()) + 'px';
            // Apply canvas scale to font size and height for editing precision
            const scale = this.stage.scaleX();
            const scaledFontSize = heading.fontSize() * scale;
            textarea.style.fontSize = '16px'; // Prevent mobile zoom
            textarea.style.lineHeight = scaledFontSize + 'px';
            textarea.style.minHeight = (scaledFontSize + 8) + 'px';
            textarea.style.fontFamily = heading.fontFamily();
            textarea.style.color = heading.fill();
            textarea.style.fontWeight = 'bold';
            textarea.style.textAlign = heading.align();
            textarea.style.border = 'none';
            textarea.style.borderRadius = '0px';
            textarea.style.padding = '0px';
            textarea.style.margin = '0px';
            textarea.style.background = 'transparent';
            textarea.style.outline = 'none';
            textarea.style.resize = 'none';
            textarea.style.zIndex = '10000';
            textarea.style.boxShadow = 'none';
            textarea.style.transform = '';
            textarea.style.transformOrigin = '';
            textarea.style.touchAction = 'manipulation';
            textarea.style.WebkitTouchAction = 'manipulation';
            textarea.maxLength = 200;
            this.syncInlineTextareaHeight(textarea, scaledFontSize + 8);
            this.focusInlineTextarea(textarea);
            this.detachAnnotationSelectionPill(heading);

            // Disable dragging while editing and hide the original heading
            heading.setAttrs({
                draggable: false,
                visible: false
            });
            let finished = false;

            const finishEditing = (save = true) => {
                if (finished) {
                    return;
                }
                finished = true;

                const committedText = save ? textarea.value.trim() : initialText;
                heading.text(committedText);

                textarea.remove();
                heading.setAttrs({
                    draggable: true,
                    visible: true
                });
                this.layer.batchDraw();

                if (this.selectedShape === heading) {
                    this.attachAnnotationSelectionPill(heading);
                }

                if (save && committedText !== initialText) {
                    window.app?.recordHistory('Edit heading');
                }

                textarea.removeEventListener('blur', handleBlur);
                textarea.removeEventListener('input', handleLivePreview);
                document.removeEventListener('click', handleOutsideClick);
                document.removeEventListener('keydown', handleKeyDown);
            };

            const handleKeyDown = (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    finishEditing(true);
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    finishEditing(false);
                }
            };

            const handleOutsideClick = (e) => {
                if (e.target !== textarea) {
                    finishEditing(true);
                }
            };

            const handleBlur = () => finishEditing(true);

            const handleLivePreview = () => {
                heading.text(textarea.value);
                textarea.style.width = Math.max(150, heading.width()) + 'px';
                this.syncInlineTextareaHeight(textarea, scaledFontSize + 8);
                this.layer.batchDraw();
            };

            textarea.addEventListener('blur', handleBlur);
            document.addEventListener('keydown', handleKeyDown);
            setTimeout(() => {
                document.addEventListener('click', handleOutsideClick);
            }, 100);
            textarea.addEventListener('input', handleLivePreview);
        }
    };

    return {
        toolMethods
    };
})();
