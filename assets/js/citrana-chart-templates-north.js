/**
 * citrana-chart-templates-north.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana 
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Handles North Indian chart layout and functionality
 */

class NorthIndianChartTemplate {
    constructor(stage, layer) {
        this.stage = stage;
        this.layer = layer;
        this.chartGroupNorth = null;
        this.tinyBoxGroupNorth = null;
        this.houseDataNorth = {};
        this.lagnaHouseNorth = 1;
        this._northIndicatorsVisible = true;
        this.selectedHouse = null; // Track selected Bhava for highlight

        if (stage && layer) {
            citranaDebug('North Indian Chart Template initialized with stage and layer');
        }
    }

    getStage() {
        return this.stage;
    }

    getLayer() {
        return this.layer;
    }

    getChartGroup() {
        return this.chartGroupNorth;
    }

    getHouseData() {
        return this.houseDataNorth;
    }

    findHouseAtChartPoint(px, py) {
        for (const hNum in this.houseDataNorth) {
            const h = this.houseDataNorth[hNum];
            if (h && h.points && NorthIndianChartTemplate.isPointInPolygon(h.points, px, py)) {
                return parseInt(hNum, 10);
            }
        }

        let closest = null;
        let closestDist = Infinity;
        for (const hNum in this.houseDataNorth) {
            const h = this.houseDataNorth[hNum];
            if (!h || !h.points) continue;
            const vertexCount = h.points.length / 2;
            let cx = 0;
            let cy = 0;
            for (let i = 0; i < h.points.length; i += 2) {
                cx += h.points[i];
                cy += h.points[i + 1];
            }
            cx /= vertexCount;
            cy /= vertexCount;
            const distance = Math.hypot(px - cx, py - cy);
            const threshold = Math.max(h.width, h.height) / 2;
            if (distance < threshold && distance < closestDist) {
                closestDist = distance;
                closest = parseInt(hNum, 10);
            }
        }
        return closest;
    }

