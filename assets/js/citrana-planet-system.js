/**
 * citrana-planet-system.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana 
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Manages Graha library, floating Graha Library UI, and drag-and-drop functionality
 */
class PlanetSystem {
    constructor(stage, layer, chartTemplates) {
        // Store references to dependencies
        this.stage = stage;
        this.layer = layer;
        this.chartTemplates = chartTemplates;

        // Graha Library UI state
        this.grahaLibrary = null;
        this.planetGrid = null;
        this._grahaLibraryEnabled = true;
        try {
            const stored = localStorage.getItem('citrana_graha_library_enabled');
            if (stored !== null) {
                this._grahaLibraryEnabled = stored === 'true';
            }
        } catch (_) {
            // localStorage unavailable
        }
        this.isDraggingLibrary = false;
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.initialX = 0;
        this.initialY = 0;

        // Grahas on each page: { abbreviation: { name, color } }
        this.pages = CitranaGrahaData.PAGES;

        // Paging state
        this.currentPage = 1;
        this.totalPages = this.pages.length;
        this.swipeStartX = 0;
        this.swipeStartY = 0;
        this.isSwiping = false;
        this.pageDotsEl = null;
        this.draggedPlanet = null;
    }

    init() {
        // Graha Library UI
        this.grahaLibrary = document.getElementById('graha-library');
        this.planetGrid = document.getElementById('planet-library');
        if (!this.grahaLibrary || !this.planetGrid) {
            console.error('Graha Library elements not found');
            return;
        }
        this.setupLibraryEventListeners();
        this.createPlanetLibrary();
        this.setupDragAndDrop();
        this.applyGrahaLibraryVisibility();
        citranaDebug('Graha system initialized');
    }

    isGrahaLibraryEnabled() {
        return this._grahaLibraryEnabled !== false;
    }

    setGrahaLibraryEnabled(enabled) {
        this._grahaLibraryEnabled = !!enabled;

        try {
            localStorage.setItem('citrana_graha_library_enabled', String(this._grahaLibraryEnabled));
        } catch (_) {
            // localStorage unavailable
        }

        this.applyGrahaLibraryVisibility();
    }

    toggleGrahaLibrary() {
        this.setGrahaLibraryEnabled(!this.isGrahaLibraryEnabled());
        return this.isGrahaLibraryEnabled();
    }

    applyGrahaLibraryVisibility() {
        if (!this.grahaLibrary) return;
        this.grahaLibrary.classList.toggle('graha-library-hidden', !this.isGrahaLibraryEnabled());
        window.app?.refreshCanvasHints?.();
    }

    getGrahaLibraryItemsTitle() {
        return 'Graha Library';
    }

    getGrahaLibraryItemsMeta() {
        const enabled = this.isGrahaLibraryEnabled();
        const useClick = CitranaDevice.hasFinePointer();
        const verb = useClick ? 'Click' : 'Tap';
        return enabled ? `On · ${verb} to Disable` : `Off · ${verb} to Enable`;
    }

    getGrahaLibraryToggleActionLabel() {
        return this.isGrahaLibraryEnabled()
            ? 'Disable Graha Library'
            : 'Enable Graha Library';
    }

    getGrahaLibraryResetItemsTitle() {
        return 'Reset Graha Library Position';
    }

    getGrahaLibraryResetItemsMeta() {
        return 'Default Layout';
    }

    getGrahaLibraryResetActionLabel() {
        return 'Reset Graha Library Position';
    }

    resetGrahaLibraryPosition() {
        if (!this.grahaLibrary) return;

        if (this.isDraggingLibrary) {
            this.isDraggingLibrary = false;
            this.setGrahaLibraryDragging(false);
            document.body.style.cursor = '';
        }

        ['left', 'top', 'right', 'bottom', 'transform', 'transition', 'height', 'min-height', 'max-height']
            .forEach((prop) => this.grahaLibrary.style.removeProperty(prop));

        this.grahaLibrary.querySelectorAll('.planet-item').forEach((item) => {
            item.style.removeProperty('transition');
        });

        const planetGrid = this.grahaLibrary.querySelector('.planet-grid');
        if (planetGrid) {
            planetGrid.style.removeProperty('max-height');
            planetGrid.style.removeProperty('overflow');
        }

        window.app?.refreshCanvasHints?.();
    }

