/**
 * citrana-app-screen.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Fitting the screen — Presentation View, toolbar scrolling, and mobile browser fixes
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppScreen = {
    isPresentationView() {
        return this.presentationView;
    },

    togglePresentationView() {
        this.presentationView = !this.presentationView;
        document.body.classList.toggle('presentation-view', this.presentationView);
        if (this.presentationView) {
            this.drawingTools?.editUI?.hide();
            this.drawingTools?.clearSelection?.();
            if (this.drawingTools?.isEditingPlanet) {
                this.drawingTools.dismissPlanetEditing();
            }
        }
        this.syncPresentationExitButton();
        CitranaCanvasHints?.update?.();
        citranaDebug('Presentation view:', this.presentationView);
    },

    /**
     * Touch devices have no keyboard, and Presentation View hides the Canvas Items button,
     * so they get an on-screen way out.
     */
    setupPresentationExitButton() {
        const exitBtn = document.getElementById('presentation-exit-btn');
        if (!exitBtn) return;

        exitBtn.addEventListener('click', () => {
            if (this.presentationView) {
                this.togglePresentationView();
            }
        });

        // Capture phase — runs even when canvas handlers stop the event
        document.addEventListener('touchstart', () => {
            if (this.presentationView) {
                this.revealPresentationExitButton();
            }
        }, { capture: true, passive: true });
    },

    syncPresentationExitButton() {
        const exitBtn = document.getElementById('presentation-exit-btn');
        if (!exitBtn) return;

        clearTimeout(this._presentationExitTimer);
        exitBtn.classList.remove('is-visible');
        exitBtn.hidden = !(this.presentationView && this.isTouchDevice());
        if (!exitBtn.hidden) {
            this.revealPresentationExitButton();
        }
    },

    /** Show the exit button, then fade it after 3 seconds without a touch. */
    revealPresentationExitButton() {
        const exitBtn = document.getElementById('presentation-exit-btn');
        if (!exitBtn) return;

        clearTimeout(this._presentationExitTimer);
        exitBtn.classList.add('is-visible');
        this._presentationExitTimer = setTimeout(() => exitBtn.classList.remove('is-visible'), 3000);
    },

    /**
     * Mobile toolbar: horizontal scroll with chevron nudges when items overflow.
     */
    setupToolbarScroll() {
        const viewport = document.getElementById('toolbar-scroll-viewport');
        const wrap = document.getElementById('toolbar-scroll-wrap');
        const prev = document.getElementById('toolbar-scroll-prev');
        const next = document.getElementById('toolbar-scroll-next');
        if (!viewport || !wrap || !prev || !next) return;

        this._toolbarScrollMQ = window.matchMedia('(max-width: 768px)');
        const scrollStep = 140;

        const updateToolbarScrollButtons = () => {
            if (!this._toolbarScrollMQ.matches) {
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

        this.updateToolbarScrollButtons = updateToolbarScrollButtons;

        prev.addEventListener('click', () => {
            viewport.scrollBy({ left: -scrollStep, behavior: 'smooth' });
        });

        next.addEventListener('click', () => {
            viewport.scrollBy({ left: scrollStep, behavior: 'smooth' });
        });

        viewport.addEventListener('scroll', updateToolbarScrollButtons, { passive: true });
        this._toolbarScrollMQ.addEventListener('change', updateToolbarScrollButtons);
        window.addEventListener('load', updateToolbarScrollButtons);
        window.addEventListener('resize', updateToolbarScrollButtons);
        requestAnimationFrame(updateToolbarScrollButtons);
    },

    /**
     * Setup Safari-specific fix to ensure toolbar remains visible
     */
    setupSafariToolbarFix() {
        // Only apply Safari-specific fixes
        if (!this.isTouchDevice()) return;

        const toolbar = document.querySelector('.floating-top-toolbar');
        const editUI = document.querySelector('.floating-edit-ui');
        const textEditControls = document.querySelector('.floating-text-edit-controls');

        // Fix UI elements visibility after focus events (keyboard dismissal)
        const fixUIElementsVisibility = () => {
            if (window.app?.presentationView) return;

            setTimeout(() => {
                // Fix top toolbar - always visible
                if (toolbar) {
                    toolbar.style.visibility = 'visible';
                    toolbar.style.opacity = '1';
                    // Don't force display - let existing CSS control it
                    citranaDebug('[SAFARI] Top toolbar visibility restored');
                }

                // Fix floating edit UI - only if it should be visible
                if (editUI && editUI.style.display !== 'none') {
                    editUI.style.visibility = 'visible';
                    editUI.style.opacity = '1';
                    // Don't force display - let JavaScript control it
                    citranaDebug('[SAFARI] Floating Edit UI visibility restored');
                }

                // Fix floating text edit controls - only if it should be visible
                if (textEditControls && textEditControls.style.display !== 'none') {
                    textEditControls.style.visibility = 'visible';
                    textEditControls.style.opacity = '1';
                    // Don't force display - let JavaScript control it
                    citranaDebug('[SAFARI] Text Edit Controls visibility restored');

                    // Fix individual Graha text edit input elements
                    const textEditInput = document.getElementById('text-edit-input');
                    const textEditColor = document.getElementById('text-edit-color');
                    const textEditButtons = textEditControls.querySelectorAll('button');

                    if (textEditInput) {
                        textEditInput.style.visibility = 'visible';
                        textEditInput.style.opacity = '1';
                        // Don't force display - let existing CSS control it
                    }

                    if (textEditColor) {
                        textEditColor.style.visibility = 'visible';
                        textEditColor.style.opacity = '1';
                        // Don't force display - let existing CSS control it
                    }

                    textEditButtons.forEach(button => {
                        button.style.visibility = 'visible';
                        button.style.opacity = '1';
                        // Don't force display - let existing CSS control it
                    });

                    citranaDebug('[SAFARI] Graha text edit input elements restored');
                }
            }, 100);
        };

        // Listen for focus events that might indicate keyboard dismissal
        document.addEventListener('focusin', fixUIElementsVisibility);
        document.addEventListener('focusout', fixUIElementsVisibility);

        // Listen for window resize events (Safari sometimes triggers these)
        window.addEventListener('resize', fixUIElementsVisibility);

        // Listen for scroll events (Safari sometimes hides elements during scroll)
        window.addEventListener('scroll', fixUIElementsVisibility);

        // iOS keyboard open/close — visualViewport changes more reliably than window resize
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', fixUIElementsVisibility);
            window.visualViewport.addEventListener('scroll', fixUIElementsVisibility);
        }
    },

    /**
     * iOS zooms focused text fields with font-size below 16px; checkboxes and other controls should not be intercepted.
     * @param {EventTarget|null} target
     * @returns {boolean}
     */
    shouldPreventMobileInputZoom(target) {
        if (!target || !(target instanceof HTMLElement)) {
            return false;
        }

        if (target.tagName === 'TEXTAREA') {
            return true;
        }

        if (target.tagName !== 'INPUT') {
            return false;
        }

        const type = (target.getAttribute('type') || 'text').toLowerCase();
        return ['text', 'number', 'email', 'password', 'search', 'tel', 'url', 'color'].includes(type);
    },

    /**
     * Setup mobile input zoom prevention
     */
    setupMobileInputZoomPrevention() {
        // Only apply on mobile devices
        if (!this.isTouchDevice()) return;

        // Prevent zoom on input focus
        const preventZoomOnFocus = (e) => {
            const target = e.target;

            if (!this.shouldPreventMobileInputZoom(target)) {
                return;
            }

            // Force minimum font size to prevent zoom. Text edited in place sees to that itself.
            if (!target.classList.contains('konva-textarea')) {
                target.style.fontSize = '16px';
            }

            // Prevent zoom by ensuring proper viewport
            const viewport = document.querySelector('meta[name="viewport"]');
            if (viewport) {
                // Temporarily set viewport to prevent zoom
                viewport.setAttribute('content', 'width=device-width, initial-scale=1.0, user-scalable=no');

                // Restore viewport after a short delay
                setTimeout(() => {
                    viewport.setAttribute('content', 'width=device-width, initial-scale=1.0, user-scalable=yes, maximum-scale=5.0, minimum-scale=0.1, viewport-fit=cover');
                }, 100);
            }

            citranaDebug('[MOBILE] Prevented zoom on input focus');
        };

        // Listen for focus events on input fields
        document.addEventListener('focusin', preventZoomOnFocus);

        // Also prevent zoom on touch events for text-entry inputs
        const preventZoomOnTouch = (e) => {
            const target = e.target;

            if (!this.shouldPreventMobileInputZoom(target)) {
                return;
            }

            // Prevent default zoom behavior
            e.preventDefault();

            // Force focus without zoom
            target.focus();

            citranaDebug('[MOBILE] Prevented zoom on input touch');
        };

        // Listen for touch events on input fields
        document.addEventListener('touchstart', preventZoomOnTouch, {
            passive: false
        });
    }
};