    createNorthIndianChart(options = {}) {
        const { initialLagna = 1, skipZoomToFit = false } = options;

        if (!this.stage || !this.layer) {
            console.error('Stage or layer not initialized');
            return;
        }

        this.clearChart();

        this.lagnaHouseNorth = initialLagna;

        // Create chart group
        this.chartGroupNorth = new Konva.Group({
            name: 'north-indian-chart'
        });

        // Create separate group for rashi number boxes to ensure they render on top
        this.tinyBoxGroupNorth = new Konva.Group({
            name: 'rashi-number-boxes-group-north',
            listening: false
        });

        // Bhava definitions based on SVG polygon coordinates
        const houseDefinitionsNorth = [
            // Bhava 1 (Lagna) - Center diamond
            {
                number: 1,
                points: [239.28571, 1.19048, 120.23809, 120.23809, 239.28571, 239.28571, 358.33333, 120.23809],
                name: 'Lagna'
            },
            // Bhava 2
            {
                number: 2,
                points: [1.19048, 1.19048, 239.28571, 1.19048, 120.23809, 120.23809],
                name: 'Dhan'
            },
            // Bhava 3
            {
                number: 3,
                points: [1.19048, 1.19048, 1.19048, 239.28571, 120.23809, 120.23809],
                name: 'Sahaj'
            },
            // Bhava 4
            {
                number: 4,
                points: [120.23809, 120.23809, 1.19048, 239.28571, 120.23809, 358.33333, 239.28571, 239.28571],
                name: 'Bandhu'
            },
            // Bhava 5
            {
                number: 5,
                points: [1.19048, 239.28571, 120.23809, 358.33333, 1.19048, 477.38095],
                name: 'Putra'
            },
            // Bhava 6
            {
                number: 6,
                points: [239.28571, 477.38095, 120.23809, 358.33333, 1.19048, 477.38095],
                name: 'Ripu'
            },
            // Bhava 7
            {
                number: 7,
                points: [239.28571, 477.38095, 120.23809, 358.33333, 239.28571, 239.28571, 358.33333, 358.33333],
                name: 'Kalatra'
            },
            // Bhava 8
            {
                number: 8,
                points: [239.28571, 477.38095, 358.33333, 358.33333, 477.38095, 477.38095],
                name: 'Mrit'
            },
            // Bhava 9
            {
                number: 9,
                points: [358.33333, 358.33333, 477.38095, 477.38095, 477.38095, 239.28571],
                name: 'Bhagya'
            },
            // Bhava 10
            {
                number: 10,
                points: [358.33333, 358.33333, 477.38095, 239.28571, 358.33333, 120.23809, 239.28571, 239.28571],
                name: 'Karma'
            },
            // Bhava 11
            {
                number: 11,
                points: [477.38095, 239.28571, 358.33333, 120.23809, 477.38095, 1.19048],
                name: 'Labha'
            },
            // Bhava 12 (Vyaya)
            {
                number: 12,
                points: [358.33333, 120.23809, 477.38095, 1.19048, 239.28571, 1.19048],
                name: 'Vyaya'
            }
        ];

        // Global offset for rashi number boxes - adjust these values to move all rashi number boxes
        const globalOffsetNorth = {
            x: 8, // Adjust X offset (positive = right, negative = left)
            y: 8 // Adjust Y offset (positive = down, negative = up)
        };

        // Exact rashi number box positions from reference SVG - treated as individual elements
        // These positions are fixed and independent of Bhava polygons
        const tinyBoxPositionsNorth = {
            1: {
                x: 230.8155 + globalOffsetNorth.x,
                y: 209.75027 + globalOffsetNorth.y
            }, // center diamond
            2: {
                x: 111.8155 + globalOffsetNorth.x,
                y: 87.72997 + globalOffsetNorth.y
            }, // top left triangle
            3: {
                x: 90.53612 + globalOffsetNorth.x,
                y: 111.8155 + globalOffsetNorth.y
            }, // top left corner
            4: {
                x: 208.55092 + globalOffsetNorth.x,
                y: 230.8155 + globalOffsetNorth.y
            }, // left side
            5: {
                x: 252.67113 + globalOffsetNorth.x,
                y: 230.8155 + globalOffsetNorth.y
            }, // right side
            6: {
                x: 230.8155 + globalOffsetNorth.x,
                y: 254.56586 + globalOffsetNorth.y
            }, // bottom center
            7: {
                x: 90.53612 + globalOffsetNorth.x,
                y: 349.8655 + globalOffsetNorth.y
            }, // bottom left
            8: {
                x: 111.7655 + globalOffsetNorth.x,
                y: 373.90103 + globalOffsetNorth.y
            }, // bottom left corner
            9: {
                x: 349.8655 + globalOffsetNorth.x,
                y: 371.49796 + globalOffsetNorth.y
            }, // bottom right
            10: {
                x: 371.09488 + globalOffsetNorth.x,
                y: 349.8155 + globalOffsetNorth.y
            }, // bottom right corner
            11: {
                x: 371.09488 + globalOffsetNorth.x,
                y: 111.7655 + globalOffsetNorth.y
            }, // top right corner
            12: {
                x: 349.8155 + globalOffsetNorth.x,
                y: 90.13304 + globalOffsetNorth.y
            } // top right
        };

        // Save the original positions
        const originalTinyBoxPositionsNorth = {
            ...tinyBoxPositionsNorth
        };

        tinyBoxPositionsNorth[5] = originalTinyBoxPositionsNorth[7];
        tinyBoxPositionsNorth[6] = originalTinyBoxPositionsNorth[8];
        tinyBoxPositionsNorth[7] = originalTinyBoxPositionsNorth[6];
        tinyBoxPositionsNorth[8] = originalTinyBoxPositionsNorth[9];
        tinyBoxPositionsNorth[9] = originalTinyBoxPositionsNorth[10];
        tinyBoxPositionsNorth[10] = originalTinyBoxPositionsNorth[5];

        houseDefinitionsNorth.forEach((houseDefNorth) => {
            const houseNumberNorth = houseDefNorth.number;

            // Create Bhava polygon
            const housePolygonNorth = new Konva.Line({
                points: houseDefNorth.points,
                stroke: '#374151',
                strokeWidth: 2,
                fill: '#ffffff', // Ensure fill is white for hit detection
                closed: true,
                lineJoin: 'round',
                lineCap: 'round',
                name: `house-${houseNumberNorth}`,
                listening: true
            });

            // Make the polygon selectable by listening to click events
            housePolygonNorth.on('mousedown', (e) => {
                this.clearSelectedPlanet();
                this.highlightHouse(houseNumberNorth);
                window.selectedBhavaNorth = houseNumberNorth;
                citranaDebug('[SELECT] North Indian Chart Bhava selected:', houseNumberNorth);
            });

            housePolygonNorth.on('click', (e) => {
                this.clearSelectedPlanet();
                this.highlightHouse(houseNumberNorth);
                window.selectedBhavaNorth = houseNumberNorth;
                citranaDebug('[SELECT] North Indian Chart Bhava selected via click:', houseNumberNorth);
            });

            // Add touch support for mobile selection
            housePolygonNorth.on('tap', (e) => {
                this.clearSelectedPlanet();
                this.highlightHouse(houseNumberNorth);
                window.selectedBhavaNorth = houseNumberNorth;
                citranaDebug('[SELECT] North Indian Chart Bhava selected via touch:', houseNumberNorth);
            });

            // Add right-click event for context menu
            housePolygonNorth.on('contextmenu', (e) => {
                e.evt.preventDefault();
                e.evt.stopPropagation();
                this.highlightHouse(houseNumberNorth);
                window.app.contextMenu.showHouseMenu(e.evt.clientX, e.evt.clientY, houseNumberNorth);
            });

            // Store Bhava data
            const centerXNorth = houseDefNorth.points.reduce((sum, val, index) => index % 2 === 0 ? sum + val : sum, 0) / (houseDefNorth.points.length / 2);
            const centerYNorth = houseDefNorth.points.reduce((sum, val, index) => index % 2 === 1 ? sum + val : sum, 0) / (houseDefNorth.points.length / 2);
            this.houseDataNorth[houseNumberNorth] = {
                x: centerXNorth,
                y: centerYNorth,
                width: 100, // Approximate for hit detection
                height: 100, // Approximate for hit detection
                planets: [],
                points: houseDefNorth.points,
                housePolygonNorth: housePolygonNorth
            };

            // Add Bhava polygon to chart group
            this.chartGroupNorth.add(housePolygonNorth);
        });

        // Create rashi number boxes as individual elements with exact positions
        const rashiNumberBoxSizeNorth = 17; // Match the reference SVG size (16.95)

        Object.entries(tinyBoxPositionsNorth).forEach(([houseNumberNorth, positionNorth]) => {
            const houseNumNorth = parseInt(houseNumberNorth);
            const uniqueId = `${houseNumNorth}NRB`;

            // Create rashi number box
            const rashiNumberBoxNorth = new Konva.Rect({
                x: positionNorth.x - rashiNumberBoxSizeNorth / 2,
                y: positionNorth.y - rashiNumberBoxSizeNorth / 2,
                width: rashiNumberBoxSizeNorth,
                height: rashiNumberBoxSizeNorth,
                fill: '#000000',
                cornerRadius: 4,
                name: `RashiNumberBoxNorth${houseNumNorth}`,
                id: uniqueId,
                listening: false
            });

            // Create Rashi text
            const rashiNumberTextNorth = new Konva.Text({
                x: positionNorth.x - rashiNumberBoxSizeNorth / 2,
                y: positionNorth.y - rashiNumberBoxSizeNorth / 2,
                width: rashiNumberBoxSizeNorth,
                height: rashiNumberBoxSizeNorth,
                text: '',
                fontSize: 10,
                fontFamily: 'Arial',
                fontWeight: 'bold',
                fill: '#ffffff',
                align: 'center',
                verticalAlign: 'middle',
                name: `RashiNumberTextNorth${houseNumNorth}`,
                id: uniqueId,
                listening: false
            });

            citranaDebug(`Created Rashi text element with name: RashiNumberTextNorth${houseNumNorth}`);

            // Add to rashi number box group
            this.tinyBoxGroupNorth.add(rashiNumberBoxNorth);
            this.tinyBoxGroupNorth.add(rashiNumberTextNorth);
        });

        // Rashi boxes render above the chart; listening is off so clicks reach Bhavas and Grahas below
        this.layer.add(this.chartGroupNorth);
        this.layer.add(this.tinyBoxGroupNorth);
        this.chartGroupNorth.moveToTop();
        this.tinyBoxGroupNorth.moveToTop();
        this.layer.batchDraw();

        citranaDebug('North Indian chart created with rashi number boxes (display only)');

        // Call renumberHouses to set correct Rashi numbers based on Lagna and First Bhava
        this.renumberHouses();
        this.applyNorthIndicatorsPreference();
        this.syncNorthChartLayerOrder();

        if (!skipZoomToFit) {
            this.zoomToFit();
        }

        citranaDebug('North Indian chart created');

        // Do not add or handle the center label anymore.
    }