    // --- Graha Library Floating UI ---
    setupLibraryEventListeners() {
        // Drag functionality for floating library
        const header = this.grahaLibrary.querySelector('.planet-library-header');

        // Desktop mouse events
        header.addEventListener('mousedown', (e) => this.handleLibraryDragStart(e));
        document.addEventListener('mousemove', (e) => this.handleLibraryDragMove(e));
        document.addEventListener('mouseup', () => this.handleLibraryDragEnd());

        // Mobile touch events
        header.addEventListener('touchstart', (e) => this.handleLibraryTouchStart(e));
        document.addEventListener('touchmove', (e) => this.handleLibraryTouchMove(e));
        document.addEventListener('touchend', () => this.handleLibraryTouchEnd());
    }

    setGrahaLibraryDragging(isDragging) {
        if (!this.grahaLibrary) return;
        this.grahaLibrary.classList.toggle('graha-library-dragging', isDragging);
    }

    handleLibraryTouchStart(e) {
        e.preventDefault();
        this.isDraggingLibrary = true;
        const touch = e.touches[0];
        this.dragStartX = touch.clientX;
        this.dragStartY = touch.clientY;
        const rect = this.grahaLibrary.getBoundingClientRect();
        this.initialX = rect.left;
        this.initialY = rect.top;

        // Store the current height to lock it during dragging
        this.initialHeight = this.grahaLibrary.offsetHeight;

        // Remove the transform that centers the library on mobile
        this.grahaLibrary.style.transform = 'none';
        this.grahaLibrary.style.transition = 'none';

        // Lock the height to prevent any changes
        this.grahaLibrary.style.height = this.initialHeight + 'px';
        this.grahaLibrary.style.minHeight = this.initialHeight + 'px';
        this.grahaLibrary.style.maxHeight = this.initialHeight + 'px';

        // Disable transitions on all Graha items to prevent height changes
        const planetItems = this.grahaLibrary.querySelectorAll('.planet-item');
        planetItems.forEach(item => {
            item.style.transition = 'none';
        });

        // Also lock the grid height
        const planetGrid = this.grahaLibrary.querySelector('.planet-grid');
        if (planetGrid) {
            planetGrid.style.maxHeight = planetGrid.offsetHeight + 'px';
            planetGrid.style.overflow = 'hidden';
        }

        this.setGrahaLibraryDragging(true);
    }

    handleLibraryTouchMove(e) {
        if (!this.isDraggingLibrary) return;
        e.preventDefault();
        const touch = e.touches[0];
        const deltaX = touch.clientX - this.dragStartX;
        const deltaY = touch.clientY - this.dragStartY;
        const newX = this.initialX + deltaX;
        const newY = this.initialY + deltaY;
        // Keep within viewport bounds
        const maxX = window.innerWidth - this.grahaLibrary.offsetWidth;
        const maxY = window.innerHeight - this.grahaLibrary.offsetHeight;
        const clampedX = Math.max(0, Math.min(newX, maxX));
        const clampedY = Math.max(0, Math.min(newY, maxY));
        this.grahaLibrary.style.left = clampedX + 'px';
        this.grahaLibrary.style.top = clampedY + 'px';
    }

    handleLibraryTouchEnd() {
        if (this.isDraggingLibrary) {
            this.isDraggingLibrary = false;

            // Keep the exact same height permanently to prevent any changes
            this.grahaLibrary.style.height = this.initialHeight + 'px';
            this.grahaLibrary.style.minHeight = this.initialHeight + 'px';
            this.grahaLibrary.style.maxHeight = this.initialHeight + 'px';

            // Re-enable transitions on Graha items
            const planetItems = this.grahaLibrary.querySelectorAll('.planet-item');
            planetItems.forEach(item => {
                item.style.transition = '';
            });

            // Keep grid height locked
            const planetGrid = this.grahaLibrary.querySelector('.planet-grid');
            if (planetGrid) {
                planetGrid.style.maxHeight = planetGrid.offsetHeight + 'px';
                planetGrid.style.overflow = 'hidden';
            }

            this.setGrahaLibraryDragging(false);

            // Don't restore transform - keep the library where user dragged it
        }
    }
    handleLibraryDragStart(e) {
        this.isDraggingLibrary = true;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        const rect = this.grahaLibrary.getBoundingClientRect();
        this.initialX = rect.left;
        this.initialY = rect.top;
        this.grahaLibrary.style.transition = 'none';
        this.setGrahaLibraryDragging(true);
        document.body.style.cursor = 'grabbing';
    }
    handleLibraryDragMove(e) {
        if (!this.isDraggingLibrary) return;
        const deltaX = e.clientX - this.dragStartX;
        const deltaY = e.clientY - this.dragStartY;
        const newX = this.initialX + deltaX;
        const newY = this.initialY + deltaY;
        // Keep within viewport bounds
        const maxX = window.innerWidth - this.grahaLibrary.offsetWidth;
        const maxY = window.innerHeight - this.grahaLibrary.offsetHeight;
        const clampedX = Math.max(0, Math.min(newX, maxX));
        const clampedY = Math.max(0, Math.min(newY, maxY));
        this.grahaLibrary.style.left = clampedX + 'px';
        this.grahaLibrary.style.top = clampedY + 'px';
    }
    handleLibraryDragEnd() {
        if (this.isDraggingLibrary) {
            this.isDraggingLibrary = false;
            this.grahaLibrary.style.transition = '';
            this.setGrahaLibraryDragging(false);
            document.body.style.cursor = '';
        }
    }

