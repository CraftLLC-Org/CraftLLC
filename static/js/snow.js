(function () {
    'use strict';

    if (window.__craftSnowInitialized) return;

    function shouldEnableSnow() {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('noSnow') === 'true') return false;
        if (urlParams.get('snow') === 'true') return true;
        const month = new Date().getMonth();
        return month === 11 || month === 0 || month === 1;
    }

    function prefersReducedMotion() {
        return Boolean(
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        );
    }

    async function initSnow() {
        if (window.__craftSnowInitialized || !shouldEnableSnow()) return;
        if (!document.body) return;
        if (prefersReducedMotion()) return;
        if (typeof OffscreenCanvas === 'undefined') return;

        const footer = document.querySelector('footer, #footerID');
        if (!footer) return;

        const footerStyle = window.getComputedStyle(footer);
        if (footerStyle.display === 'none' || footerStyle.visibility === 'hidden') return;
        if (footer.getBoundingClientRect().width < 120) return;

        window.__craftSnowInitialized = true;

        // The footer is the snow ledge, like Claude's prompt box. It must sit
        // between the back canvas (z-index 1) and the front canvas (z-index 3).
        footer.setAttribute('data-snow-card', '');
        if (footerStyle.position === 'static') footer.style.position = 'relative';
        footer.style.zIndex = '2';

        const backCanvas = document.createElement('canvas');
        backCanvas.setAttribute('aria-hidden', 'true');
        backCanvas.style.cssText =
            'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;cursor:grab;z-index:1;';

        const frontCanvas = document.createElement('canvas');
        frontCanvas.setAttribute('aria-hidden', 'true');
        frontCanvas.hidden = true;
        frontCanvas.style.cssText =
            'position:fixed;left:0;top:0;pointer-events:none;z-index:3;';

        document.body.appendChild(backCanvas);
        document.body.appendChild(frontCanvas);

        try {
            // Claude's snow engine (reverse-engineered from claude.ai).
            const { mountSnowScene } = await import('/static/js/snow/index.js');

            window.__craftSnowScene = mountSnowScene({
                mainEl: document.body,
                backCanvas,
                frontCanvas,
                getTheme: () => 'dark',
                initialCardSnow: 0,
                initialGroundSnow: 0
            });
        } catch (error) {
            backCanvas.remove();
            frontCanvas.remove();
            footer.removeAttribute('data-snow-card');
            window.__craftSnowInitialized = false;
            console.error('Snow failed to start:', error);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSnow);
    } else {
        initSnow();
    }
})();