    /**
     * Grahas above Bhava polygons; rashi boxes above chart; annotations above rashi boxes.
     */
    syncNorthChartLayerOrder() {
        if (!this.chartGroupNorth || !this.tinyBoxGroupNorth) {
            return;
        }

        this.chartGroupNorth.getChildren((node) => {
            const name = node.name();
            return name && (name.startsWith('planet-') || name.startsWith('planet-hit-'));
        }).forEach((node) => node.moveToTop());

        this.chartGroupNorth.moveToTop();
        this.tinyBoxGroupNorth.moveToTop();
        window.app?.drawingTools?.raiseDrawingsAboveChart?.();
    }

    highlightHouse(houseNumber) {
        // Remove highlight from previous
        if (this.selectedHouse && this.houseDataNorth[this.selectedHouse]) {
            this.houseDataNorth[this.selectedHouse].housePolygonNorth.fill('#ffffff');
        }
        // Highlight new
        if (this.houseDataNorth[houseNumber]) {
            this.houseDataNorth[houseNumber].housePolygonNorth.fill('#f3f4f6'); // Light grey highlight
            this.selectedHouse = houseNumber;
            this.layer.batchDraw();
        }
        window.app?.notifyCanvasSelectionChanged?.();
    }

    clearHighlight() {
        if (this.selectedHouse && this.houseDataNorth[this.selectedHouse]) {
            this.houseDataNorth[this.selectedHouse].housePolygonNorth.fill('#ffffff');
            this.selectedHouse = null;
            this.layer.batchDraw();
        }
        window.app?.notifyCanvasSelectionChanged?.();
    }

