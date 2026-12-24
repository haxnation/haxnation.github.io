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
        initProjectRequestForm();
    }

    /* Project request form: companies submit a brief to the jobs backend
       (POST /api/projects). Works without an account; a hidden honeypot field
       filters bots; x-amz-content-sha256 is sent so CloudFront -> Lambda
       accepts the POST body. No credentials are needed for this endpoint. */
    function initProjectRequestForm() {
        var form = document.getElementById('project-request-form');
        if (!form) return;

        var endpoint = 'https://api.haxnation.org/jobs/api/projects';
        var errorEl = document.getElementById('hire-error');
        var successEl = document.getElementById('hire-success');
        var successTextEl = document.getElementById('hire-success-text');
        var submitBtn = form.querySelector('button[type="submit"]');
        var originalBtnText = submitBtn ? (submitBtn.textContent || '') : '';

        function showError(msg) {
            if (!errorEl) return;
            errorEl.textContent = msg;
            errorEl.classList.remove('hidden');
        }
        function hideError() {
            if (!errorEl) return;
            errorEl.classList.add('hidden');
        }
        function setSending(sending) {
            if (!submitBtn) return;
            submitBtn.disabled = sending;
            submitBtn.textContent = sending ? 'Sending…' : originalBtnText;
        }

        async function sha256(text) {
            if (typeof crypto === 'undefined' || !crypto.subtle) return '';
            try {
                var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
                var arr = Array.from(new Uint8Array(digest));
                return arr.map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
            } catch {
                return '';
            }
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            hideError();

            var fd = new FormData(form);
            var payload = {
                company: String(fd.get('company') || '').trim(),
                contactName: String(fd.get('contactName') || '').trim(),
                contactEmail: String(fd.get('contactEmail') || '').trim(),
                contactPhone: String(fd.get('contactPhone') || '').trim(),
                title: String(fd.get('title') || '').trim(),
                description: String(fd.get('description') || '').trim(),
                budget: String(fd.get('budget') || '').trim(),
                timeline: String(fd.get('timeline') || '').trim(),
                skills: String(fd.get('skills') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
                website: String(fd.get('website') || ''),
            };

            if (!payload.company || !payload.contactName || !payload.contactEmail || !payload.title) {
                showError('Please fill in all required fields.');
                return;
            }
            if (payload.description.length < 10) {
                showError('Please describe the project (at least 10 characters).');
                return;
            }

            setSending(true);
            (async function () {
                try {
                    var body = JSON.stringify(payload);
                    var headers = { 'Content-Type': 'application/json' };
                    var hash = await sha256(body);
                    if (hash) headers['x-amz-content-sha256'] = hash;
                    var res = await fetch(endpoint, {
                        method: 'POST',
                        headers: headers,
                        body: body,
                    });
                    var data = await res.json().catch(function () { return null; });
                    if (!res.ok) {
                        throw new Error(data && (data.message || data.error) || 'HTTP ' + res.status);
                    }
                    form.classList.add('hidden');
                    if (successTextEl) successTextEl.textContent = (data && data.message) || 'Your request has been received and we will be in touch.';
                    if (successEl) {
                        successEl.classList.remove('hidden');
                        successEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                } catch (err) {
                    showError(err.message || 'Could not submit your request. Please try again.');
                    setSending(false);
                }
            })();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
