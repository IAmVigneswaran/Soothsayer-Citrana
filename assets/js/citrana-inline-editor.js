/**
 * citrana-inline-editor.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Editing text in place — a text box that looks exactly like the text on the canvas, at any zoom
 */
const CitranaInlineEditor = (() => {
    /** iPhones zoom the whole page in when typing in anything smaller than this. */
    const MIN_TOUCH_FONT_SIZE = 16;
    /** Room for the cursor on both sides, so that it is never cut off. */
    const CURSOR_ROOM = 4;
    /** Room above and below, as a share of the font size. Letters can be taller than their line,
     *  and the box would cut them off or scroll. */
    const LETTER_ROOM = 0.4;

    /** Browsers place text in a text box on whole pixels, rounded up the screen. This evens it out. */
    const ROUNDING = 0.3;

    const context = document.createElement('canvas').getContext('2d');

    /**
     * The canvas centres a line on the middle of its letters, and a text box on the full height of
     * the font. How far up the text box has to move for the letters to be in the same place.
     */
    function getBaselineShift(node, fontSize) {
        context.font = `${node.fontStyle()} ${fontSize}px ${node.fontFamily()}`;
        context.textBaseline = 'middle';
        const aboveMiddle = context.measureText('H').actualBoundingBoxAscent;
        context.textBaseline = 'alphabetic';
        const { actualBoundingBoxAscent, fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('H');
        return (fontBoundingBoxAscent - fontBoundingBoxDescent) / 2 - (actualBoundingBoxAscent - aboveMiddle);
    }

    /**
     * Put the text box exactly over a text and make it look the same.
     * @param {HTMLTextAreaElement} textarea
     * @param {Konva.Text} node
     */
    function fit(textarea, node) {
        const stage = node.getStage();
        if (!stage) {
            return;
        }
        const fontSize = node.fontSize() * node.getAbsoluteScale().x;
        // Small text on a touch device: keep the size that iPhones accept, and shrink the picture
        const cssFontSize = CitranaDevice.isTouchDevice() ? Math.max(MIN_TOUCH_FONT_SIZE, fontSize) : fontSize;
        const shrink = fontSize / cssFontSize;
        const unit = cssFontSize / node.fontSize();
        const fontStyle = node.fontStyle() || '';

        const lineHeight = node.fontSize() * node.lineHeight();
        const contentHeight = Math.max(1, node.textArr.length) * lineHeight + node.padding() * 2;
        const isTopAligned = node.verticalAlign() === 'top';
        const above = isTopAligned ? 0 : (node.height() - contentHeight) * (node.verticalAlign() === 'middle' ? 0.5 : 1);
        const letterRoom = cssFontSize * LETTER_ROOM;
        const place = node.getAbsoluteTransform().point({ x: 0, y: above });
        const stageBox = stage.container().getBoundingClientRect();

        Object.assign(textarea.style, {
            left: `${stageBox.left + place.x - CURSOR_ROOM * shrink}px`,
            top: `${stageBox.top + place.y - getBaselineShift(node, fontSize) - letterRoom * shrink + ROUNDING}px`,
            width: `${node.width() * unit + CURSOR_ROOM * 2}px`,
            height: `${contentHeight * unit + letterRoom * 2}px`,
            padding: `${node.padding() * unit + letterRoom}px ${node.padding() * unit + CURSOR_ROOM}px`,
            transform: shrink === 1 ? '' : `scale(${shrink})`,
            fontSize: `${cssFontSize}px`,
            lineHeight: `${lineHeight * unit}px`,
            letterSpacing: `${node.letterSpacing() * unit}px`,
            fontFamily: node.fontFamily(),
            fontWeight: fontStyle.includes('bold') ? 'bold' : 'normal',
            fontStyle: fontStyle.includes('italic') ? 'italic' : 'normal',
            textAlign: node.align(),
            // Text of its own width never wraps; text in a fixed width does, as on the canvas
            whiteSpace: node.attrs.width === undefined || node.attrs.width === 'auto' ? 'pre' : 'pre-wrap',
            color: node.fill()
        });
    }

    /**
     * Open a text box over a text. Call `fit()` after every change to the text.
     * @param {Konva.Text} node
     * @param {string} value - what it says at first
     * @returns {{ textarea: HTMLTextAreaElement, fit: () => void }}
     */
    function open(node, value) {
        document.querySelector('.konva-textarea')?.remove();
        const textarea = document.createElement('textarea');
        textarea.className = 'konva-textarea';
        textarea.value = value;
        document.body.appendChild(textarea);

        const stage = node.getStage();
        const events = 'xChange.inlineEditor yChange.inlineEditor scaleXChange.inlineEditor scaleYChange.inlineEditor';
        const fitNow = () => {
            if (textarea.isConnected) {
                fit(textarea, node);
            } else {
                stage.off(events);
            }
        };
        // Konva reports a move before all of it is done, so look again once it is
        const fitSoon = () => requestAnimationFrame(fitNow);
        // Follows the canvas when it is zoomed or moved while editing
        stage.off(events);
        stage.on(events, fitSoon);
        fitNow();
        return { textarea, fit: fitNow };
    }

    return { open };
})();
