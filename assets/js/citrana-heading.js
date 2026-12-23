/**
 * citrana-heading.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Heading tool — multi-line heading annotation and its inline editor
 */
const CitranaHeading = (() => {
    const DEFAULT_TEXT = 'Rashi Chart 1\nD1';

    /** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the DrawingTools. */
    const toolMethods = {
        startHeading(pos) {
            const heading = new Konva.Text({
                x: pos.x,
                y: pos.y,
                text: DEFAULT_TEXT,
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
            this.editUI?.hide();

            const initialText = heading.text();
            const { textarea, fit } = CitranaInlineEditor.open(heading, initialText);
            textarea.maxLength = 200;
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

                // An empty heading could not be seen or selected again
                const committedText = save ? (textarea.value.trim() || DEFAULT_TEXT) : initialText;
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
                fit();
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
