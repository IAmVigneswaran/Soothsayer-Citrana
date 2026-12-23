/**
 * citrana-session.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Save and open .citrana.json session files (chart, Grahas, drawings, options)
 */
const CitranaSession = (() => {
    const FORMAT = 'citrana-session';
    const VERSION = 1;
    const FILE_EXTENSION = '.citrana.json';

    const CHART_TYPES = new Set([null, 'south-indian', 'north-indian']);
    const DRAWING_CLASSES = new Set(['Arrow', 'Line', 'Shape', 'Text']);
    const SAFE_ID = /^[\w-]+$/;

    function isValidFileName(fileName) {
        return typeof fileName === 'string'
            && fileName.toLowerCase().endsWith(FILE_EXTENSION);
    }

    function isBoolean(value) {
        return value === true || value === false;
    }

    function isPlainObject(value) {
        return !!value && typeof value === 'object' && !Array.isArray(value);
    }

    function isOptional(value, check) {
        return value == null || check(value);
    }

    const isString = (value) => typeof value === 'string';

    function isValidGraha(planet) {
        return isPlainObject(planet)
            && isString(planet.abbr) && planet.abbr !== ''
            && isOptional(planet.label, isString)
            && isOptional(planet.color, isString)
            && isOptional(planet.id, (id) => isString(id) && SAFE_ID.test(id))
            && isOptional(planet.rashiNumber, (rashi) => Number.isInteger(rashi) && rashi >= 1 && rashi <= 12);
    }

    function validateGrahas(planetsByHouse) {
        for (const [houseNumber, planets] of Object.entries(planetsByHouse)) {
            const isHouse = /^([1-9]|1[0-2])$/.test(houseNumber);
            if (!isHouse || !Array.isArray(planets) || !planets.every(isValidGraha)) {
                throw new Error('Session file contains invalid Graha data.');
            }
        }
    }

    function isValidDrawing(drawing) {
        return isPlainObject(drawing)
            && DRAWING_CLASSES.has(drawing.className)
            && isPlainObject(drawing.attrs)
            && isString(drawing.attrs.name)
            && drawing.attrs.name.startsWith('drawing-');
    }

    function validateChartData(chartData) {
        if (!chartData || typeof chartData !== 'object' || Array.isArray(chartData)) {
            throw new Error('Session file is missing valid chart data.');
        }

        const chartType = chartData.chartType ?? null;
        if (!CHART_TYPES.has(chartType)) {
            throw new Error('Session file contains an unsupported chart type.');
        }

        if (chartType && (typeof chartData.lagnaHouse !== 'number' || chartData.lagnaHouse < 1 || chartData.lagnaHouse > 12)) {
            throw new Error('Session file contains an invalid Lagna value.');
        }

        if (chartData.planetsByHouse != null && (typeof chartData.planetsByHouse !== 'object' || Array.isArray(chartData.planetsByHouse))) {
            throw new Error('Session file contains invalid Graha data.');
        }

        validateGrahas(chartData.planetsByHouse || {});

        if (!isOptional(chartData.centerLabel, isString)) {
            throw new Error('Session file contains an invalid centre label.');
        }

        const isPlace = (value) => isPlainObject(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
        if (!isOptional(chartData.origin, isPlace)) {
            throw new Error('Session file contains an invalid chart position.');
        }

        return true;
    }

    /** One value for each choosable set of aspects, e.g. { rahuKetuAspects, maandiAspects }. */
    function mapAspectChoices(getValue) {
        return Object.fromEntries(Object.keys(CitranaAspects.CHOICES).map((key) => [key, getValue(key)]));
    }

    function validateOptions(options) {
        if (!options || typeof options !== 'object' || Array.isArray(options)) {
            throw new Error('Session file is missing valid options.');
        }

        if (!isBoolean(options.northHideIndicators)
            || !isBoolean(options.southHideIndicators)
            || !isBoolean(options.saveChartOnly)
            || !isOptional(options.showAspectLines, isBoolean)
            || !isOptional(options.animateAspectLines, isBoolean)
            || !isOptional(options.linkRahuKetu, isBoolean)
            || !Object.keys(CitranaAspects.CHOICES).every((key) => isOptional(options[key], Array.isArray))) {
            throw new Error('Session file contains invalid options.');
        }

        if (options.zoomStep !== undefined
            && (typeof options.zoomStep !== 'string' || !CitranaZoom.VALID_STEPS.has(options.zoomStep))) {
            throw new Error('Session file contains invalid options.');
        }

        return true;
    }

    /**
     * @param {unknown} data Parsed JSON from a session file
     * @returns {object} Normalised session payload
     */
    function validate(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error('Session file is not a valid Citrana session.');
        }

        if (data.format !== FORMAT) {
            throw new Error('This file is not a Citrana session.');
        }

        if (data.version !== VERSION) {
            throw new Error('This session file uses an unsupported format version and cannot be opened.');
        }

        validateChartData(data.chartData);
        validateOptions(data.options);

        if (data.drawingData != null
            && !(Array.isArray(data.drawingData) && data.drawingData.every(isValidDrawing))) {
            throw new Error('Session file contains invalid annotation data.');
        }

        const isIdList = (value) => Array.isArray(value) && value.every((id) => isString(id) && SAFE_ID.test(id));
        if (!isOptional(data.pinnedAspects, isIdList)) {
            throw new Error('Session file contains invalid Aspect Line data.');
        }

        return {
            format: FORMAT,
            version: VERSION,
            exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null,
            chartData: data.chartData,
            drawingData: Array.isArray(data.drawingData) ? data.drawingData : [],
            pinnedAspects: data.pinnedAspects ?? [],
            options: {
                northHideIndicators: data.options.northHideIndicators,
                southHideIndicators: data.options.southHideIndicators,
                saveChartOnly: data.options.saveChartOnly,
                // Missing in sessions saved before Aspect Lines existed
                showAspectLines: data.options.showAspectLines ?? null,
                animateAspectLines: data.options.animateAspectLines ?? null,
                linkRahuKetu: data.options.linkRahuKetu ?? null,
                ...mapAspectChoices((key) => data.options[key] ?? null),
                zoomStep: CitranaZoom.resolveZoomStep(data.options.zoomStep)
            }
        };
    }

    /**
     * @param {object} app Citrana application instance
     */
    function capture(app) {
        if (!app || typeof app.captureHistoryState !== 'function') {
            throw new Error('Citrana is not ready to save a session.');
        }

        const { chartData, drawingData } = app.captureHistoryState();

        return {
            format: FORMAT,
            version: VERSION,
            exportedAt: new Date().toISOString(),
            chartData,
            drawingData,
            pinnedAspects: CitranaAspects.getPins(),
            options: {
                northHideIndicators: !!app.options?.northHideIndicators,
                southHideIndicators: !!app.options?.southHideIndicators,
                saveChartOnly: !!app.options?.saveChartOnly,
                showAspectLines: !!app.options?.showAspectLines,
                animateAspectLines: app.options?.animateAspectLines !== false,
                linkRahuKetu: app.options?.linkRahuKetu !== false,
                ...mapAspectChoices((key) => CitranaAspects.resolveChoice(key, app.options?.[key])),
                zoomStep: CitranaZoom.resolveZoomStep(app.options?.zoomStep)
            }
        };
    }

    /**
     * @param {object} app Citrana application instance
     * @param {{ northHideIndicators: boolean, southHideIndicators: boolean, saveChartOnly: boolean }} options
     */
    function applyOptions(app, options) {
        if (!app || !options) return;

        if (typeof app.setNorthHideIndicators === 'function') {
            app.setNorthHideIndicators(!!options.northHideIndicators);
        }
        if (typeof app.setSouthHideIndicators === 'function') {
            app.setSouthHideIndicators(!!options.southHideIndicators);
        }
        if (typeof app.setSaveChartOnly === 'function') {
            app.setSaveChartOnly(!!options.saveChartOnly);
        }
        if (typeof app.setShowAspectLines === 'function' && isBoolean(options.showAspectLines)) {
            app.setShowAspectLines(options.showAspectLines);
        }
        if (typeof app.setLinkRahuKetu === 'function' && isBoolean(options.linkRahuKetu)) {
            app.setLinkRahuKetu(options.linkRahuKetu);
        }
        if (typeof app.setAnimateAspectLines === 'function' && isBoolean(options.animateAspectLines)) {
            app.setAnimateAspectLines(options.animateAspectLines);
        }
        Object.keys(CitranaAspects.CHOICES).forEach((key) => {
            if (typeof app.setAspectChoice === 'function' && Array.isArray(options[key])) {
                app.setAspectChoice(key, options[key]);
            }
        });
        if (typeof app.setZoomStep === 'function') {
            app.setZoomStep(CitranaZoom.resolveZoomStep(options.zoomStep));
        }
        if (typeof app.syncOptionsUI === 'function') {
            app.syncOptionsUI();
        }
    }

    function formatTimestamp(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${year}-${month}-${day}-${hours}${minutes}${seconds}`;
    }

    function buildExportFileName(date = new Date()) {
        return `citrana-session-${formatTimestamp(date)}${FILE_EXTENSION}`;
    }

    /**
     * @param {string} fileName
     * @param {string} requiredExtension e.g. ".png" or ".citrana.json"
     */
    function normalizeDownloadFileName(fileName, requiredExtension) {
        const extension = typeof requiredExtension === 'string' ? requiredExtension : FILE_EXTENSION;
        let name = String(fileName ?? '').trim();

        // Take off the ending first, so that a name of only ".citrana.json" counts as empty
        if (name.toLowerCase().endsWith(extension.toLowerCase())) {
            name = name.slice(0, -extension.length);
        }
        // Only known file types: "Ravi 12.05.1990" must keep its year
        name = name.replace(/\.(citrana\.json|citrana|json|png|jpe?g|gif|webp|svg|pdf|txt)$/i, '');

        name = name
            .replace(/[\\/:|]/g, '-') // dates and times such as 12/05/1990 10:30
            .replace(/[<>"?*\x00-\x1f]/g, '')
            .replace(/^[.\s-]+|[.\s]+$/g, ''); // a leading dot would hide the file

        if (!name) {
            return { ok: false, error: 'Enter a file name.' };
        }

        // Computers allow about 255 bytes, and Tamil and Hindi letters take three each. Counting
        // whole characters never cuts one in half.
        name = [...name].slice(0, 80).join('').trim() + extension;

        return { ok: true, fileName: name };
    }

    function download(session, fileName) {
        const resolvedName = typeof fileName === 'string' && fileName.trim()
            ? normalizeDownloadFileName(fileName, FILE_EXTENSION).fileName || buildExportFileName()
            : buildExportFileName();
        const json = JSON.stringify(session, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = resolvedName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        citranaDebug('Session saved:', link.download);
        return link.download;
    }

    /**
     * @param {File} file
     * @returns {Promise<object>}
     */
    function readFile(file) {
        return new Promise((resolve, reject) => {
            if (!(file instanceof File)) {
                reject(new Error('No session file was selected.'));
                return;
            }

            if (!isValidFileName(file.name)) {
                reject(new Error(`Only ${FILE_EXTENSION} files can be opened.`));
                return;
            }

            const reader = new FileReader();

            reader.onload = () => {
                try {
                    const parsed = JSON.parse(String(reader.result ?? ''));
                    resolve(validate(parsed));
                } catch (error) {
                    reject(error instanceof Error ? error : new Error('Session file could not be read.'));
                }
            };

            reader.onerror = () => {
                reject(new Error('Session file could not be read.'));
            };

            reader.readAsText(file);
        });
    }

    return {
        FORMAT,
        VERSION,
        FILE_EXTENSION,
        isValidFileName,
        validate,
        capture,
        applyOptions,
        buildExportFileName,
        formatTimestamp,
        normalizeDownloadFileName,
        download,
        readFile
    };
})();
