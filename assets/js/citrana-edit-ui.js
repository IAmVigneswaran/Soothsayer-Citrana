/**
 * citrana-edit-ui.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana 
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Provides context-sensitive editing controls for different drawing tools and elements
 */
class EditUI {
    constructor() {
        this.currentElement = null;
        this.currentTool = null;
        this.isVisible = false;
        this.onDelete = null; // Callback for delete action
        this._sessionDirty = false;
        this._skipHistoryOnHide = false;
        /** Stable Konva target for the open edit session (survives brief currentElement clears). */
        this._editSessionTarget = null;

        // Initialize the Edit UI container
        this.initEditUIContainer();

        // Default properties for different tools
        this.defaultProperties = {
            pen: {
                strokeWidth: 4,
                strokeColor: '#FF0000'
            },
            line: {
                strokeWidth: 4,
                strokeColor: '#FF0000'
            },
            arrow: {
                strokeWidth: 4,
                strokeColor: '#FF0000'
            },
            text: {
                fontSize: 16,
                fontWeight: 400,
                fontStyle: 'normal',
                fill: '#000000'
            }
        };
    }

    /**
     * Initialize the Edit UI container in the DOM
     */
    initEditUIContainer() {
        const editUIContainer = document.createElement('div');
        editUIContainer.id = 'edit-ui-container';
        editUIContainer.className = 'floating-edit-ui';
        editUIContainer.style.display = 'none';

        const prev = document.createElement('button');
        prev.type = 'button';
        prev.id = 'edit-ui-scroll-prev';
        prev.className = 'toolbar-scroll-btn';
        prev.setAttribute('aria-label', 'Scroll edit controls left');
        prev.hidden = true;
        prev.innerHTML = '<i data-lucide="square-chevron-left"></i>';

        const wrap = document.createElement('div');
        wrap.id = 'edit-ui-scroll-wrap';
        wrap.className = 'toolbar-scroll-wrap';

        const viewport = document.createElement('div');
        viewport.id = 'edit-ui-scroll-viewport';
        viewport.className = 'toolbar-scroll-viewport';

        const contentArea = document.createElement('div');
        contentArea.id = 'edit-ui-content';
        contentArea.className = 'edit-ui-content toolbar-scroll-track';

        wrap.appendChild(viewport);
        viewport.appendChild(contentArea);

        const next = document.createElement('button');
        next.type = 'button';
        next.id = 'edit-ui-scroll-next';
        next.className = 'toolbar-scroll-btn';
        next.setAttribute('aria-label', 'Scroll edit controls right');
        next.hidden = true;
        next.innerHTML = '<i data-lucide="square-chevron-right"></i>';

        editUIContainer.appendChild(prev);
        editUIContainer.appendChild(wrap);
        editUIContainer.appendChild(next);

        document.body.appendChild(editUIContainer);

        this.setupEditUIScroll();

        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }
    }

    /**
     * Mobile Edit UI: horizontal scroll with chevron nudges when controls overflow.
     */
    setupEditUIScroll() {
        const viewport = document.getElementById('edit-ui-scroll-viewport');
        const wrap = document.getElementById('edit-ui-scroll-wrap');
        const prev = document.getElementById('edit-ui-scroll-prev');
        const next = document.getElementById('edit-ui-scroll-next');
        if (!viewport || !wrap || !prev || !next) {
            return;
        }

        this._editUIScrollMQ = window.matchMedia('(max-width: 768px)');
        const scrollStep = 120;

        const updateEditUIScrollButtons = () => {
            if (!this._editUIScrollMQ.matches) {
                prev.hidden = true;
                next.hidden = true;
                viewport.scrollLeft = 0;
                wrap.classList.remove('toolbar-scroll-fade-start', 'toolbar-scroll-fade-end');
                return;
            }

            const maxScroll = viewport.scrollWidth - viewport.clientWidth;
            const hasOverflow = maxScroll > 1;

            prev.hidden = !hasOverflow;
            next.hidden = !hasOverflow;
            prev.disabled = viewport.scrollLeft <= 1;
            next.disabled = viewport.scrollLeft >= maxScroll - 1;
            wrap.classList.toggle('toolbar-scroll-fade-start', hasOverflow && viewport.scrollLeft > 1);
            wrap.classList.toggle('toolbar-scroll-fade-end', hasOverflow && viewport.scrollLeft < maxScroll - 1);
        };

        this.updateEditUIScrollButtons = updateEditUIScrollButtons;

        prev.addEventListener('click', () => {
            viewport.scrollBy({ left: -scrollStep, behavior: 'smooth' });
        });

        next.addEventListener('click', () => {
            viewport.scrollBy({ left: scrollStep, behavior: 'smooth' });
        });

        viewport.addEventListener('scroll', updateEditUIScrollButtons, { passive: true });
        this._editUIScrollMQ.addEventListener('change', updateEditUIScrollButtons);
        window.addEventListener('resize', updateEditUIScrollButtons);
        requestAnimationFrame(updateEditUIScrollButtons);
    }

    /**
     * Show Edit UI for a specific element and tool
     * @param {Object} element - The element to edit (Konva shape)
     * @param {string} tool - The tool type ('pen', 'line', 'arrow', 'text')
     */
    show(element, tool) {
        citranaDebug(`[EDIT UI] show() called with tool: ${tool}, element:`, element);

        this.currentElement = element;
        this._editSessionTarget = element;
        this.currentTool = tool;
        this.isVisible = true;
        this._sessionDirty = false;
        this._skipHistoryOnHide = false;

        // Note: Text properties will be handled safely in the click handlers

        // Clear previous content
        this.clearContent();

        // Create tool-specific controls
        this.createToolControls(tool);

        // Show the container
        const container = document.getElementById('edit-ui-container');
        if (container) {
            container.style.display = 'flex';
            citranaDebug(`[EDIT UI] Container displayed`);
        } else {
            console.error(`[EDIT UI] Container not found!`);
        }

        // Position the Edit UI
        this.positionEditUI();

        requestAnimationFrame(() => {
            this.updateEditUIScrollButtons?.();
        });

        // Add touch outside to dismiss for mobile
        this.setupTouchOutsideToDismiss();
    }

    /**
     * Add touch support to a button for better mobile experience
     * @param {HTMLElement} button - The button element
     * @param {Function} handler - The click handler function
     */
    addTouchSupport(button, handler) {
        // Add click listener
        button.addEventListener('click', handler);

        // Add touch listener for mobile
        button.addEventListener('touchend', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handler();
        });
    }

    /**
     * Whether a text/heading annotation is visually bold (weight or Arial Black family).
     * @param {Konva.Text} element
     * @returns {boolean}
     */
    isAnnotationBold(element) {
        if (typeof CitranaAnnotationFonts !== 'undefined') {
            return CitranaAnnotationFonts.isBold(element);
        }

        if (!element) {
            return false;
        }

        const weight = element.fontWeight?.() ?? 'normal';
        const family = element.fontFamily?.() ?? '';
        const weightBold = weight === 'bold' || weight === 700 || weight === '700';
        const familyBold = /Arial Black/i.test(family);

        return weightBold || familyBold;
    }

    /**
     * Apply or remove bold styling on a text/heading annotation.
     * @param {Konva.Text} element
     * @param {boolean} bold
     */
    setAnnotationBold(element, bold) {
        if (typeof CitranaAnnotationFonts !== 'undefined') {
            CitranaAnnotationFonts.setBold(element, bold);
            return;
        }

        if (!element) {
            return;
        }

        if (bold) {
            element.fontFamily('Arial Black, Arial, sans-serif');
            element.fontWeight('bold');
        } else {
            element.fontFamily('Arial, sans-serif');
            element.fontWeight('normal');
        }
    }

    /**
     * Whether a text/heading annotation is italic.
     * @param {Konva.Text} element
     * @returns {boolean}
     */
    isAnnotationItalic(element) {
        if (typeof CitranaAnnotationFonts !== 'undefined') {
            return CitranaAnnotationFonts.isItalic(element);
        }

        if (!element) {
            return false;
        }

        const style = element.fontStyle?.() ?? 'normal';
        return style === 'italic' || style === 'oblique';
    }

    /**
     * Apply or remove italic styling on a text/heading annotation.
     * @param {Konva.Text} element
     * @param {boolean} italic
     */
    setAnnotationItalic(element, italic) {
        if (typeof CitranaAnnotationFonts !== 'undefined') {
            CitranaAnnotationFonts.setItalic(element, italic);
            return;
        }

        if (!element) {
            return;
        }

        element.fontStyle(italic ? 'italic' : 'normal');
    }

    /**
     * Current horizontal alignment for a text/heading annotation.
     * @param {Konva.Text} element
     * @returns {'left'|'center'|'right'}
     */
    getAnnotationAlign(element) {
        if (!element) {
            return 'left';
        }

        const align = element.align?.();
        if (align === 'left' || align === 'center' || align === 'right') {
            return align;
        }

        return 'left';
    }

    /**
     * Set horizontal alignment and sync Konva offset for text/heading annotations.
     * @param {Konva.Text} element
     * @param {'left'|'center'|'right'} align
     */
    setAnnotationAlign(element, align) {
        if (!element) {
            return;
        }

        element.align(align);

        if (align === 'center') {
            element.offsetX(element.width() / 2);
        } else if (align === 'right') {
            element.offsetX(element.width());
        } else {
            element.offsetX(0);
        }
    }

    /**
     * Setup touch outside to dismiss functionality for mobile
     */
    setupTouchOutsideToDismiss() {
        // Remove any existing listeners
        if (this.touchOutsideHandler) {
            document.removeEventListener('touchstart', this.touchOutsideHandler);
        }

        // Create new touch outside handler
        this.touchOutsideHandler = (e) => {
            const container = document.getElementById('edit-ui-container');
            const contextMenu = document.getElementById('context-menu');

            // Don't hide if touching inside Edit UI
            if (container && container.contains(e.target)) {
                return;
            }

            // Don't hide if touching inside context menu
            if (contextMenu && contextMenu.contains(e.target)) {
                return;
            }

            // Don't hide if touching inside JSColorPicker popup (rendered outside Edit UI)
            if (typeof CitranaColorPicker !== 'undefined' && CitranaColorPicker.isPickerPopupTarget(e.target)) {
                return;
            }

            // Don't hide if touching the inline text/heading editor
            if (e.target.closest('.konva-textarea')) {
                return;
            }

            // Don't hide if touching on context menu items
            if (e.target.closest('.context-menu-item')) {
                return;
            }

            // Touch was outside both Edit UI and context menu, hide Edit UI
            this.hide();
        };

        // Add touch listener with a small delay to prevent immediate dismissal
        setTimeout(() => {
            document.addEventListener('touchstart', this.touchOutsideHandler, {
                passive: true
            });
        }, 100);
    }

    /**
     * Hide the Edit UI
     */
    hide() {
        this._commitEditHistoryIfNeeded();

        this.isVisible = false;
        this.currentElement = null;
        this._editSessionTarget = null;
        this.currentTool = null;
        this._sessionDirty = false;
        this._skipHistoryOnHide = false;

        // Remove touch outside listener
        if (this.touchOutsideHandler) {
            document.removeEventListener('touchstart', this.touchOutsideHandler);
            this.touchOutsideHandler = null;
        }

        const container = document.getElementById('edit-ui-container');
        container.style.display = 'none';
    }

    /**
     * Clear the content area
     */
    clearContent() {
        const content = document.getElementById('edit-ui-content');
        content.querySelectorAll('button.edit-color-input, input.edit-color-input').forEach((input) => {
            if (typeof CitranaColorPicker !== 'undefined') {
                CitranaColorPicker.destroy(input);
            }
        });
        content.innerHTML = '';
    }

    /**
     * Create a themed colour control for the drawing Edit UI
     * @param {string} color - Initial hex colour
     * @param {string} title - Accessible label
     * @param {Function} onPick - Called with hex when colour changes
     * @returns {HTMLButtonElement}
     */
    createColorControl(color, title, onPick) {
        return CitranaColorPicker.createInput({
            color,
            title,
            context: 'drawing',
            onPick
        });
    }

    /**
     * Create tool-specific controls
     * @param {string} tool - The tool type
     */
    createToolControls(tool) {
        const content = document.getElementById('edit-ui-content');

        switch (tool) {
            case 'pen':
            case 'line':
                this.createStrokeControls(content);
                break;
            case 'arrow':
                this.createArrowControls(content);
                break;
            case 'text':
            case 'heading':
                this.createTextControls(content);
                break;
        }
    }

    /**
     * Create stroke controls for pen and line tools
     * @param {HTMLElement} container - The container to add controls to
     */
    getEditTarget() {
        const target = this._editSessionTarget || this.currentElement;
        return target?.getLayer?.() ? target : null;
    }

    createStrokeControls(container) {
        const editTarget = this.getEditTarget();
        if (!editTarget) {
            return;
        }

        const isTapered = editTarget.getAttr?.('penTaper') === true;
        const currentStrokeWidth = isTapered
            ? (editTarget.getAttr('penBaseWidth') || this.defaultProperties.pen.strokeWidth)
            : (editTarget.strokeWidth ? editTarget.strokeWidth() : this.defaultProperties.pen.strokeWidth);
        const currentStrokeColor = isTapered
            ? (editTarget.getAttr('penStrokeColor') || this.defaultProperties.pen.strokeColor)
            : (editTarget.stroke ? editTarget.stroke() : this.defaultProperties.pen.strokeColor);

        // Create controls container
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'edit-controls-group';

        // Stroke Width Control
        const decreaseWidth = document.createElement('button');
        decreaseWidth.innerHTML = '<i data-lucide="minus"></i>';
        decreaseWidth.className = 'edit-btn';
        decreaseWidth.title = 'Decrease thickness';

        const widthValue = document.createElement('span');
        widthValue.textContent = currentStrokeWidth;
        widthValue.className = 'edit-value';

        const increaseWidth = document.createElement('button');
        increaseWidth.innerHTML = '<i data-lucide="plus"></i>';
        increaseWidth.className = 'edit-btn';
        increaseWidth.title = 'Increase thickness';

        // Width event listeners
        decreaseWidth.addEventListener('click', () => {
            const target = this.getEditTarget();
            const isPenTapered = target?.getAttr?.('penTaper') === true;
            const currentWidth = isPenTapered
                ? (target.getAttr('penBaseWidth') || this.defaultProperties.pen.strokeWidth)
                : (target.strokeWidth ? target.strokeWidth() : this.defaultProperties.pen.strokeWidth);
            const newWidth = Math.max(1, currentWidth - 1);
            this.updateStrokeWidth(newWidth);
            widthValue.textContent = newWidth;
        });

        increaseWidth.addEventListener('click', () => {
            const target = this.getEditTarget();
            const isPenTapered = target?.getAttr?.('penTaper') === true;
            const currentWidth = isPenTapered
                ? (target.getAttr('penBaseWidth') || this.defaultProperties.pen.strokeWidth)
                : (target.strokeWidth ? target.strokeWidth() : this.defaultProperties.pen.strokeWidth);
            const newWidth = Math.min(10, currentWidth + 1);
            this.updateStrokeWidth(newWidth);
            widthValue.textContent = newWidth;
        });

        // Stroke Color Control
        const colorInput = this.createColorControl(
            currentStrokeColor,
            'Line colour',
            (hex) => this.updateStrokeColor(hex)
        );

        // Add all controls to container
        controlsDiv.appendChild(decreaseWidth);
        controlsDiv.appendChild(widthValue);
        controlsDiv.appendChild(increaseWidth);
        controlsDiv.appendChild(colorInput);
        controlsDiv.appendChild(this.createDeleteButton());
        container.appendChild(controlsDiv);

        // Initialize Lucide icons
        lucide.createIcons();
    }

    /**
     * Create arrow controls
     * @param {HTMLElement} container - The container to add controls to
     */
    createArrowControls(container) {
        // Get current values from the element with proper fallbacks
        const currentStrokeWidth = CitranaArrow.isArrow(this.currentElement)
            ? (this.currentElement.getAttr('arrowStrokeWidth') ?? this.defaultProperties.arrow.strokeWidth ?? 4)
            : (this.currentElement.strokeWidth ? this.currentElement.strokeWidth() : (this.defaultProperties.arrow.strokeWidth || 4));
        const currentStrokeColor = CitranaColorPicker.fromKonvaShape(this.currentElement);

        // Create controls container
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'edit-controls-group';

        // Arrow Thickness Control
        const decreaseWidth = document.createElement('button');
        decreaseWidth.innerHTML = '<i data-lucide="minus"></i>';
        decreaseWidth.className = 'edit-btn';
        decreaseWidth.title = 'Decrease thickness';

        const widthValue = document.createElement('span');
        widthValue.textContent = currentStrokeWidth;
        widthValue.className = 'edit-value';

        const increaseWidth = document.createElement('button');
        increaseWidth.innerHTML = '<i data-lucide="plus"></i>';
        increaseWidth.className = 'edit-btn';
        increaseWidth.title = 'Increase thickness';

        // Width event listeners
        const getArrowWidth = () => (CitranaArrow.isArrow(this.currentElement)
            ? (this.currentElement.getAttr('arrowStrokeWidth') ?? this.defaultProperties.arrow.strokeWidth ?? 4)
            : (this.currentElement.strokeWidth ? this.currentElement.strokeWidth() : (this.defaultProperties.arrow.strokeWidth || 4)));

        decreaseWidth.addEventListener('click', () => {
            const newWidth = Math.max(1, getArrowWidth() - 1);
            this.updateStrokeWidth(newWidth);
            widthValue.textContent = newWidth;
        });

        increaseWidth.addEventListener('click', () => {
            const newWidth = Math.min(10, getArrowWidth() + 1);
            this.updateStrokeWidth(newWidth);
            widthValue.textContent = newWidth;
        });

        // Arrow Color Control
        const colorInput = this.createColorControl(
            currentStrokeColor,
            'Arrow colour',
            (hex) => this.updateStrokeColor(hex)
        );

        // Add all controls to container
        controlsDiv.appendChild(decreaseWidth);
        controlsDiv.appendChild(widthValue);
        controlsDiv.appendChild(increaseWidth);
        controlsDiv.appendChild(colorInput);
        controlsDiv.appendChild(this.createDeleteButton());
        container.appendChild(controlsDiv);

        // Initialize Lucide icons
        lucide.createIcons();
    }

    /**
     * Create text controls
     * @param {HTMLElement} container - The container to add controls to
     */
    createTextControls(container) {
        const controls = document.createElement('div');
        controls.className = 'edit-controls-group';
        const styleButtons = this.createTextStyleButtons();
        controls.append(
            ...this.createFontSizeControls(),
            ...styleButtons,
            this.createColorControl(this.currentElement.fill(), 'Text colour', (hex) => this.updateTextColor(hex)),
            ...this.createAlignButtons(),
            this.createDeleteButton()
        );
        container.appendChild(controls);
        lucide.createIcons();
    }

    /**
     * @param {string} icon - Lucide name
     * @param {string} title
     * @param {Function} onPress - for click and touch
     */
    createEditButton(icon, title, onPress) {
        const button = document.createElement('button');
        button.innerHTML = `<i data-lucide="${icon}"></i>`;
        button.className = 'edit-btn';
        button.title = title;
        this.addTouchSupport(button, onPress);
        return button;
    }

    /** Show a change to the selected text, and remember that there is one to undo. */
    finishTextChange() {
        this.currentElement.getLayer().batchDraw();
        this.markEditDirty();
    }

    createFontSizeControls() {
        const SMALLEST = 8;
        const LARGEST = 72;
        const value = document.createElement('span');
        value.className = 'edit-value';
        value.textContent = this.currentElement.fontSize();
        const change = (difference) => {
            const size = Math.min(LARGEST, Math.max(SMALLEST, this.currentElement.fontSize() + difference));
            this.currentElement.fontSize(size);
            value.textContent = size;
            this.finishTextChange();
        };
        return [
            this.createEditButton('minus', 'Decrease font size', () => change(-2)),
            value,
            this.createEditButton('plus', 'Increase font size', () => change(2))
        ];
    }

    /** Bold, italic, and the two fonts. Changing one can change the others. */
    createTextStyleButtons() {
        const { MODE_NORMAL, MODE_HANDWRITTEN, isHandwritten, setMode, ensureLoaded } = CitranaAnnotationFonts;
        const isBold = () => this.isAnnotationBold(this.currentElement);
        const isItalic = () => this.isAnnotationItalic(this.currentElement);

        const showStates = () => {
            const isHand = isHandwritten(this.currentElement);
            bold.classList.toggle('active', isBold());
            italic.classList.toggle('active', isItalic());
            normal.classList.toggle('active', !isHand);
            hand.classList.toggle('active', isHand);
        };
        const apply = (change) => {
            change();
            showStates();
            this.finishTextChange();
        };
        // The hand-written font has to be there before it is drawn
        const applyWhenLoaded = (needsFont, change) => {
            if (needsFont) {
                ensureLoaded().then(() => apply(change));
            } else {
                apply(change);
            }
        };

        const bold = this.createEditButton('bold', 'Bold', () => {
            const next = !isBold();
            applyWhenLoaded(next && isHandwritten(this.currentElement), () => this.setAnnotationBold(this.currentElement, next));
        });
        const italic = this.createEditButton('italic', 'Italic', () => {
            const next = !isItalic();
            applyWhenLoaded(next && isHandwritten(this.currentElement), () => this.setAnnotationItalic(this.currentElement, next));
        });
        const normal = this.createEditButton('case-sensitive', 'Normal font', () => {
            apply(() => setMode(this.currentElement, MODE_NORMAL));
        });
        const hand = this.createEditButton('pen-line', 'Hand-written font', () => {
            applyWhenLoaded(true, () => setMode(this.currentElement, MODE_HANDWRITTEN));
        });
        showStates();
        return [bold, italic, normal, hand];
    }

    createAlignButtons() {
        const choices = { left: 'Align Left', center: 'Align Center', right: 'Align Right' };
        const buttons = {};
        const showState = (active) => {
            Object.entries(buttons).forEach(([align, button]) => button.classList.toggle('active', align === active));
        };
        Object.entries(choices).forEach(([align, title]) => {
            buttons[align] = this.createEditButton(`align-${align}`, title, () => {
                this.setAnnotationAlign(this.currentElement, align);
                showState(align);
                this.finishTextChange();
            });
        });
        showState(this.getAnnotationAlign(this.currentElement));
        return Object.values(buttons);
    }

    createDeleteButton() {
        const button = this.createEditButton('trash-2', 'Delete', () => {
            this._skipHistoryOnHide = true;
            this.onDelete?.(this.currentElement);
            this.hide();
        });
        button.classList.add('danger');
        return button;
    }

    /**
     * Position the Edit UI on screen
     */
    positionEditUI() {
        const container = document.getElementById('edit-ui-container');

        // Position at bottom center, same as planet text edit UI
        container.style.bottom = '20px';
        container.style.left = '50%';
        container.style.transform = 'translateX(-50%)';
    }

    /**
     * Update stroke width for the current element
     * @param {number} width - New stroke width
     */
    updateStrokeWidth(width) {
        const target = this.getEditTarget();
        if (!target) {
            return;
        }

        if (CitranaArrow.isArrow(target)) {
            CitranaArrow.setStrokeWidth(target, width);
        } else if (target.getAttr?.('penTaper') === true) {
            window.app?.drawingTools?.syncPenTaperWidth?.(target, width);
        } else {
            target.strokeWidth(width);
        }

        target.getLayer()?.batchDraw();
        this.markEditDirty();
    }

    /**
     * Update stroke color for the current element
     * @param {string} color - New stroke color
     */
    updateStrokeColor(color) {
        const target = this.getEditTarget();
        if (!target) {
            return;
        }

        if (CitranaArrow.isArrow(target)) {
            CitranaColorPicker.applyToKonvaArrow(target, color);
        } else if (target.getAttr?.('penTaper') === true) {
            target.setAttr('penStrokeColor', color);
        } else {
            target.stroke(color);
        }

        target.getLayer()?.batchDraw();
        this.markEditDirty();
    }

    /**
     * Update text color for the current element
     * @param {string} color - New text color
     */
    updateTextColor(color) {
        if (this.currentElement) {
            this.currentElement.fill(color);
            this.currentElement.getLayer().batchDraw();
            this.markEditDirty();
        }
    }

    markEditDirty() {
        this._sessionDirty = true;
        window.app?.drawingTools?.syncAnnotationSelectionPill?.();
    }

    _commitEditHistoryIfNeeded() {
        if (!this._sessionDirty || this._skipHistoryOnHide) {
            return;
        }

        const labels = {
            pen: 'Edit pen',
            line: 'Edit line',
            arrow: 'Edit arrow',
            text: 'Edit text',
            heading: 'Edit heading'
        };
        const label = labels[this.currentTool] || 'Edit drawing';
        window.app?.recordHistory(label);
    }

    /**
     * Check if Edit UI is currently visible
     * @returns {boolean} True if visible
     */
    isEditUIVisible() {
        return this.isVisible;
    }

    setDeleteCallback(callback) {
        this.onDelete = callback;
    }


}