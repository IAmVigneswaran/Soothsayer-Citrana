/**
 * citrana-chart-grahas.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Grahas on the chart: drawing, selecting, editing, and dragging them
 */

/** Part of ChartTemplate: these functions are added to it in citrana-chart-commons.js. `this` is the chart. */
const CitranaChartGrahas = {
    /** Draw all Grahas of a Bhava again, below each other around its centre. */
    updatePlanetsInHouse(houseNumber) {
        const house = this.houses[houseNumber];
        if (!house) {
            return;
        }
        this.chartGroup.getChildren((node) => node._planetHouseNumber === houseNumber).forEach((node) => node.destroy());

        const gap = 4;
        const count = house.planets.length;
        const { largest, smallest } = this.settings.font;
        const fontSize = Math.max(smallest, largest - (count - 1) * 4);
        const totalHeight = count * fontSize + (count - 1) * gap;
        const centre = this.getCentre(house);
        house.planets.forEach((planet, i) => {
            const place = { x: centre.x, y: centre.y - totalHeight / 2 + i * (fontSize + gap) };
            this.drawPlanet(planet, houseNumber, place, fontSize);
        });

        this.restorePlanetSelectionInHouse(houseNumber);
        this.restoreLayerOrder();
        this.layer.batchDraw();
    },

    /**
     * Draw one Graha: its name, and a larger invisible area that is easier to click.
     * @param {{ x: number, y: number }} place - where the middle of the name belongs
     */
    drawPlanet(planet, houseNumber, place, fontSize) {
        const hitRect = new Konva.Rect({
            x: place.x - fontSize,
            y: place.y - fontSize / 2,
            width: fontSize * 2,
            height: fontSize,
            fill: 'rgba(0,0,0,0)',
            name: `planet-hit-${planet.id}`,
            listening: true
        });
        hitRect._planetHouseNumber = houseNumber;

        const planetText = new Konva.Text({
            x: place.x,
            y: place.y,
            text: planet.label,
            fontSize,
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontWeight: CitranaDevice.isMobileUA() ? 700 : 'bold',
            fill: planet.color || window.app.planetSystem.getPlanetInfo(planet.abbr)?.color || '#000',
            textDecoration: planet.retrograde ? 'underline' : '',
            name: `planet-${planet.abbr}-${houseNumber}-${planet.id}`,
            draggable: true,
            align: 'left',
            verticalAlign: 'top',
            offsetX: 0,
            offsetY: 0
        });
        planetText._planetHouseNumber = houseNumber;
        planetText._planetId = planet.id;
        planetText._textCentre = { ...place };

        // The size of the text is only certain a moment later
        const centreText = () => {
            planetText.x(place.x - planetText.width() / 2);
            planetText.y(place.y - planetText.height() / 2);
            if (this.selectedPlanet?.planetText === planetText) {
                CitranaSelection?.sync?.(planetText);
            }
            this.layer.batchDraw();
        };
        setTimeout(centreText, 10);

        this.bindPlanetEditing(planetText, planet, houseNumber, centreText);
        this.bindPlanetSelection(planetText, hitRect, planet, houseNumber);
        this.bindPlanetDragging(planetText, hitRect, planet, houseNumber);

        this.chartGroup.add(hitRect);
        this.chartGroup.add(planetText);
    },

    bindPlanetEditing(planetText, planet, houseNumber, centreText) {
        window.app?.drawingTools?.makePlanetTextEditable(planetText, (label, color, retrograde) => {
            const stored = this.houses[houseNumber]?.planets.find(({ id }) => id === planet.id);
            if (!stored) {
                return;
            }
            Object.assign(stored, { label, color, retrograde: !!retrograde });
            planetText.text(label);
            planetText.fill(color);
            planetText.textDecoration(retrograde ? 'underline' : '');
            setTimeout(centreText, 10);
            this.layer.batchDraw();
        });
    },

    bindPlanetSelection(planetText, hitRect, planet, houseNumber) {
        const select = () => this.selectPlanet(planetText, houseNumber, planet.abbr, planet.id);
        [hitRect, planetText].forEach((node) => {
            node.on('click tap', (e) => {
                e.cancelBubble = true;
                if (e.evt?.shiftKey && CitranaAspects.toggleWithSelection(this, planet)) {
                    return;
                }
                select();
            });
            node.on('contextmenu', (e) => {
                e.evt.preventDefault();
                e.evt.stopPropagation();
                select();
                window.app.contextMenu.showPlanetMenu(e.evt.clientX, e.evt.clientY, houseNumber, planet.abbr, planet.id);
            });
        });
    },

    /** Drag a Graha to another Bhava. Dropped anywhere else, it goes back to where it was. */
    bindPlanetDragging(planetText, hitRect, planet, houseNumber) {
        const findTarget = (event) => window.app?.chartTemplates?.resolveDropHouse({
            event,
            chartLocalX: planetText.x(),
            chartLocalY: planetText.y()
        }) ?? null;
        const isSelected = () => this.selectedPlanet?.planetText === planetText;

        let partner = null;
        const preview = (target) => {
            CitranaAspects.previewDrag(planet, target, this.previewPartner(partner, target === houseNumber ? null : target));
        };

        planetText.on('dragstart', () => {
            partner = this.findLinkedPartner(planet);
            preview(houseNumber);
            planetText.opacity(0.5);
            if (isSelected()) {
                CitranaSelection?.sync?.(planetText);
            }
            planetText.moveToTop();
            hitRect.moveToTop();
            this.layer.batchDraw();
        });

        planetText.on('dragmove', (e) => {
            preview(findTarget(e) ?? houseNumber);
            if (isSelected()) {
                CitranaSelection?.sync?.(planetText);
                hitRect.moveToTop();
                planetText.moveToTop();
                this.layer.batchDraw();
            }
        });

        planetText.on('dragend', (e) => {
            planetText.opacity(1);
            const target = findTarget(e);
            this.restoreLayerOrder();
            if (target && target !== houseNumber) {
                this.movePlanet(planet, houseNumber, target);
            } else {
                this.updatePlanetsInHouse(houseNumber);
                if (partner) {
                    this.updatePlanetsInHouse(partner.houseNumber);
                }
            }
            CitranaAspects.finishDrag(this, planet, target ?? houseNumber);
            this.layer.batchDraw();
        });
    },

    // --- Selection ---

    /** After a Bhava was drawn again, its selected Graha is a new text. */
    restorePlanetSelectionInHouse(houseNumber) {
        const selectedId = this.selectedPlanet?.id;
        if (!selectedId || this.selectedPlanet.houseNumber !== houseNumber) {
            return;
        }

        const planet = this.houses[houseNumber]?.planets?.find(({ id }) => id === selectedId);
        const planetText = this.chartGroup.findOne((node) => node.name()?.startsWith('planet-') && node._planetId === selectedId);
        if (!planet || !planetText) {
            this.clearSelectedPlanet();
            return;
        }

        // Also removes the outline of the text node that was just redrawn
        this.clearSelectedPlanet({ notify: false });
        this.selectPlanet(planetText, houseNumber, planet.abbr, selectedId);
    },

    selectPlanet(planetText, houseNumber, abbr, id) {
        window.app?.chartTemplates?.templates.filter((template) => template !== this).forEach((template) => {
            template.clearSelectedPlanet();
        });
        window.app?.drawingTools?.clearSelection?.();
        window.app?.drawingTools?.editUI?.hide?.();
        this.clearSelectedPlanet({ notify: false });

        const parent = planetText.getParent();
        if (parent) {
            CitranaSelection.attach(planetText, parent);
            parent.findOne((node) => node.name() === `planet-hit-${id}`)?.moveToTop();
            planetText.moveToTop();
        }

        this.selectedPlanet = { planetText, houseNumber, abbr, id };
        this.layer.batchDraw();
        window.app?.notifyCanvasSelectionChanged?.();
    },

    clearSelectedPlanet({ notify = true } = {}) {
        if (this.selectedPlanet?.planetText) {
            CitranaSelection?.detach?.(this.selectedPlanet.planetText);
        }
        this.selectedPlanet = null;
        this.layer.batchDraw();
        if (notify) {
            window.app?.notifyCanvasSelectionChanged?.();
        }
    }
};