    // --- Graha Library and Drag-and-Drop ---
    createPlanetLibrary() {
        const library = document.getElementById('planet-library');
        if (!library) {
            console.error('Graha library container not found');
            return;
        }

        // Clear existing content
        library.innerHTML = '';

        Object.entries(this.pages[this.currentPage - 1]).forEach(([abbr, planet]) => {
            const planetItem = document.createElement('div');
            planetItem.className = 'planet-item';
            planetItem.textContent = planet.name;
            planetItem.draggable = true;
            planetItem.dataset.planet = abbr;

            // Add drag event listeners for desktop
            planetItem.addEventListener('dragstart', (e) => this.handleDragStart(e, abbr));
            planetItem.addEventListener('dragend', (e) => this.handleDragEnd(e));

            // Add touch event listeners for mobile
            planetItem.addEventListener('touchstart', (e) => this.handleTouchStart(e, abbr));
            planetItem.addEventListener('touchmove', (e) => this.handleTouchMove(e, abbr));
            planetItem.addEventListener('touchend', (e) => this.handleTouchEnd(e, abbr));

            library.appendChild(planetItem);
        });

        // Create page dots for desktop
        this.createPageDots();

        // Add swipe event listeners for mobile
        this.setupSwipeEvents();
    }
    setupDragAndDrop() {
        // Prevent default drag behaviors on the canvas
        const canvas = document.getElementById('canvas-container');
        if (canvas) {
            canvas.addEventListener('dragover', (e) => e.preventDefault());
            canvas.addEventListener('drop', (e) => this.handleDrop(e));
        }
    }
    handleDragStart(e, planetAbbr) {
        this.draggedPlanet = planetAbbr;
        e.dataTransfer.setData('text/plain', planetAbbr);
        e.dataTransfer.effectAllowed = 'copy';
        // Add visual feedback
        e.target.style.opacity = '0.5';
        e.target.style.transform = 'scale(0.9)';
        citranaDebug(`Started dragging Graha: ${planetAbbr}`);
    }
    handleDragEnd(e) {
        this.draggedPlanet = null;
        // Remove visual feedback
        e.target.style.opacity = '1';
        e.target.style.transform = 'scale(1)';
        citranaDebug('Drag ended');
    }

    // Mobile touch handlers
    handleTouchStart(e, planetAbbr) {
        e.preventDefault();
        e.stopPropagation();

        this.draggedPlanet = planetAbbr;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
        this.isDragging = false;

        // Create visual drag preview immediately for Safari
        this.createDragPreview(planetAbbr, e.touches[0].clientX, e.touches[0].clientY);

        // Add touch move listener to document for better Safari support
        document.addEventListener('touchmove', this.boundTouchMove = (e) => this.handleTouchMove(e, planetAbbr), {
            passive: false
        });
        document.addEventListener('touchend', this.boundTouchEnd = (e) => this.handleTouchEnd(e, planetAbbr), {
            passive: false
        });

        citranaDebug(`Touch started for Graha: ${planetAbbr}`);
    }

    handleTouchMove(e, planetAbbr) {
        e.preventDefault();
        e.stopPropagation();

        if (!this.draggedPlanet || this.draggedPlanet !== planetAbbr) return;

        const touch = e.touches[0];
        const deltaX = Math.abs(touch.clientX - this.touchStartX);
        const deltaY = Math.abs(touch.clientY - this.touchStartY);

        // Start dragging after a small movement threshold
        if (!this.isDragging && (deltaX > 5 || deltaY > 5)) {
            this.isDragging = true;
            citranaDebug('Started mobile drag');
        }

        if (this.dragPreview) {
            // Update drag preview position
            this.dragPreview.style.left = (touch.clientX - 25) + 'px';
            this.dragPreview.style.top = (touch.clientY - 25) + 'px';
        }
    }