    setLagnaHouse(houseNumber, options = {}) {
        const { skipSnapshot = false } = options;
        citranaDebug('North Indian Chart - setLagnaHouse called with Bhava number:', houseNumber);
        citranaDebug('Previous Lagna Bhava:', this.lagnaHouseNorth);

        this.lagnaHouseNorth = houseNumber;

        citranaDebug('New Lagna Bhava set to:', this.lagnaHouseNorth);
        citranaDebug('Calling renumberHouses() to update Rashi numbers...');

        this.renumberHouses();
        this.clearHighlight();

        // Reposition all Grahas based on their stored Rashi numbers
        this.repositionPlanetsForNewLagna();

        const lagnaSignName = CitranaRashis.getName(houseNumber);

        citranaDebug(`North Indian Chart - Lagna successfully set to Bhava ${houseNumber} (${lagnaSignName})`);
        citranaDebug('Chart should now display updated Rashi numbers for the new Lagna');
        citranaDebug('All Grahas have been repositioned to their correct Rashis');
        this.applyNorthIndicatorsPreference();
        if (!skipSnapshot && window.app?.recordHistory) window.app.recordHistory('Set Lagna');
    }

    /**
     * Show or hide rashi/bhava number boxes (tiny black boxes) on the North Indian chart.
     * @param {boolean} visible
     */
    setNorthIndicatorsVisible(visible) {
        this._northIndicatorsVisible = visible;
        if (this.tinyBoxGroupNorth) {
            this.tinyBoxGroupNorth.visible(visible);
            this.layer?.batchDraw();
        }
    }

    /** Apply user preference from app.options (default: indicators visible). */
    applyNorthIndicatorsPreference() {
        const hide = window.app?.options?.northHideIndicators === true;
        this.setNorthIndicatorsVisible(!hide);
    }

    /**
     * Get the Rashi number for a given Bhava with the current Lagna
     * @param {number} houseNumber - The Bhava number (1-12)
     * @returns {number} The Rashi number (1-12)
     */
    getRashiNumberForHouse(houseNumber) {
        return ((houseNumber + this.lagnaHouseNorth - 2) % 12) + 1;
    }

    /**
     * Get the Bhava number for a given Rashi with the current Lagna
     * @param {number} rashiNumber - The Rashi number (1-12)
     * @returns {number} The Bhava number (1-12)
     */
    getHouseNumberForRashi(rashiNumber) {
        // Reverse the formula: Bhava = ((rashi - lagna + 1) % 12) + 1
        let houseNumber = ((rashiNumber - this.lagnaHouseNorth + 1) % 12);
        if (houseNumber <= 0) houseNumber += 12;
        return houseNumber;
    }

    /**
     * Reposition all Grahas to their correct Bhavas based on their stored Rashi numbers
     * This is called when the Lagna changes to ensure Grahas stay in their Rashis
     */
    repositionPlanetsForNewLagna() {
        citranaDebug('Repositioning Grahas for new Lagna...');

        // Collect all Grahas with their Rashi numbers
        const allPlanets = [];
        for (const houseNum in this.houseDataNorth) {
            const house = this.houseDataNorth[houseNum];
            if (house.planets && house.planets.length > 0) {
                house.planets.forEach(planet => {
                    if (planet.rashiNumber) {
                        allPlanets.push({
                            ...planet,
                            currentHouse: parseInt(houseNum)
                        });
                    }
                });
            }
        }

        citranaDebug(`Found ${allPlanets.length} Grahas to reposition`);

        // Clear all Grahas from current positions
        for (const houseNum in this.houseDataNorth) {
            this.houseDataNorth[houseNum].planets = [];
        }

        // Reposition each Graha to its correct Bhava based on Rashi
        allPlanets.forEach(planet => {
            const newHouseNumber = this.getHouseNumberForRashi(planet.rashiNumber);
            citranaDebug(`Planet ${planet.abbr} (Rashi ${planet.rashiNumber}) moving from Bhava ${planet.currentHouse} to Bhava ${newHouseNumber}`);

            // Add Graha to new Bhava
            const house = this.houseDataNorth[newHouseNumber];
            if (house) {
                if (!house.planets) house.planets = [];
                house.planets.push({
                    abbr: planet.abbr,
                    label: planet.label,
                    id: planet.id,
                    rashiNumber: planet.rashiNumber,
                    color: planet.color,
                    retrograde: planet.retrograde || false
                });
            }

            // A selected Graha stays selected in its new Bhava
            if (this.selectedPlanet?.id === planet.id) {
                this.selectedPlanet.houseNumber = newHouseNumber;
            }
        });

        // Update visual representation for all Bhavas
        for (const houseNum in this.houseDataNorth) {
            this.updatePlanetsInHouse(parseInt(houseNum));
        }

        this.layer.batchDraw();
        citranaDebug('Graha repositioning completed');
    }



