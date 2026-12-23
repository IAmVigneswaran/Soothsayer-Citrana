/**
 * citrana-text.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Text tool — text annotation and its inline editor
 */
const CitranaText = (() => {
    /** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the DrawingTools. */
    const toolMethods = {
        startText(pos) {
            const text = new Konva.Text({
                x: pos.x,
                y: pos.y,
                text: 'Double-click to edit',
                fontSize: 16,
                fontFamily: 'Arial, sans-serif',
                fontWeight: 400,
                fontStyle: 'normal',
                fill: '#000000',
                draggable: true,
                name: 'drawing-text',
                listening: true,
                padding: 4
            });

            this.currentShape = text;
            this.layer.add(text);
            this.layer.batchDraw();

            // Make text editable immediately and on double-click
            this.makeTextEditable(text);
            this.makeShapeSelectable(text);

            // Add click handler for Edit UI
            text.on('click', (e) => {
                // Prevent event bubbling
                e.cancelBubble = true;

                // Show Edit UI (always show Edit UI on click)
                this.showEditUI(text, 'text');
            });

            // Add double-tap support for mobile Edit UI
            this.addDoubleTapSupport(text, 'text');
        },

        makeTextEditable(text) {
            // Double-click to edit (desktop)
            text.on('dblclick', () => {
                this.editText(text);
            });

            // Double-tap to edit (mobile)
            let lastTap = 0;
            let tapCount = 0;
            let tapTimer = null;

            text.on('tap', (e) => {
                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;

                if (tapLength < 500 && tapLength > 0) {
                    // Double tap detected
                    tapCount++;
                    if (tapCount === 2) {
                        clearTimeout(tapTimer);
                        tapCount = 0;
                        this.editText(text);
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
            });
        },

        editText(text) {
            this.editUI?.hide();

            const initialText = text.text();
            const { textarea, fit } = CitranaInlineEditor.open(
                text, initialText === 'Double-click to edit' ? '' : initialText
            );
            this.focusInlineTextarea(textarea);

            this.detachAnnotationSelectionPill(text);

            // Disable dragging while editing and hide the original text
            text.setAttrs({
                draggable: false,
                visible: false // Hide the original text while editing
            });

            let finished = false;

            const finishEditing = (save = true) => {
                if (finished) {
                    return;
                }
                finished = true;

                const committedText = save ?
                    (textarea.value.trim() || 'Double-click to edit') :
                    initialText;
                text.text(committedText);

                textarea.remove();
                text.setAttrs({
                    draggable: true,
                    visible: true
                });
                this.layer.batchDraw();

                if (this.selectedShape === text) {
                    this.attachAnnotationSelectionPill(text);
                }

                if (save && committedText !== initialText) {
                    window.app?.recordHistory('Edit text');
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
                text.text(textarea.value || 'Double-click to edit');
                fit();
                this.layer.batchDraw();
            };

            textarea.addEventListener('blur', handleBlur);
            textarea.addEventListener('input', handleLivePreview);
            document.addEventListener('keydown', handleKeyDown);

            setTimeout(() => {
                document.addEventListener('click', handleOutsideClick);
            }, 100);
        }
    };

    return {
        toolMethods
    };
})();