    handleTouchEnd(e, planetAbbr) {
        e.preventDefault();
        e.stopPropagation();

        if (!this.draggedPlanet || this.draggedPlanet !== planetAbbr) return;

        if (this.isDragging) {
            // Handle drop
            const touch = e.changedTouches[0];
            this.handleMobileDrop(touch.clientX, touch.clientY);
        }

        // Clean up
        this.draggedPlanet = null;
        this.isDragging = false;
        this.removeDragPreview();

        // Remove document event listeners
        if (this.boundTouchMove) {
            document.removeEventListener('touchmove', this.boundTouchMove);
            this.boundTouchMove = null;
        }
        if (this.boundTouchEnd) {
            document.removeEventListener('touchend', this.boundTouchEnd);
            this.boundTouchEnd = null;
        }

        citranaDebug('Touch ended');
    }

    createDragPreview(planetAbbr, x, y) {
        // Remove existing preview
        this.removeDragPreview();

        // Get Graha info from current page or both pages
        const planetInfo = this.getPlanetInfo(planetAbbr);
        if (!planetInfo) {
            console.error(`Graha info not found for: ${planetAbbr}`);
            return;
        }

        // Create new preview
        this.dragPreview = document.createElement('div');
        this.dragPreview.className = 'planet-drag-preview';
        this.dragPreview.textContent = planetInfo.name;
        this.dragPreview.style.cssText = `
            position: fixed;
            left: ${x - 25}px;
            top: ${y - 25}px;
            width: 50px;
            height: 50px;
            background: white;
            border: 2px solid #000000;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            font-weight: bold;
            color: #000000;
            z-index: 10000;
            pointer-events: none;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            opacity: 0.9;
        `;

        document.body.appendChild(this.dragPreview);
    }

    removeDragPreview() {
        if (this.dragPreview) {
            this.dragPreview.remove();
            this.dragPreview = null;
        }
    }

    clearSelectedBhavaDropTarget() {
        this.chartTemplates?.clearDropTarget();
    }

    /** Dropped on a canvas without a chart: say what to do first. Returns true when it did. */
    askForChart() {
        if (this.chartTemplates?.getActiveTemplate()) {
            return false;
        }
        const step = window.app.contextMenu.isCanvasContextMenuEnabled() && CitranaDevice.hasFinePointer()
            ? 'Right-click the canvas'
            : 'Open Canvas Items (the layers icon in the zoom bar)';
        window.app.showAlertDialog(`${step} and choose a South or North Indian chart. Then drag your Graha into a Bhava.`, {
            title: 'Create a Chart First'
        });
        return true;
    }

    handleMobileDrop(x, y) {
        // Letting go over the library or a button is not a drop on the canvas
        const isOnCanvas = document.elementFromPoint(x, y)?.closest('#canvas-container');
        if (isOnCanvas && this.askForChart()) return;

        // Check for selected bhava first
        let targetHouse = this.chartTemplates?.getDropTarget();

        if (!targetHouse) {
            // Find Bhava based on touch position
            targetHouse = this.findHouseAtPosition(x, y);
        }

        if (targetHouse && this.draggedPlanet) {
            this.placePlanetInHouse(this.draggedPlanet, targetHouse);
            this.clearSelectedBhavaDropTarget();
            citranaDebug(`Mobile drop: Graha ${this.draggedPlanet} placed in Bhava ${targetHouse}`);
        }
    }

    findHouseAtPosition(clientX, clientY) {
        if (!this.chartTemplates) return null;
        return this.chartTemplates.findHouseAtClientPoint(clientX, clientY);
    }
    handleDrop(e) {
        e.preventDefault();
        if (!this.draggedPlanet) return;
        if (this.askForChart()) {
            this.draggedPlanet = null;
            return;
        }
        // Check for selected bhava (South or North Indian)
        let targetHouse = this.chartTemplates?.getDropTarget();
        if (!targetHouse) {
            const pointer = this.stage.getPointerPosition();
            if (pointer) {
                targetHouse = this.chartTemplates.findHouseAtPointer(pointer);
            }
            if (!targetHouse) {
                targetHouse = this.findHouseAtPosition(e.clientX, e.clientY);
            }
        }
        if (targetHouse) {
            this.placePlanetInHouse(this.draggedPlanet, targetHouse);
            this.clearSelectedBhavaDropTarget();
            citranaDebug(`Graha ${this.draggedPlanet} placed in Bhava ${targetHouse}`);
        } else {
            citranaDebug('No suitable Bhava found for Graha placement');
        }
        this.draggedPlanet = null;
    }
    placePlanetInHouse(planetAbbr, houseNumber) {
        if (!this.chartTemplates) {
            console.error('Chart templates not available');
            return;
        }
        this.chartTemplates.placePlanet(planetAbbr, houseNumber);
        window.app?.notifyCanvasContentCreated?.();
    }
    getPlanetInfo(abbr) {
        return this.pages.find((page) => Object.hasOwn(page, abbr))?.[abbr] ?? null;
    }