    /**
     * Updates the Rashi numbers in the North Indian chart for any Lagna.
     * Uses the universal formula:
     *   Rashi = ((house + lagna - 2) % 12) + 1
     * Where:
     *   - house: the logical house number (1-12, matches the visual box after swapping)
     *   - lagna: the current Lagna (1-12)
     * This formula works for all 12 Lagnas and ensures correct Rashi numbering in every box.
     */
    renumberHouses() {
        for (let house = 1; house <= 12; house++) {
            const rashiNumber = ((house + this.lagnaHouseNorth - 2) % 12) + 1;
            citranaDebug(`renumberHouses: house=${house}, lagna=${this.lagnaHouseNorth}, rashi=${rashiNumber}`);
            const rashiText = this.tinyBoxGroupNorth?.findOne(`[name="RashiNumberTextNorth${house}"]`);
            if (rashiText) {
                rashiText.text(rashiNumber.toString());
            } else {
                const foundElement = this.tinyBoxGroupNorth?.children.find(child => child.name() === `RashiNumberTextNorth${house}`);
                if (foundElement) {
                    foundElement.text(rashiNumber.toString());
                }
            }
        }
        this.layer.batchDraw();
    }

    clearChart() {
        if (this.chartGroupNorth) {
            this.chartGroupNorth.destroy();
            this.chartGroupNorth = null;
        }
        if (this.tinyBoxGroupNorth) {
            this.tinyBoxGroupNorth.destroy();
            this.tinyBoxGroupNorth = null;
        }
        this.houseDataNorth = {};
        this.selectedHouse = null;

        // Reset stage scale and position
        if (this.stage) {
            this.stage.scale({
                x: 1,
                y: 1
            });
            this.stage.position({
                x: 0,
                y: 0
            });
            this.stage.batchDraw();
        }

        citranaDebug('North Indian chart cleared');
    }

    zoomToFit() {
        if (!this.stage || !this.chartGroupNorth) return;

        const stageWidth = this.stage.width();
        const stageHeight = this.stage.height();

        // Get the chart bounds in local coordinates (not screen coordinates)
        const chartBounds = this.chartGroupNorth.getClientRect();

        // Convert screen bounds to local bounds
        const scale = this.stage.scaleX();
        const stagePos = this.stage.position();
        const localBounds = {
            x: (chartBounds.x - stagePos.x) / scale,
            y: (chartBounds.y - stagePos.y) / scale,
            width: chartBounds.width / scale,
            height: chartBounds.height / scale
        };

        // Detect mobile vs desktop
        const isMobile = CitranaDevice.isCompactViewport();
        const extraTopMargin = isMobile ? 20 : -50;
        let newScale;
        if (isMobile) {
            newScale = 0.82;
        } else {
            const scaleFactor = 0.7;
            const scaleX = (stageWidth * scaleFactor) / localBounds.width;
            const scaleY = (stageHeight * scaleFactor) / localBounds.height;
            newScale = Math.min(scaleX, scaleY, 2);
        }

        this.stage.scale({
            x: newScale,
            y: newScale
        });

        // Center the chart, but add extra top margin for the label
        const chartCenter = {
            x: localBounds.x + localBounds.width / 2,
            y: localBounds.y + localBounds.height / 2
        };
        const stageCenter = {
            x: stageWidth / 2,
            y: (stageHeight / 2) + (extraTopMargin / 2)
        };
        const newPos = {
            x: stageCenter.x - chartCenter.x * newScale,
            y: stageCenter.y - chartCenter.y * newScale - extraTopMargin
        };
        this.stage.position(newPos);
        this.stage.batchDraw();

        citranaDebug('North Indian zoomToFit - scale:', newScale, 'position:', newPos, 'extraTopMargin:', extraTopMargin);
    }

    extractSerializablePlanets(houseData = this.houseDataNorth) {
        const planetsByHouse = {};
        for (const houseNum in houseData) {
            const planets = houseData[houseNum]?.planets;
            if (!Array.isArray(planets) || planets.length === 0) continue;
            const serialized = planets
                .filter((planet) => planet && typeof planet.abbr === 'string')
                .map((planet) => ({
                    abbr: planet.abbr,
                    label: planet.label || planet.abbr,
                    id: planet.id,
                    color: planet.color,
                    rashiNumber: planet.rashiNumber,
                    retrograde: !!planet.retrograde
                }));
            if (serialized.length > 0) {
                planetsByHouse[houseNum] = serialized;
            }
        }
        return planetsByHouse;
    }

