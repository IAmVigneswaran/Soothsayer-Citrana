/**
 * citrana-app-options.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Options — every preference, its saved value, and its checkbox
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppOptions = {
    /** The Options window and everything in it. */
    setupOptionsListeners() {
        // Options Button
        const optionsBtn = document.getElementById('options-btn');
        const optionsModal = document.getElementById('options-modal');
        const optionsModalClose = document.getElementById('options-modal-close');
        const southHideIndicatorsToggle = document.getElementById('south-hide-indicators-toggle');
        const northHideIndicatorsToggle = document.getElementById('north-hide-indicators-toggle');
        const saveChartOnlyToggle = document.getElementById('save-chart-only-toggle');
        const showAspectLinesToggle = document.getElementById('show-aspect-lines-toggle');
        const zoomStepSelect = document.getElementById('zoom-step-select');

        if (showAspectLinesToggle) {
            showAspectLinesToggle.addEventListener('change', (e) => {
                this.setShowAspectLines(e.target.checked);
            });
        }
        document.getElementById('link-rahu-ketu-toggle')?.addEventListener('change', (e) => {
            this.setLinkRahuKetu(e.target.checked);
        });
        document.getElementById('animate-aspect-lines-toggle')?.addEventListener('change', (e) => {
            this.setAnimateAspectLines(e.target.checked);
        });
        document.querySelectorAll('[data-aspect-choice]').forEach((row) => {
            row.addEventListener('change', () => {
                const checked = [...row.querySelectorAll('input:checked')];
                this.setAspectChoice(row.dataset.aspectChoice, checked.map((box) => Number(box.value)));
            });
        });
        this.syncAspectOptionsUI();

        if (northHideIndicatorsToggle) {
            northHideIndicatorsToggle.checked = this.options.northHideIndicators;
            northHideIndicatorsToggle.addEventListener('change', (e) => {
                this.setNorthHideIndicators(e.target.checked);
            });
        }

        if (southHideIndicatorsToggle) {
            southHideIndicatorsToggle.checked = this.options.southHideIndicators;
            southHideIndicatorsToggle.addEventListener('change', (e) => {
                this.setSouthHideIndicators(e.target.checked);
            });
        }

        if (saveChartOnlyToggle) {
            saveChartOnlyToggle.checked = this.options.saveChartOnly;
            saveChartOnlyToggle.addEventListener('change', (e) => {
                this.setSaveChartOnly(e.target.checked);
            });
        }

        if (zoomStepSelect) {
            zoomStepSelect.value = this.options.zoomStep;
            zoomStepSelect.addEventListener('change', (e) => {
                this.setZoomStep(e.target.value);
            });
        }

        if (optionsBtn && optionsModal && optionsModalClose) {
            optionsBtn.addEventListener('click', () => {
                if (northHideIndicatorsToggle) {
                    northHideIndicatorsToggle.checked = this.options.northHideIndicators;
                }
                if (southHideIndicatorsToggle) {
                    southHideIndicatorsToggle.checked = this.options.southHideIndicators;
                }
                if (saveChartOnlyToggle) {
                    saveChartOnlyToggle.checked = this.options.saveChartOnly;
                }
                this.syncAspectOptionsUI();
                if (zoomStepSelect) {
                    zoomStepSelect.value = this.options.zoomStep;
                }
                this.openModal(optionsModal);
            });

            optionsModalClose.addEventListener('click', () => {
                this.closeModal(optionsModal);
            });

            optionsModal.addEventListener('click', (e) => {
                if (e.target === optionsModal) {
                    this.closeModal(optionsModal);
                }
            });
        }
    },

    /**
     * Toggle South Indian Lagna line and bhava/rashi number boxes (saved in localStorage).
     * @param {boolean} hide - When true, indicators are hidden
     */
    setSouthHideIndicators(hide) {
        this.options.southHideIndicators = hide;
        if (hide) {
            localStorage.setItem('citrana_south_hide_indicators', '1');
        } else {
            localStorage.removeItem('citrana_south_hide_indicators');
        }
        if (this.chartTemplates?.currentChartType === 'south-indian') {
            this.chartTemplates.getActiveTemplate().applyIndicatorsPreference();
        }
    },

    /**
     * Toggle North Indian bhava/rashi number boxes in tiny black corners (saved in localStorage).
     * @param {boolean} hide - When true, indicators are hidden
     */
    setNorthHideIndicators(hide) {
        this.options.northHideIndicators = hide;
        if (hide) {
            localStorage.setItem('citrana_north_hide_indicators', '1');
        } else {
            localStorage.removeItem('citrana_north_hide_indicators');
        }
        if (this.chartTemplates?.currentChartType === 'north-indian') {
            this.chartTemplates.getActiveTemplate().applyIndicatorsPreference();
        }
    },

    /**
     * Show which Bhavas the selected Graha aspects (saved in localStorage).
     * @param {boolean} show
     */
    setShowAspectLines(show) {
        this.options.showAspectLines = show;
        if (show) {
            localStorage.setItem('citrana_show_aspect_lines', '1');
        } else {
            localStorage.removeItem('citrana_show_aspect_lines');
        }
        this.syncAspectOptionsUI();
        CitranaAspects.sync();
    },

    /**
     * Keep Rahu and Ketu opposite each other (on by default, saved in localStorage). Changing this
     * moves nothing: it counts from the next time one of them is placed or moved.
     * @param {boolean} isLinked
     */
    setLinkRahuKetu(isLinked) {
        this.options.linkRahuKetu = isLinked;
        if (isLinked) {
            localStorage.removeItem('citrana_link_rahu_ketu');
        } else {
            localStorage.setItem('citrana_link_rahu_ketu', '0');
        }
        this.syncAspectOptionsUI();
    },

    /**
     * Let the dots flow towards the aspected Bhavas (on by default, saved in localStorage).
     * The device's own animation setting makes no difference.
     * @param {boolean} animate
     */
    setAnimateAspectLines(animate) {
        this.options.animateAspectLines = animate;
        if (animate) {
            localStorage.removeItem('citrana_animate_aspect_lines');
        } else {
            localStorage.setItem('citrana_animate_aspect_lines', '0');
        }
        this.syncAspectOptionsUI();
        CitranaAspects.sync();
    },

    /**
     * Choose the aspects of Rahu and Ketu, or of Maandi (saved in localStorage).
     * @param {string} option - key in CitranaAspects.CHOICES, e.g. 'rahuKetuAspects'
     * @param {number[]} aspects - an empty list shows no lines
     */
    setAspectChoice(option, aspects) {
        this.options[option] = CitranaAspects.resolveChoice(option, aspects);
        localStorage.setItem(CitranaAspects.CHOICES[option].storageKey, this.options[option].join(','));
        this.syncAspectOptionsUI();
        CitranaAspects.sync();
    },

    syncAspectOptionsUI() {
        const toggle = document.getElementById('show-aspect-lines-toggle');
        if (toggle) {
            toggle.checked = this.options.showAspectLines;
        }
        const linkToggle = document.getElementById('link-rahu-ketu-toggle');
        if (linkToggle) {
            linkToggle.checked = this.options.linkRahuKetu;
        }
        const animateToggle = document.getElementById('animate-aspect-lines-toggle');
        if (animateToggle) {
            animateToggle.checked = this.options.animateAspectLines;
            animateToggle.disabled = !this.options.showAspectLines;
        }
        document.querySelectorAll('[data-aspect-choice]').forEach((row) => {
            // The choices only matter while the lines are on
            row.disabled = !this.options.showAspectLines;
            row.querySelectorAll('input').forEach((input) => {
                input.checked = this.options[row.dataset.aspectChoice].includes(Number(input.value));
            });
        });
    },

    /**
     * When enabled, Save exports the chart bounds only (fits chart, ignores zoom/pan, no watermark).
     * @param {boolean} enabled
     */
    setSaveChartOnly(enabled) {
        this.options.saveChartOnly = enabled;
        if (enabled) {
            localStorage.setItem('citrana_save_chart_only', '1');
        } else {
            localStorage.removeItem('citrana_save_chart_only');
        }
        this.applySaveChartOnlyTransparency();
    },

    /**
     * Zoom step for buttons, keyboard +/-, and scroll wheel (saved in localStorage).
     * @param {string} step - fine | small | medium | large
     */
    setZoomStep(step) {
        const resolved = CitranaZoom.resolveZoomStep(step);
        this.options.zoomStep = resolved;
        localStorage.setItem('citrana_zoom_step', resolved);

        const zoomStepSelect = document.getElementById('zoom-step-select');
        if (zoomStepSelect) {
            zoomStepSelect.value = resolved;
        }
    },

    syncOptionsUI() {
        const northHideIndicatorsToggle = document.getElementById('north-hide-indicators-toggle');
        const southHideIndicatorsToggle = document.getElementById('south-hide-indicators-toggle');
        const saveChartOnlyToggle = document.getElementById('save-chart-only-toggle');
        const zoomStepSelect = document.getElementById('zoom-step-select');

        if (northHideIndicatorsToggle) {
            northHideIndicatorsToggle.checked = this.options.northHideIndicators;
        }
        if (southHideIndicatorsToggle) {
            southHideIndicatorsToggle.checked = this.options.southHideIndicators;
        }
        if (saveChartOnlyToggle) {
            saveChartOnlyToggle.checked = this.options.saveChartOnly;
        }
        this.syncAspectOptionsUI();
        if (zoomStepSelect) {
            zoomStepSelect.value = this.options.zoomStep;
        }
    },

    applySaveChartOnlyTransparency() {
        if (this.options.saveChartOnly) {
            this.exportWithWhiteBg = false;
        } else {
            this.exportWithWhiteBg = true;
        }
        this.updateTransparencyToggleUI();
    },

    updateTransparencyToggleUI() {
        const toggleBtn = document.getElementById('toggle-transparency-btn');
        if (!toggleBtn) {
            return;
        }

        const transparent = !this.exportWithWhiteBg;
        toggleBtn.classList.toggle('active', transparent);
        const locked = this.options.saveChartOnly === true;
        toggleBtn.disabled = locked;
        toggleBtn.title = locked
            ? 'Transparency is on while Save Chart Only is enabled'
            : 'Toggle Transparency';
    }
};