    // Paging methods
    createPageDots() {
        const library = document.getElementById('graha-library');
        if (!library) return;

        // Remove existing page dots
        const existingDots = library.querySelector('.page-dots');
        if (existingDots) {
            existingDots.remove();
        }

        // Create page dots container
        const dotsContainer = document.createElement('div');
        dotsContainer.className = 'page-dots';
        dotsContainer.setAttribute('role', 'tablist');
        dotsContainer.setAttribute('aria-label', 'Graha Library pages — swipe left or right to change page');

        const prevChevron = document.createElement('span');
        prevChevron.className = `page-dots-chevron page-dots-chevron-prev${this.currentPage <= 1 ? ' is-disabled' : ''}`;
        prevChevron.setAttribute('aria-hidden', 'true');
        prevChevron.innerHTML = '<i data-lucide="chevrons-left"></i>';

        const dotsTrack = document.createElement('div');
        dotsTrack.className = 'page-dots-track';

        const nextChevron = document.createElement('span');
        nextChevron.className = `page-dots-chevron page-dots-chevron-next${this.currentPage >= this.totalPages ? ' is-disabled' : ''}`;
        nextChevron.setAttribute('aria-hidden', 'true');
        nextChevron.innerHTML = '<i data-lucide="chevrons-right"></i>';

        // Create dots for each page
        for (let i = 1; i <= this.totalPages; i++) {
            const dot = document.createElement('div');
            dot.className = `page-dot ${i === this.currentPage ? 'active' : ''}`;
            dot.title = `Graha Library Page ${i} (${i})`;
            dot.setAttribute('aria-label', `Graha Library Page ${i}`);
            dot.addEventListener('click', () => this.goToPage(i));
            dotsTrack.appendChild(dot);
        }

        dotsContainer.append(prevChevron, dotsTrack, nextChevron);
        library.appendChild(dotsContainer);

        lucide.createIcons();
    }

    setupSwipeEvents() {
        if (this.pageDotsEl) {
            this.pageDotsEl.removeEventListener('touchstart', this.handleSwipeStart);
            this.pageDotsEl.removeEventListener('touchmove', this.handleSwipeMove);
            this.pageDotsEl.removeEventListener('touchend', this.handleSwipeEnd);
        }

        this.pageDotsEl = document.querySelector('#graha-library .page-dots');
        if (!this.pageDotsEl) {
            return;
        }

        this.handleSwipeStart = (e) => {
            this.swipeStartX = e.touches[0].clientX;
            this.swipeStartY = e.touches[0].clientY;
            this.isSwiping = false;
        };

        this.handleSwipeMove = (e) => {
            if (!this.swipeStartX) {
                return;
            }

            const deltaX = e.touches[0].clientX - this.swipeStartX;
            const deltaY = e.touches[0].clientY - this.swipeStartY;

            if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 20) {
                this.isSwiping = true;
                e.preventDefault();
            }
        };

        this.handleSwipeEnd = (e) => {
            if (!this.isSwiping || !this.swipeStartX) {
                this.swipeStartX = 0;
                this.swipeStartY = 0;
                this.isSwiping = false;
                return;
            }

            const deltaX = e.changedTouches[0].clientX - this.swipeStartX;
            const threshold = 40;

            if (Math.abs(deltaX) > threshold) {
                if (deltaX > 0 && this.currentPage > 1) {
                    this.goToPage(this.currentPage - 1);
                } else if (deltaX < 0 && this.currentPage < this.totalPages) {
                    this.goToPage(this.currentPage + 1);
                }
            }

            this.swipeStartX = 0;
            this.swipeStartY = 0;
            this.isSwiping = false;
        };

        this.pageDotsEl.addEventListener('touchstart', this.handleSwipeStart, {
            passive: true
        });
        this.pageDotsEl.addEventListener('touchmove', this.handleSwipeMove, {
            passive: false
        });
        this.pageDotsEl.addEventListener('touchend', this.handleSwipeEnd, {
            passive: true
        });
    }

    goToPage(pageNumber) {
        if (pageNumber < 1 || pageNumber > this.totalPages || pageNumber === this.currentPage) {
            return false;
        }

        this.currentPage = pageNumber;
        this.createPlanetLibrary();
        citranaDebug(`Switched to page ${pageNumber}`);
        return true;
    }
}