    parseSavedPlanets(data) {
        if (data.planetsByHouse) {
            return data.planetsByHouse;
        }
        return this.extractSerializablePlanets(data.houseData || {});
    }

    restoreSavedPlanets(planetsByHouse, skipSnapshot = true) {
        for (const houseNum in planetsByHouse) {
            const fallbackHouse = parseInt(houseNum, 10);
            for (const planet of planetsByHouse[houseNum]) {
                const rashiNumber = planet.rashiNumber || this.getRashiNumberForHouse(fallbackHouse);
                const targetHouse = this.getHouseNumberForRashi(rashiNumber);
                this.addPlanetToHouse(
                    planet.abbr,
                    targetHouse,
                    planet.label,
                    planet.id,
                    rashiNumber,
                    !!planet.retrograde,
                    skipSnapshot,
                    planet.color
                );
            }
        }
    }

    getChartData() {
        return {
            chartType: 'north-indian',
            lagnaHouse: this.lagnaHouseNorth,
            planetsByHouse: this.extractSerializablePlanets()
        };
    }

    loadChartData(data) {
        if (!data || data.chartType !== 'north-indian') return;

        try {
            const lagnaHouse = data.lagnaHouse || 1;
            const planetsByHouse = this.parseSavedPlanets(data);

            this.createNorthIndianChart({ initialLagna: lagnaHouse, skipZoomToFit: true });
            this.restoreSavedPlanets(planetsByHouse, true);
            this.setLagnaHouse(lagnaHouse, { skipSnapshot: true });

            citranaDebug('North Indian chart data loaded successfully');
        } catch (error) {
            console.error('Error loading North Indian chart data:', error);
        }
    }

    clearAllPlanets() {
        for (const houseNum in this.houseDataNorth) {
            this.houseDataNorth[houseNum].planets = [];
            this.updatePlanetsInHouse(parseInt(houseNum, 10));
        }
        this.layer.batchDraw();
        citranaDebug('All Grahas cleared from North Indian chart');
    }

    // --- Robust Graha Management ---
    addPlanetToHouse(planetAbbr, houseNumber, label = null, id = null, existingRashiNumber = null, existingRetrograde = null, skipSnapshot = false, color = null) {
        const house = this.houseDataNorth[houseNumber];
        if (!house) return;
        if (!house.planets) house.planets = [];
        // Use unique ID for each Graha instance
        const planetId = id || (Date.now().toString(36) + Math.random().toString(36).substr(2, 5));

        // Restoring a saved Graha keeps its stored Rashi
        // Otherwise (new or dragged), calculate the Rashi number for this Bhava with current Lagna
        const rashiNumber = existingRashiNumber || this.getRashiNumberForHouse(houseNumber);

        // Get Graha color
        const planet = window.app.planetSystem.getPlanetInfo(planetAbbr);
        const planetColor = color || (planet ? planet.color : '#000000');
        let resolvedLabel = label || planetAbbr;
        let resolvedRetrograde = existingRetrograde ?? false;
        if (resolvedLabel.includes('ᵣ')) {
            resolvedRetrograde = true;
            resolvedLabel = resolvedLabel.replace(/ᵣ/g, '');
        }

        house.planets.push({
            abbr: planetAbbr,
            label: resolvedLabel,
            id: planetId,
            rashiNumber: rashiNumber, // Store the Rashi number when Graha is placed
            color: planetColor,
            retrograde: resolvedRetrograde
        });
        this.updatePlanetsInHouse(houseNumber);
        if (!skipSnapshot && window.app?.recordHistory) window.app.recordHistory('Add Graha');
        citranaDebug(`[ADD] Graha ${planetAbbr} (id=${planetId}) added to Bhava ${houseNumber} in Rashi ${rashiNumber}`);
    }

    removePlanetFromHouseById(houseNumber, planetId, skipSnapshot = false) {
        const house = this.houseDataNorth[houseNumber];
        if (!house || !house.planets) return;
        house.planets = house.planets.filter((planet) => planet.id !== planetId);
        this.updatePlanetsInHouse(houseNumber);
        this.layer.batchDraw();
        this.clearSelectedPlanet && this.clearSelectedPlanet();
        if (!skipSnapshot && window.app?.recordHistory) window.app.recordHistory('Remove Graha');
    }

