/**
 * citrana-loading.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * First visit — shows Welcome at once, with a loading bar that counts the files as they arrive
 */
const CitranaLoading = (() => {
    /** Share of the bar for the program files. Fonts and images fill the rest. */
    const PROGRAM_SHARE = 70;
    const FAILED_TEXT = 'Some files could not be loaded. Please refresh the page.';

    const modal = document.getElementById('welcome-modal');
    const backdrop = document.getElementById('welcome-modal-backdrop');
    const isFirstVisit = Boolean(modal) && !localStorage.getItem('citrana_welcome_seen');
    let progress = 0;
    let hasFailed = false;

    function show(percent, text) {
        if (hasFailed) {
            return;
        }
        // Never backwards
        progress = Math.max(progress, percent);
        modal.querySelector('.welcome-loading-fill').style.width = `${progress}%`;
        modal.querySelector('.welcome-loading-bar').setAttribute('aria-valuenow', String(Math.round(progress)));
        modal.querySelector('.welcome-loading-text').textContent = text;
    }

    function fail() {
        show(progress, FAILED_TEXT);
        hasFailed = true;
    }

    function setOpen(isOpen) {
        [modal, backdrop].forEach((element) => {
            element?.classList.toggle('active', isOpen);
            element?.setAttribute('aria-hidden', String(!isOpen));
        });
        document.body.classList.toggle('welcome-modal-open', isOpen);
    }

    /** Welcome can be closed before Citrana has started. After that, the app does it. */
    function closeEarly() {
        if (!window.app) {
            setOpen(false);
            localStorage.setItem('citrana_welcome_seen', 'true');
        }
    }

    /** Count the program files as they arrive, in whatever order that is. */
    function followProgramFiles() {
        const loaded = new Set();
        // Every program file is deferred, so the page knows all of them before the first one runs
        const getFiles = () => [...document.querySelectorAll('script[defer][src]')].map((script) => script.src);
        const update = () => {
            const files = document.readyState === 'loading' ? [] : getFiles();
            const count = files.filter((file) => loaded.has(file)).length;
            if (files.length > 0 && !window.app) {
                show(count / files.length * PROGRAM_SHARE, 'Loading Citrana...');
            }
        };
        const isProgramFile = (target) => target instanceof HTMLScriptElement && target.defer;

        document.addEventListener('readystatechange', update);
        document.addEventListener('load', ({ target }) => {
            if (isProgramFile(target)) {
                loaded.add(target.src);
                update();
            }
        }, true);
        document.addEventListener('error', ({ target }) => {
            if (isProgramFile(target)) {
                fail();
            }
        }, true);
        window.addEventListener('load', () => {
            if (!window.app) {
                fail();
            }
        });

        // Files run one after another, but arrive in any order. This tells when each has arrived.
        if (window.PerformanceObserver?.supportedEntryTypes?.includes('resource')) {
            new PerformanceObserver((list) => {
                list.getEntries().forEach((entry) => loaded.add(entry.name));
                update();
            }).observe({ type: 'resource', buffered: true });
        }
    }

    /**
     * Citrana has started. Count the fonts and images that are still on their way. One that
     * cannot be loaded counts as finished, because Citrana works without it.
     */
    function appStarted() {
        if (!isFirstVisit) {
            return;
        }
        const waiting = [
            ...[...(document.fonts ?? [])].map((font) => font.load()),
            ...[...document.images].filter((image) => !image.complete).map((image) => new Promise((done) => {
                image.addEventListener('load', done, { once: true });
                image.addEventListener('error', done, { once: true });
            }))
        ];
        let finished = 0;
        const update = () => {
            const share = waiting.length === 0 ? 1 : finished / waiting.length;
            show(PROGRAM_SHARE + share * (100 - PROGRAM_SHARE), share === 1 ? 'Ready!' : 'Loading fonts and images...');
        };
        const finishOne = () => {
            finished += 1;
            update();
        };
        update();
        waiting.forEach((file) => file.then(finishOne, finishOne));
    }

    if (isFirstVisit) {
        setOpen(true);
        followProgramFiles();
        document.getElementById('welcome-modal-close')?.addEventListener('click', closeEarly);
        backdrop?.addEventListener('click', closeEarly);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeEarly();
            }
        });
    }

    return { appStarted };
})();
