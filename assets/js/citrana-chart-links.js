/**
 * citrana-chart-links.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Linked Grahas: Rahu and Ketu, always opposite each other
 */

/** Part of ChartTemplate: these functions are added to it in citrana-chart-commons.js. `this` is the chart. */
const CitranaChartLinks = {
    /** All Grahas with an abbreviation, and the Bhava of each. */
    findPlanets(abbr) {
        return Object.entries(this.houses).flatMap(([houseNumber, house]) => (
            house.planets.filter((planet) => planet.abbr === abbr).map((planet) => ({ planet, houseNumber: Number(houseNumber) }))
        ));
    },

    /** What a Graha is linked to while the option is on: Ketu for Rahu, and the other way round. */
    getPartnerAbbr(abbr) {
        const isLinked = window.app?.options?.linkRahuKetu === true && Object.hasOwn(CitranaGrahaData.PARTNERS, abbr);
        return isLinked ? CitranaGrahaData.PARTNERS[abbr] : null;
    },

    /**
     * The Graha that moves together with another. With more than one of either on the chart, nobody
     * can tell which ones belong together, so then none do.
     * @returns {{ planet: object, houseNumber: number }|null}
     */
    findLinkedPartner({ abbr }) {
        const partnerAbbr = this.getPartnerAbbr(abbr);
        const partners = partnerAbbr ? this.findPlanets(partnerAbbr) : [];
        return partners.length === 1 && this.findPlanets(abbr).length === 1 ? partners[0] : null;
    },

    /**
     * Place a Graha from the library. Linked ones come as a pair, opposite each other: the last one
     * placed decides, and one that is already on the chart moves instead of being added again.
     */
    placePlanet(abbr, houseNumber) {
        const partnerAbbr = this.getPartnerAbbr(abbr);
        if (!this.houses[houseNumber] || !partnerAbbr || this.findPlanets(abbr).length > 1 || this.findPlanets(partnerAbbr).length > 1) {
            this.addPlanetToHouse(abbr, houseNumber);
            return;
        }

        [[abbr, houseNumber], [partnerAbbr, ChartTemplate.getOppositeHouse(houseNumber)]].forEach(([name, target]) => {
            const [present] = this.findPlanets(name);
            if (present) {
                this.relocatePlanet(present.planet, present.houseNumber, target);
            } else {
                this.addPlanetToHouse(name, target, null, null, { skipSnapshot: true });
            }
        });
        window.app?.recordHistory?.('Add Graha');
    },

    /**
     * While a Graha is dragged, show its partner where it would go, below any names there.
     * @param {{ planet: object, houseNumber: number }|null} partner
     * @param {number|null} target - Bhava the dragged one is over; null when it is not a new one
     * @returns {object|null} the partner, with the `houseNumber` and `centre` where it is shown
     */
    previewPartner(partner, target) {
        const text = partner && this.chartGroup.findOne((node) => node._planetId === partner.planet.id);
        if (!text) {
            return null;
        }

        const houseNumber = target ? ChartTemplate.getOppositeHouse(target) : partner.houseNumber;
        const isAway = houseNumber !== partner.houseNumber;
        const house = this.houses[houseNumber];
        // The dragged one no longer takes up room there
        const others = house.planets.filter(({ abbr }) => abbr !== CitranaGrahaData.PARTNERS[partner.planet.abbr]).length;
        const below = others === 0 ? 0 : (others + 1) * (text.height() + 4) / 2;
        const middle = this.getCentre(house);
        const centre = isAway ? { x: middle.x, y: middle.y + below } : text._textCentre;
        text.position({ x: centre.x - text.width() / 2, y: centre.y - text.height() / 2 });
        text.opacity(isAway ? 0.5 : 1);
        text.moveToTop();
        CitranaSelection.sync(text);
        this.layer.batchDraw();
        return { ...partner.planet, houseNumber, centre };
    }
};