    updatePlanetsInHouse(houseNumber) {
        const house = this.houseDataNorth[houseNumber];
        if (!house) return;
        // Remove all existing Graha texts and hit areas for this Bhava
        this.chartGroupNorth.getChildren(node => node._planetHouseNumber === houseNumber).forEach(node => node.destroy());
        // Calculate font size based on number of Grahas
        const n = house.planets.length;
        const BASE_FONT = 20;
        const MIN_FONT = 10;
        const STEP = 4;
        const fontSize = Math.max(MIN_FONT, BASE_FONT - (n - 1) * STEP);
        // Perfectly center all Graha texts both horizontally and vertically in the Bhava
        const totalHeight = n * fontSize + (n - 1) * 4;
        const startY = house.y - totalHeight / 2;
        house.planets.forEach((planetObj, i) => {
            const planet = window.app.planetSystem.getPlanetInfo(planetObj.abbr);
            const planetY = startY + i * (fontSize + 4);

            // Add a transparent rectangle for easier hit area
            const hitRect = new Konva.Rect({
                x: house.x - fontSize,
                y: planetY - fontSize / 2,
                width: fontSize * 2,
                height: fontSize,
                fill: 'rgba(0,0,0,0)',
                name: `planet-hit-${planetObj.id}`,
                listening: true
            });
            hitRect._planetHouseNumber = houseNumber;
            // The Graha text - perfectly centered
            const isMobile = CitranaDevice.isMobileUA();
            const planetText = new Konva.Text({
                x: house.x,
                y: planetY,
                text: planetObj.label,
                fontSize: fontSize,
                fontFamily: 'Arial Black, Arial, sans-serif',
                fontWeight: isMobile ? 700 : 'bold',
                fill: planetObj.color || (planet ? planet.color : '#000'),
                textDecoration: planetObj.retrograde ? 'underline' : '',
                name: `planet-${planetObj.abbr}-${houseNumber}-${planetObj.id}`,
                draggable: true,
                align: 'left',
                verticalAlign: 'top',
                offsetX: 0,
                offsetY: 0,
            });

            // Calculate exact center position
            const centrePlanetText = () => {
                const textWidth = planetText.width();
                const textHeight = planetText.height();
                planetText.x(house.x - textWidth / 2);
                planetText.y(planetY - textHeight / 2);
                if (this.selectedPlanet?.planetText === planetText) {
                    CitranaSelection?.sync?.(planetText);
                }
                this.layer.batchDraw();
            };
            setTimeout(centrePlanetText, 10);

            planetText._planetHouseNumber = houseNumber;
            planetText._planetId = planetObj.id;
            planetText._textCentre = { x: house.x, y: planetY };

            // Make Graha text editable with live preview
            if (window.app && window.app.drawingTools) {
                window.app.drawingTools.makePlanetTextEditable(planetText, (newLabel, newColor, newRetrograde) => {
                    // Update the Graha label in the Bhava data
                    const planetIndex = house.planets.findIndex(p => p.id === planetObj.id);
                    if (planetIndex !== -1) {
                        house.planets[planetIndex].label = newLabel;
                        house.planets[planetIndex].color = newColor;
                        house.planets[planetIndex].retrograde = !!newRetrograde;
                        // Update the Graha text and color
                        planetText.text(newLabel);
                        planetText.fill(newColor);
                        planetText.textDecoration(newRetrograde ? 'underline' : '');

                        // Re-center the text after editing
                        setTimeout(centrePlanetText, 10);

                        this.layer.batchDraw();
                        citranaDebug(`Planet ${planetObj.abbr} updated - Label: ${newLabel}, Color: ${newColor}`);
                    }
                });
            }
            // Selection logic
            const selectHandler = (e) => {
                e.cancelBubble = true;
                if (e.evt?.shiftKey && CitranaAspects.toggleWithSelection(this, planetObj)) {
                    return;
                }
                this.selectPlanet && this.selectPlanet(planetText, houseNumber, planetObj.abbr, planetObj.id);
            };
            hitRect.on('click', selectHandler);
            hitRect.on('tap', selectHandler);
            planetText.on('click', selectHandler);
            planetText.on('tap', selectHandler);
            // Right-click context menu
            const contextHandler = (e) => {
                e.evt.preventDefault();
                e.evt.stopPropagation();
                this.selectPlanet && this.selectPlanet(planetText, houseNumber, planetObj.abbr, planetObj.id);
                window.app.contextMenu.showPlanetMenu(e.evt.clientX, e.evt.clientY, houseNumber, planetObj.abbr, planetObj.id);
            };
            hitRect.on('contextmenu', contextHandler);
            planetText.on('contextmenu', contextHandler);

            // Drag-and-drop between bhavas
            planetText.on('dragstart', () => {
                CitranaAspects.previewDrag(planetObj, houseNumber);
                planetText.opacity(0.5);
                if (this.selectedPlanet?.planetText === planetText) {
                    CitranaSelection?.sync?.(planetText);
                }
                planetText.moveToTop();
                hitRect.moveToTop();
                this.layer.batchDraw();
                citranaDebug(`[DRAGSTART] Graha ${planetObj.abbr} (id=${planetObj.id}) from Bhava ${houseNumber} in Rashi ${planetObj.rashiNumber}`);
            });
            planetText.on('dragmove', (e) => {
                CitranaAspects.previewDrag(planetObj, window.app?.chartTemplates?.resolveDropHouse({
                    event: e,
                    chartLocalX: planetText.x(),
                    chartLocalY: planetText.y()
                }) ?? houseNumber);
                if (this.selectedPlanet?.planetText === planetText) {
                    CitranaSelection?.sync?.(planetText);
                    hitRect.moveToTop();
                    planetText.moveToTop();
                    this.layer.batchDraw();
                }
            });
            planetText.on('dragend', (e) => {
                planetText.opacity(1);
                this.layer.batchDraw();

                const coordinator = window.app?.chartTemplates;
                const targetHouse = coordinator?.resolveDropHouse({
                    event: e,
                    chartLocalX: planetText.x(),
                    chartLocalY: planetText.y()
                }) ?? null;

                // Restore z-order: Grahas and rashi boxes above Bhavas; annotations stay on top
                this.syncNorthChartLayerOrder();
                this.layer.batchDraw();
                if (targetHouse && targetHouse !== houseNumber) {
                    // Move Graha to new Bhava by ID, keeping its colour; it takes the Rashi of that Bhava
                    this.removePlanetFromHouseById(houseNumber, planetObj.id, true);
                    this.addPlanetToHouse(planetObj.abbr, targetHouse, planetObj.label, planetObj.id, null, planetObj.retrograde, true, planetObj.color);
                    if (window.app?.recordHistory) window.app.recordHistory('Move Graha');
                    citranaDebug(`[DROP] Planet ${planetObj.abbr} (id=${planetObj.id}) moved to Bhava ${targetHouse}, Rashi ${this.getRashiNumberForHouse(targetHouse)}`);
                } else {
                    // Snap back to original position
                    this.updatePlanetsInHouse(houseNumber);
                    citranaDebug(`[SNAPBACK] Planet ${planetObj.abbr} (id=${planetObj.id})`);
                }
                CitranaAspects.finishDrag(this, planetObj, targetHouse ?? houseNumber);
                this.layer.batchDraw();
            });
            this.chartGroupNorth.add(hitRect);
            this.chartGroupNorth.add(planetText);
            hitRect.moveToTop();
            planetText.moveToTop();
        });
        // Do NOT move the Bhava polygon to the top here!
        this.restorePlanetSelectionInHouse(houseNumber);
        this.syncNorthChartLayerOrder();
        this.layer.batchDraw();
    }

