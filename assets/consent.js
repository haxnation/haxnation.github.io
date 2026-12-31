/* Haxnation cookie consent (shared by all public pages).
 *
 * Default-deny: no non-essential cookie/tracker/analytics loads before an
 * explicit choice. The only storage written pre-consent is this choice
 * itself (necessary, to remember the decision).
 *
 * Stored under localStorage key "haxnation-consent-v1" as:
 *   {version, necessary:true, analytics:bool, marketing:bool, timestamp}
 * Bumping VERSION re-prompts every visitor.
 *
 * Analytics/marketing vendors are loaded only after opt-in, and only from
 * declarative hooks a page already provides:
 *   <script data-analytics-src="https://vendor.example/a.js"></script>
 *   <script data-marketing-src="https://vendor.example/m.js"></script>
 * The public pages declare one hook: the Cloudflare Web Analytics beacon
 * (data-analytics-src with a data-cf-beacon token), loaded only after
 * analytics opt-in. Revoking consent removes scripts injected for that
 * category.
 *
 * Reopen/withdraw: any control with [data-cookie-settings] reopens the
 * preferences. Also exposed as window.HaxnationConsent.open().
 */
(function () {
    'use strict';

    var STORAGE_KEY = 'haxnation-consent-v1';
    var VERSION = 1;

    var currentConsent = null;
    var banner = null;
    var panel = null;
    var customizeBtn = null;
    var analyticsToggle = null;
    var marketingToggle = null;
    var titleEl = null;
    var returnFocusTo = null;

    function readConsent() {
        var raw = null;
        try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
        if (!raw) return null;
        var parsed = null;
        try { parsed = JSON.parse(raw); } catch (e) { return null; }
        if (!parsed || parsed.version !== VERSION || parsed.necessary !== true ||
            typeof parsed.analytics !== 'boolean' ||
            typeof parsed.marketing !== 'boolean' ||
            typeof parsed.timestamp !== 'string') {
            return null;
        }
        return parsed;
    }

    function saveConsent(analytics, marketing) {
        var consent = {
            version: VERSION,
            necessary: true,
            analytics: !!analytics,
            marketing: !!marketing,
            timestamp: new Date().toISOString()
        };
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent)); } catch (e) { /* storage unavailable: still apply in-memory */ }
        return consent;
    }

    function loadCategory(category) {
        document.querySelectorAll('[data-' + category + '-src]').forEach(function (hook) {
            if (hook.getAttribute('data-hx-loaded') === '1') return;
            hook.setAttribute('data-hx-loaded', '1');
            var script = document.createElement('script');
            script.src = hook.getAttribute('data-' + category + '-src');
            script.async = true;
            script.setAttribute('data-hx-' + category + '-vendor', '');
            var cfBeacon = hook.getAttribute('data-cf-beacon');
            if (cfBeacon) script.setAttribute('data-cf-beacon', cfBeacon);
            (document.head || document.documentElement).appendChild(script);
        });
    }

    function unloadCategory(category) {
        document.querySelectorAll('script[data-hx-' + category + '-vendor]').forEach(function (script) {
            script.remove();
        });
        document.querySelectorAll('[data-' + category + '-src]').forEach(function (hook) {
            hook.removeAttribute('data-hx-loaded');
        });
    }

    function applyConsent(consent) {
        currentConsent = consent;
        if (consent && consent.analytics) { loadCategory('analytics'); } else { unloadCategory('analytics'); }
        if (consent && consent.marketing) { loadCategory('marketing'); } else { unloadCategory('marketing'); }
        document.dispatchEvent(new CustomEvent('haxnation:consent', { detail: consent }));
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function buildBanner() {
        banner = el('div', 'hx-consent');
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-labelledby', 'hx-consent-title');
        banner.setAttribute('aria-describedby', 'hx-consent-desc');
        banner.hidden = true;

        titleEl = el('h2', 'hx-consent-title', 'We value your privacy');
        titleEl.id = 'hx-consent-title';
        titleEl.tabIndex = -1;
        banner.appendChild(titleEl);

        var desc = el('p', 'hx-consent-text',
            'We use necessary storage to remember your cookie choices and keep the site working. ' +
            'Optional analytics and marketing cookies only run if you allow them. ' +
            'You can change your mind anytime via "Cookie settings" in the footer.');
        desc.id = 'hx-consent-desc';
        banner.appendChild(desc);

        var actions = el('div', 'hx-consent-actions');
        var acceptBtn = el('button', 'hx-consent-btn hx-consent-btn-primary', 'Accept all');
        acceptBtn.type = 'button';
        var rejectBtn = el('button', 'hx-consent-btn', 'Reject all');
        rejectBtn.type = 'button';
        customizeBtn = el('button', 'hx-consent-btn', 'Customize');
        customizeBtn.type = 'button';
        customizeBtn.setAttribute('aria-expanded', 'false');
        customizeBtn.setAttribute('aria-controls', 'hx-consent-panel');
        actions.appendChild(acceptBtn);
        actions.appendChild(rejectBtn);
        actions.appendChild(customizeBtn);
        banner.appendChild(actions);

        panel = el('div', 'hx-consent-panel');
        panel.id = 'hx-consent-panel';
        panel.setAttribute('role', 'group');
        panel.setAttribute('aria-label', 'Cookie preferences');
        panel.hidden = true;

        panel.appendChild(buildRow(
            'hx-consent-necessary', 'Necessary', 'Required for the site to work and to remember your choice.', true, true));
        panel.appendChild(buildRow(
            'hx-consent-analytics', 'Analytics', 'Helps us understand aggregate, anonymous usage of the site.', false, false));
        panel.appendChild(buildRow(
            'hx-consent-marketing', 'Marketing / Optional', 'Used for optional marketing and personalisation features.', false, false));
        analyticsToggle = panel.querySelector('#hx-consent-analytics');
        marketingToggle = panel.querySelector('#hx-consent-marketing');

        var saveRow = el('div', 'hx-consent-save-row');
        var saveBtn = el('button', 'hx-consent-btn hx-consent-btn-primary', 'Save preferences');
        saveBtn.type = 'button';
        saveRow.appendChild(saveBtn);
        panel.appendChild(saveRow);
        banner.appendChild(panel);

        acceptBtn.addEventListener('click', function () { choose(true, true); });
        rejectBtn.addEventListener('click', function () { choose(false, false); });
        customizeBtn.addEventListener('click', function () {
            setPanelOpen(panel.hidden);
        });
        saveBtn.addEventListener('click', function () {
            choose(analyticsToggle.checked, marketingToggle.checked);
        });

        banner.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !panel.hidden) {
                setPanelOpen(false);
                customizeBtn.focus();
            }
        });

        document.body.appendChild(banner);
    }

    function buildRow(id, label, description, checked, disabled) {
        var row = el('div', 'hx-consent-row');
        var toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.id = id;
        toggle.checked = checked;
        toggle.disabled = disabled;
        row.appendChild(toggle);
        var textWrap = el('span', '');
        var labelEl = el('label', 'hx-consent-row-label', label);
        labelEl.htmlFor = id;
        if (disabled) labelEl.appendChild(el('span', 'hx-consent-badge', 'Always on'));
        var descEl = el('span', 'hx-consent-row-desc', description);
        textWrap.appendChild(labelEl);
        textWrap.appendChild(descEl);
        row.appendChild(textWrap);
        return row;
    }

    function setPanelOpen(open) {
        panel.hidden = !open;
        customizeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function syncTogglesFromConsent() {
        var consent = currentConsent || readConsent();
        analyticsToggle.checked = !!(consent && consent.analytics);
        marketingToggle.checked = !!(consent && consent.marketing);
    }

    function openBanner(customize, sourceEl) {
        if (!banner) return;
        returnFocusTo = sourceEl || null;
        syncTogglesFromConsent();
        setPanelOpen(!!customize);
        banner.hidden = false;
        titleEl.focus();
    }

    function closeBanner() {
        banner.hidden = true;
        setPanelOpen(false);
        if (returnFocusTo && document.contains(returnFocusTo)) returnFocusTo.focus();
        returnFocusTo = null;
    }

    function choose(analytics, marketing) {
        var consent = saveConsent(analytics, marketing);
        applyConsent(consent);
        closeBanner();
    }

    function bindSettingsControls() {
        // Delegated so controls added later (or injected footers) also work.
        document.addEventListener('click', function (event) {
            var control = event.target.closest ? event.target.closest('[data-cookie-settings]') : null;
            if (!control) return;
            event.preventDefault();
            openBanner(true, control);
        });
    }

    function init() {
        buildBanner();
        bindSettingsControls();
        var stored = readConsent();
        if (stored) {
            applyConsent(stored);
        } else {
            applyConsent(null);
            openBanner(false, null);
        }
        // Keep other open tabs in sync if the choice changes there.
        window.addEventListener('storage', function (event) {
            if (event.key !== STORAGE_KEY) return;
            var updated = readConsent();
            if (updated) applyConsent(updated);
        });
    }

    window.HaxnationConsent = {
        get: function () { return currentConsent || readConsent(); },
        open: function () { openBanner(true, document.activeElement); },
        STORAGE_KEY: STORAGE_KEY,
        VERSION: VERSION
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
