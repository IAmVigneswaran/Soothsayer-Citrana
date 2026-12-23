/**
 * citrana-app-dialogs.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Windows — opening, closing, keyboard focus, confirmations, Save As, progress, and Welcome
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppDialogs = {
    /** Help, About, and Welcome. */
    setupWindowListeners() {
        // Help Button
        const helpBtn = document.getElementById('help-btn');
        const helpModal = document.getElementById('help-modal');
        const helpModalClose = document.getElementById('help-modal-close');

        if (helpBtn && helpModal && helpModalClose) {
            helpBtn.addEventListener('click', () => {
                this.openModal(helpModal);
            });

            helpModalClose.addEventListener('click', () => {
                this.closeModal(helpModal);
            });

            // Close modal when clicking outside
            helpModal.addEventListener('click', (e) => {
                if (e.target === helpModal) {
                    this.closeModal(helpModal);
                }
            });
        }

        // About Button
        const aboutBtn = document.getElementById('about-btn');
        const aboutModal = document.getElementById('about-modal');
        const aboutModalClose = document.getElementById('about-modal-close');
        const welcomeModal = document.getElementById('welcome-modal');
        const welcomeModalBackdrop = document.getElementById('welcome-modal-backdrop');
        const welcomeModalClose = document.getElementById('welcome-modal-close');

        if (aboutBtn && aboutModal && aboutModalClose) {
            aboutBtn.addEventListener('click', () => {
                this.openModal(aboutModal);
            });

            aboutModalClose.addEventListener('click', () => {
                this.closeModal(aboutModal);
            });

            // Close modal when clicking outside
            aboutModal.addEventListener('click', (e) => {
                if (e.target === aboutModal) {
                    this.closeModal(aboutModal);
                }
            });
        }

        // Welcome modal event listeners
        if (welcomeModal && welcomeModalClose) {
            welcomeModalClose.addEventListener('click', () => {
                this.closeWelcomeModal();
            });

            // Close modal when clicking the dimmed backdrop
            welcomeModalBackdrop?.addEventListener('click', () => {
                this.closeWelcomeModal();
            });
        }
    },

    getModalFocusableElements(modal) {
        const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
        return Array.from(modal.querySelectorAll(selector)).filter((el) => {
            if (el.disabled || el.getAttribute('aria-hidden') === 'true') {
                return false;
            }
            return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
        });
    },

    getModalInitialFocusElement(modal) {
        if (modal?.id === 'confirmation-modal' && modal.classList.contains('confirmation-modal--save-as')) {
            const filenameInput = document.getElementById('confirmation-filename-input');
            if (filenameInput) {
                return filenameInput;
            }
        }

        const closeButton = modal.querySelector('button[class*="modal-close"]');
        if (closeButton) {
            return closeButton;
        }

        const focusable = this.getModalFocusableElements(modal);
        return focusable[0] || null;
    },

    pushModalFocus() {
        this._modalFocusStack.push(document.activeElement);
    },

    popModalFocus() {
        const previous = this._modalFocusStack.pop();
        if (previous && document.contains(previous) && typeof previous.focus === 'function') {
            previous.focus();
        }
    },

    /**
     * Move keyboard focus into a window. While it still counts as hidden, at the start of its fade,
     * browsers ignore this, or Firefox accepts it and drops it again. So keep at it on every frame
     * until the window can be seen and has the focus.
     */
    focusModalEntry(modal, triesLeft = 60) {
        const isOpen = modal.getAttribute('aria-hidden') === 'false';
        const isVisible = getComputedStyle(modal).visibility === 'visible';
        if (!isOpen || (isVisible && modal.contains(document.activeElement))) {
            return;
        }

        const target = this.getModalInitialFocusElement(modal) || modal;
        if (target === modal && !modal.hasAttribute('tabindex')) {
            modal.setAttribute('tabindex', '-1');
        }
        target.focus();

        if (triesLeft > 0) {
            requestAnimationFrame(() => this.focusModalEntry(modal, triesLeft - 1));
        }
    },

    trapModalFocus(e) {
        const modal = this.getActiveModal();
        if (!modal) {
            return false;
        }

        const focusable = this.getModalFocusableElements(modal);
        if (focusable.length === 0) {
            e.preventDefault();
            this.focusModalEntry(modal);
            return true;
        }

        // Choose the next item here — Safari's own Tab order skips buttons and links
        const index = focusable.indexOf(document.activeElement);
        const last = focusable.length - 1;
        let next = index === last ? 0 : index + 1;
        if (e.shiftKey) {
            next = index <= 0 ? last : index - 1;
        }

        e.preventDefault();
        focusable[next].focus();
        return true;
    },

    openModal(modal) {
        if (!modal) return;
        const wasActive = modal.classList.contains('active');
        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
        if (modal.id === 'welcome-modal') {
            const backdrop = document.getElementById('welcome-modal-backdrop');
            backdrop?.classList.add('active');
            backdrop?.setAttribute('aria-hidden', 'false');
            document.body.classList.add('welcome-modal-open');
            CitranaCanvasHints?.scheduleUpdate?.();
        }
        if (!wasActive) {
            this.pushModalFocus();
            requestAnimationFrame(() => this.focusModalEntry(modal));
        }
    },

    closeModal(modal) {
        if (!modal) return;
        const wasActive = modal.classList.contains('active');
        modal.classList.remove('active');
        modal.setAttribute('aria-hidden', 'true');
        if (modal.id === 'welcome-modal') {
            const backdrop = document.getElementById('welcome-modal-backdrop');
            backdrop?.classList.remove('active');
            backdrop?.setAttribute('aria-hidden', 'true');
            document.body.classList.remove('welcome-modal-open');
            CitranaCanvasHints?.scheduleUpdate?.();
        }
        if (wasActive) {
            this.popModalFocus();
        }
    },

    /**
     * Returns the topmost open modal overlay, or null.
     * Export progress is included but is not dismissible with Escape.
     */
    getActiveModal() {
        const exportModal = document.getElementById('export-progress-modal');
        if (exportModal?.style.display === 'block') {
            return exportModal;
        }

        const modalIds = [
            'confirmation-modal',
            'welcome-modal',
            'help-modal',
            'options-modal',
            'items-modal',
            'about-modal'
        ];

        for (const id of modalIds) {
            const el = document.getElementById(id);
            if (el?.classList.contains('active')) {
                return el;
            }
        }

        return null;
    },

    /**
     * Close the active modal on Escape. Returns true when a modal was dismissed.
     */
    dismissActiveModalOnEscape() {
        const modal = this.getActiveModal();
        if (!modal || modal.id === 'export-progress-modal') {
            return false;
        }

        if (modal.id === 'welcome-modal') {
            this.closeWelcomeModal();
        } else {
            this.closeModal(modal);
        }

        return true;
    },

    /**
     * True when a modal overlay is open — canvas shortcuts should not run.
     */
    isModalBlockingShortcuts() {
        const activeModalIds = [
            'help-modal',
            'options-modal',
            'items-modal',
            'about-modal',
            'welcome-modal',
            'confirmation-modal'
        ];

        for (const id of activeModalIds) {
            const el = document.getElementById(id);
            if (el?.classList.contains('active')) {
                return true;
            }
        }

        const exportModal = document.getElementById('export-progress-modal');
        return exportModal?.style.display === 'block';
    },

    setupConfirmationDialog() {
        const confirmationModal = document.getElementById('confirmation-modal');
        const confirmationClose = document.getElementById('confirmation-modal-close');
        const confirmationYes = document.getElementById('confirmation-yes');
        const confirmationNo = document.getElementById('confirmation-no');

        if (confirmationModal && confirmationClose && confirmationYes && confirmationNo) {
            const dismissConfirmation = () => {
                this.pendingConfirmationCallback = null;
                this._clearSaveAsFilenameError();
                this.closeModal(confirmationModal);
            };

            const confirmationFilenameInput = document.getElementById('confirmation-filename-input');
            if (confirmationFilenameInput) {
                confirmationFilenameInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' && confirmationModal.classList.contains('confirmation-modal--save-as')) {
                        e.preventDefault();
                        confirmationYes.click();
                    }
                });
            }

            // Close button
            confirmationClose.addEventListener('click', dismissConfirmation);

            // No button - close modal
            confirmationNo.addEventListener('click', dismissConfirmation);

            // Yes / OK / Choose file / Save - execute the callback when set
            confirmationYes.addEventListener('click', () => {
                if (this.pendingConfirmationCallback) {
                    const keepOpen = this.pendingConfirmationCallback() === false;
                    if (keepOpen) {
                        return;
                    }
                    this.pendingConfirmationCallback = null;
                }
                this._clearSaveAsFilenameError();
                this.closeModal(confirmationModal);
            });

            // Close when clicking outside
            confirmationModal.addEventListener('click', (e) => {
                if (e.target === confirmationModal) {
                    dismissConfirmation();
                }
            });
        }
    },

    /**
     * @param {'confirm'|'alert'|'open'|'save-as'} mode
     * @param {{ title: string, message: string, showWarning?: boolean, yesLabel?: string, noLabel?: string, showNo?: boolean, showFilename?: boolean, defaultFileName?: string }} options
     */
    _setConfirmationModalLayout(mode, options) {
        const confirmationModal = document.getElementById('confirmation-modal');
        const confirmationTitle = document.getElementById('confirmation-modal-title');
        const confirmationMessage = document.getElementById('confirmation-message');
        const confirmationWarning = document.getElementById('confirmation-warning');
        const confirmationFilenameWrap = document.getElementById('confirmation-filename-wrap');
        const confirmationFilenameInput = document.getElementById('confirmation-filename-input');
        const confirmationYes = document.getElementById('confirmation-yes');
        const confirmationNo = document.getElementById('confirmation-no');

        if (!confirmationModal || !confirmationTitle || !confirmationMessage
            || !confirmationWarning || !confirmationYes || !confirmationNo
            || !confirmationFilenameWrap || !confirmationFilenameInput) {
            return false;
        }

        confirmationModal.classList.remove(
            'confirmation-modal--confirm',
            'confirmation-modal--alert',
            'confirmation-modal--open',
            'confirmation-modal--save-as'
        );
        confirmationModal.classList.add(`confirmation-modal--${mode}`);

        confirmationTitle.textContent = options.title;
        confirmationMessage.textContent = options.message;
        confirmationWarning.hidden = options.showWarning !== true;
        confirmationYes.textContent = options.yesLabel || 'Yes';
        confirmationNo.textContent = options.noLabel || 'No';
        confirmationNo.hidden = options.showNo === false;
        confirmationNo.style.display = options.showNo === false ? 'none' : '';

        const showFilename = options.showFilename === true;
        confirmationFilenameWrap.hidden = !showFilename;
        if (showFilename) {
            confirmationFilenameInput.value = options.defaultFileName || '';
            this._clearSaveAsFilenameError();
        }

        return true;
    },

    _clearSaveAsFilenameError() {
        const errorEl = document.getElementById('confirmation-filename-error');
        if (!errorEl) {
            return;
        }
        errorEl.textContent = '';
        errorEl.hidden = true;
    },

    _setSaveAsFilenameError(message) {
        const errorEl = document.getElementById('confirmation-filename-error');
        const inputEl = document.getElementById('confirmation-filename-input');
        if (!errorEl) {
            return;
        }
        errorEl.textContent = message;
        errorEl.hidden = !message;
        inputEl?.focus();
        inputEl?.select();
    },

    _readSaveAsFileName(requiredExtension) {
        const inputEl = document.getElementById('confirmation-filename-input');
        const rawName = inputEl?.value ?? '';

        if (typeof CitranaSession !== 'undefined' && typeof CitranaSession.normalizeDownloadFileName === 'function') {
            return CitranaSession.normalizeDownloadFileName(rawName, requiredExtension);
        }

        const extension = requiredExtension || '';
        const trimmed = String(rawName).trim();
        if (!trimmed) {
            return { ok: false, error: 'Enter a file name.' };
        }

        const fileName = trimmed.toLowerCase().endsWith(extension.toLowerCase())
            ? trimmed
            : `${trimmed.replace(/\.[^./\\]+$/i, '')}${extension}`;
        return { ok: true, fileName };
    },

    /**
     * @param {{ title: string, message: string, defaultFileName: string, requiredExtension: string, onSave: (fileName: string) => void }} options
     */
    showSaveAsDialog(options) {
        const confirmationModal = document.getElementById('confirmation-modal');

        if (!confirmationModal || typeof options.onSave !== 'function') {
            return;
        }

        if (!this._setConfirmationModalLayout('save-as', {
            title: options.title,
            message: options.message,
            showWarning: false,
            yesLabel: 'Save',
            noLabel: 'Cancel',
            showNo: true,
            showFilename: true,
            defaultFileName: options.defaultFileName
        })) {
            return;
        }

        this.pendingConfirmationCallback = () => {
            const result = this._readSaveAsFileName(options.requiredExtension);
            if (!result.ok) {
                this._setSaveAsFilenameError(result.error || 'Enter a valid file name.');
                return false;
            }

            options.onSave(result.fileName);
            return true;
        };

        this.openModal(confirmationModal);

        requestAnimationFrame(() => {
            const inputEl = document.getElementById('confirmation-filename-input');
            if (!inputEl) {
                return;
            }
            inputEl.focus();
            const value = inputEl.value;
            const extension = options.requiredExtension || '';
            if (extension && value.toLowerCase().endsWith(extension.toLowerCase())) {
                inputEl.setSelectionRange(0, value.length - extension.length);
            } else {
                const dotIndex = value.lastIndexOf('.');
                if (dotIndex > 0) {
                    inputEl.setSelectionRange(0, dotIndex);
                } else {
                    inputEl.select();
                }
            }
        });
    },

    showConfirmationDialog(message, callback) {
        const confirmationModal = document.getElementById('confirmation-modal');

        if (!confirmationModal) {
            return;
        }

        if (!this._setConfirmationModalLayout('confirm', {
            title: 'Confirm Action',
            message,
            showWarning: true,
            yesLabel: 'Yes',
            noLabel: 'No',
            showNo: true
        })) {
            return;
        }

        this.pendingConfirmationCallback = callback;
        this.openModal(confirmationModal);
    },

    /**
     * Single-action notice dialog (reuses confirmation modal chrome).
     * @param {string} message
     * @param {{ title?: string }} [options]
     */
    showAlertDialog(message, options = {}) {
        const confirmationModal = document.getElementById('confirmation-modal');

        if (!confirmationModal) {
            return;
        }

        if (!this._setConfirmationModalLayout('alert', {
            title: options.title || 'Notice',
            message,
            showWarning: false,
            yesLabel: 'OK',
            noLabel: 'No',
            showNo: false
        })) {
            return;
        }

        this.pendingConfirmationCallback = null;
        this.openModal(confirmationModal);
    },

    showOpenSessionDialog() {
        const confirmationModal = document.getElementById('confirmation-modal');
        const openSessionInput = document.getElementById('open-session-input');

        if (!confirmationModal || !openSessionInput) {
            return;
        }

        if (!this._setConfirmationModalLayout('open', {
            title: 'Open Session',
            message: 'Choose a .citrana.json file saved from Citrana. Other file types cannot be opened.',
            showWarning: false,
            yesLabel: 'Choose file',
            noLabel: 'Cancel',
            showNo: true
        })) {
            return;
        }

        this.pendingConfirmationCallback = () => {
            openSessionInput.click();
        };
        this.openModal(confirmationModal);
    },

    showProgressModal(title, message) {
        const modal = document.getElementById('export-progress-modal');
        const progressFill = document.getElementById('export-progress-fill');
        const progressText = document.getElementById('export-progress-text');
        const progressTitle = document.getElementById('export-progress-modal-title');

        if (modal && progressFill && progressText) {
            const wasVisible = modal.style.display === 'block';
            if (progressTitle && title) {
                progressTitle.textContent = title;
            }
            progressFill.style.width = '0%';
            progressText.textContent = message || '';
            modal.style.display = 'block';
            modal.setAttribute('aria-hidden', 'false');
            modal.setAttribute('aria-busy', 'true');
            if (!wasVisible) {
                this.pushModalFocus();
                requestAnimationFrame(() => this.focusModalEntry(modal));
            }
        }
    },

    updateProgressModal(percentage, message) {
        const progressFill = document.getElementById('export-progress-fill');
        const progressText = document.getElementById('export-progress-text');

        if (progressFill && progressText) {
            progressFill.style.width = `${percentage}%`;
            progressText.textContent = message;
        }
    },

    hideProgressModal() {
        const modal = document.getElementById('export-progress-modal');
        if (modal) {
            const wasVisible = modal.style.display === 'block';
            modal.style.display = 'none';
            modal.setAttribute('aria-hidden', 'true');
            modal.setAttribute('aria-busy', 'false');
            if (wasVisible) {
                this.popModalFocus();
            }
        }
    },

    failProgressModal(message, onComplete) {
        this.updateProgressModal(0, message);
        setTimeout(() => {
            this.hideProgressModal();
            onComplete?.();
        }, 1000);
    },

    completeProgressModal(message, onComplete) {
        this.updateProgressModal(100, message);
        setTimeout(() => {
            this.hideProgressModal();
            onComplete?.();
        }, 400);
    },

    /**
     * Show welcome modal on first visit
     */
    /** First visit only. CitranaLoading has already put Welcome on the screen; this makes it work. */
    showWelcomeModal() {
        const welcomeModal = document.getElementById('welcome-modal');
        if (!welcomeModal || localStorage.getItem('citrana_welcome_seen')) {
            return;
        }

        // Open it again as the app's own window, so that keyboard focus moves into it
        welcomeModal.classList.remove('active');
        this.openModal(welcomeModal);
        CitranaLoading.appStarted();
    },

    closeWelcomeModal() {
        const welcomeModal = document.getElementById('welcome-modal');
        if (!welcomeModal?.classList.contains('active')) return;
        this.closeModal(welcomeModal);
        localStorage.setItem('citrana_welcome_seen', 'true');
        CitranaCanvasHints?.update?.();
    }
};