    restorePlanetSelectionInHouse(houseNumber) {
        const selectedId = this.selectedPlanet?.id;
        const selectedHouse = this.selectedPlanet?.houseNumber;
        if (!selectedId || selectedHouse !== houseNumber) {
            return;
        }

        const house = this.houseDataNorth[houseNumber];
        const planet = house?.planets?.find((p) => p.id === selectedId);
        const planetText = this.chartGroupNorth.findOne((node) => node.name()?.startsWith('planet-') && node._planetId === selectedId);
        if (!planet || !planetText) {
            this.clearSelectedPlanet();
            return;
        }

        // Also removes the outline of the text node that was just redrawn
        this.clearSelectedPlanet({ notify: false });
        this.selectPlanet(planetText, houseNumber, planet.abbr, selectedId);
    }

    selectPlanet(planetText, houseNumber, abbr, id) {
        window.app?.chartTemplates?.southIndianTemplate?.clearSelectedPlanet?.();
        window.app?.drawingTools?.clearSelection?.();
        window.app?.drawingTools?.editUI?.hide?.();
        this.clearSelectedPlanet({ notify: false });

        const parent = planetText.getParent();
        if (typeof CitranaSelection !== 'undefined' && parent) {
            CitranaSelection.attach(planetText, parent);
            const hitRect = parent.findOne((node) => node.name() === `planet-hit-${id}`);
            hitRect?.moveToTop();
            planetText.moveToTop();
        }

        this.selectedPlanet = {
            planetText,
            houseNumber,
            abbr,
            id
        };
        this.layer.batchDraw();
        window.app?.notifyCanvasSelectionChanged?.();
    }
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

    // --- Utility: Point-in-Polygon ---
    static isPointInPolygon(points, px, py) {
        let inside = false;
        for (let i = 0, j = points.length / 2 - 1; i < points.length / 2; j = i++) {
            const xi = points[2 * i],
                yi = points[2 * i + 1];
            const xj = points[2 * j],
                yj = points[2 * j + 1];
            const intersect = ((yi > py) !== (yj > py)) &&
                (px < (xj - xi) * (py - yi) / (yj - yi + 0.00001) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }
}