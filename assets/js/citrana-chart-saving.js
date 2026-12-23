/**
 * citrana-chart-saving.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * What a chart keeps in sessions and undo, and bringing it back
 */

/** Part of ChartTemplate: these functions are added to it in citrana-chart-commons.js. `this` is the chart. */
const CitranaChartSaving = {
    // --- Saving and restoring ---
    getChartData() {
        return {
            chartType: this.settings.type,
            lagnaHouse: this.lagnaHouse,
            planetsByHouse: this.extractSerializablePlanets()
        };
    },

    extractSerializablePlanets(houses = this.houses) {
        const planetsByHouse = {};
        Object.entries(houses).forEach(([houseNumber, house]) => {
            const planets = Array.isArray(house?.planets) ? house.planets : [];
            const saved = planets.filter((planet) => typeof planet?.abbr === 'string').map((planet) => this.serializePlanet(planet));
            if (saved.length > 0) {
                planetsByHouse[houseNumber] = saved;
            }
        });
        return planetsByHouse;
    },

    serializePlanet(planet) {
        return {
            abbr: planet.abbr,
            label: planet.label || planet.abbr,
            id: planet.id,
            color: planet.color,
            retrograde: !!planet.retrograde
        };
    },

    loadChartData(data) {
        if (data?.chartType !== this.settings.type) {
            return;
        }

        try {
            const lagnaHouse = data.lagnaHouse || 1;
            // Sessions of the first version kept everything about each Bhava
            const planetsByHouse = data.planetsByHouse || this.extractSerializablePlanets(data.houseData || {});

            this.createChart({ initialLagna: lagnaHouse, skipZoomToFit: true, origin: data.origin });
            this.restoreSavedPlanets(planetsByHouse);
            this.setLagnaHouse(lagnaHouse, { skipSnapshot: true });
            this.restoreExtras(data);
        } catch (error) {
            console.error(`Error loading ${this.settings.name} chart data:`, error);
        }
    },

    /** Anything else a chart keeps in its data. */
    restoreExtras() {},

    restoreSavedPlanets(planetsByHouse) {
        Object.entries(planetsByHouse).forEach(([key, planets]) => {
            planets.forEach((planet) => {
                const { houseNumber, rashiNumber } = this.placeSavedPlanet(planet, parseInt(key, 10));
                this.addPlanetToHouse(planet.abbr, houseNumber, planet.label, planet.id, {
                    rashiNumber,
                    retrograde: !!planet.retrograde,
                    color: planet.color,
                    skipSnapshot: true
                });
            });
        });
    },

    /** Which Bhava a saved Graha belongs to. */
    placeSavedPlanet(planet, savedHouse) {
        return { houseNumber: savedHouse, rashiNumber: null };
    }
};
