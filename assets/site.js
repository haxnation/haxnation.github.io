/* Haxnation site-wide interactions (shared by home, mumbai-chapter,
   services, community and sponsor pages). */
(function () {
    'use strict';

    var TAB_ACTIVE = 'tab-btn active text-ink bg-cyan border-2 border-ink px-4 py-2 shadow-[4px_4px_0_0_#0b0b0b] transition-all whitespace-nowrap';
    var TAB_INACTIVE = 'tab-btn text-gray-500 bg-white border-2 border-ink px-4 py-2 shadow-[2px_2px_0_0_#0b0b0b] hover:text-ink transition-all whitespace-nowrap';

    // Same contact endpoint the main-page form used before the redesign
    // (commit 49fb878: https://l5cl23mqncjnwldjv63i7bd4rm0srncu.lambda-url.ap-south-1.on.aws).
    var CONTACT_ENDPOINT = 'https://l5cl23mqncjnwldjv63i7bd4rm0srncu.lambda-url.ap-south-1.on.aws';
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    function setTab(group, name) {
        group.querySelectorAll('[data-tab]').forEach(function (btn) {
            var on = btn.getAttribute('data-tab') === name;
            btn.className = on ? TAB_ACTIVE : TAB_INACTIVE;
            btn.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        group.querySelectorAll('[data-tab-panel]').forEach(function (panel) {
            panel.classList.toggle('hidden', panel.getAttribute('data-tab-panel') !== name);
        });
    }

    function initTabs() {
        document.querySelectorAll('[data-tabs]').forEach(function (group) {
            var buttons = group.querySelectorAll('[data-tab]');
            buttons.forEach(function (btn) {
                btn.addEventListener('click', function () {
                    setTab(group, btn.getAttribute('data-tab'));
                });
            });
            var initial = group.getAttribute('data-tabs-default') || (buttons[0] && buttons[0].getAttribute('data-tab'));
            if (initial) setTab(group, initial);
        });
    }

    /* Contact forms: same 4 fields as the main page (name, email, subject,
       message), POSTed as FormData to the Haxnation contact Lambda. */
    function initContactForms() {
        document.querySelectorAll('form[data-contact-form]').forEach(function (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();

                var fd = new FormData(form);
                var name = String(fd.get('name') || '').trim();
                var email = String(fd.get('email') || '').trim();
                var subject = String(fd.get('subject') || '').trim();
                var message = String(fd.get('message') || '').trim();
                var status = form.querySelector('[data-form-status]');
                var submitButton = form.querySelector('button[type="submit"], input[type="submit"]');
                var originalText = submitButton ? (submitButton.textContent || submitButton.value) : '';

                function showStatus(text, isError) {
                    if (!status) return;
                    status.textContent = '> ' + text;
                    status.classList.remove('hidden');
                    status.classList.toggle('bg-cyan', !isError);
                    status.classList.toggle('bg-danger', !!isError);
                    status.classList.toggle('text-ink', !isError);
                    status.classList.toggle('text-white', !!isError);
                }

                if (!name || !email || !subject || !message) {
                    showStatus('Please fill in all fields.', true);
                    return;
                }
                if (!EMAIL_RE.test(email)) {
                    showStatus('Please enter a valid email address.', true);
                    return;
                }

                // Keep the submitted field set explicit and identical to the form fields.
                fd.set('name', name);
                fd.set('email', email);
                fd.set('subject', subject);
                fd.set('message', message);

                if (submitButton) {
                    if (submitButton.textContent !== undefined) submitButton.textContent = 'Sending...';
                    else submitButton.value = 'Sending...';
                    submitButton.disabled = true;
                }
                showStatus('Sending your message...', false);

                fetch(CONTACT_ENDPOINT, {
                    method: 'POST',
                    body: fd
                })
                    .then(function (response) {
                        if (!response.ok) throw new Error('Network response was not ok');
                        return response.text();
                    })
                    .then(function (data) {
                        showStatus(data || 'Thank you for your message! We\'ll get back to you soon.', false);
                        form.reset();
                    })
                    .catch(function (error) {
                        console.error('Error:', error);
                        var fallback = form.getAttribute('data-recipient') || 'corphaxnation@gmail.com';
                        showStatus('Error sending message. Please try again later, or email ' + fallback + '.', true);
                    })
                    .finally(function () {
                        if (submitButton) {
                            if (submitButton.textContent !== undefined) submitButton.textContent = originalText;
                            else submitButton.value = originalText;
                            submitButton.disabled = false;
                        }
                    });
            });
        });
    }

    function init() {
        initTabs();
        initContactForms();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
