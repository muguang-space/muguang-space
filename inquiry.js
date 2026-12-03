(() => {
    const section = document.querySelector('#contact.mg-inquiry');
    if (!section) return;
    const toggle = section.querySelector('[data-inquiry-toggle]');
    const panel = section.querySelector('#inquiry-form-panel');
    const heading = section.querySelector('#inquiry-form-heading');
    const form = section.querySelector('#inquiry-native-form');
    const fields = section.querySelector('[data-inquiry-fields]');
    const slot = section.querySelector('[data-inquiry-turnstile]');
    const checkStatus = section.querySelector('[data-inquiry-check-status]');
    const checkRetry = section.querySelector('[data-inquiry-check-retry]');
    const submit = section.querySelector('[data-inquiry-submit]');
    const result = section.querySelector('[data-inquiry-result]');
    if (![toggle, panel, heading, form, fields, slot, checkStatus, checkRetry, submit, result].every(Boolean)) return;

    const endpoint = 'https://muguang-admin.qazabc0938.workers.dev/api/public/inquiry';
    const turnstileScript = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    const fieldNames = ['service', 'name', 'phone', 'area', 'details', 'budget'];
    const budgetChoices = new Set(['10萬~50萬', '50萬~100萬', '100萬~200萬']);
    const serviceChoices = new Set(['interior', 'carbon']);
    let widget = null;
    let token = '';
    let scriptPromise;
    let booting = false;
    let sending = false;
    let retryDraft = null;

    function updateButtons() {
        fields.disabled = sending || Boolean(retryDraft);
        submit.disabled = sending || !token;
        toggle.disabled = sending;
        submit.textContent = sending ? '送出中…' : retryDraft ? '重新確認送出結果' : '送出諮詢';
    }

    function show(message, state = '') {
        result.textContent = message;
        result.dataset.state = state;
    }

    function checkMessage(message, retry = false) {
        checkStatus.textContent = message;
        checkRetry.hidden = !retry;
    }

    function clearCheck(message) {
        token = '';
        updateButtons();
        checkMessage(message, true);
    }

    function loadTurnstile() {
        if (window.turnstile) return Promise.resolve(window.turnstile);
        if (!scriptPromise) {
            scriptPromise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = turnstileScript;
                script.async = true;
                const timer = setTimeout(fail, 12000);
                function fail() {
                    clearTimeout(timer);
                    script.remove();
                    reject(new Error('verification unavailable'));
                }
                script.addEventListener('load', () => {
                    if (!window.turnstile?.render) { fail(); return; }
                    clearTimeout(timer);
                    resolve(window.turnstile);
                }, { once: true });
                script.addEventListener('error', fail, { once: true });
                document.head.append(script);
            }).catch(error => {
                scriptPromise = null;
                throw error;
            });
        }
        return scriptPromise;
    }

    async function fetchWithTimeout(url, options, timeout) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        try {
            const response = await fetch(url, {
                credentials: 'omit',
                cache: 'no-store',
                redirect: 'error',
                ...options,
                signal: controller.signal,
            });
            const data = await response.json().catch(() => null);
            return { response, data };
        } finally {
            clearTimeout(timer);
        }
    }

    async function initializeCheck() {
        if (booting || widget !== null || panel.hidden) return;
        booting = true;
        checkMessage('正在載入安全驗證…');
        try {
            const { response, data } = await fetchWithTimeout(endpoint + '/config', {}, 12000);
            if (!response.ok || data?.enabled !== true || typeof data.sitekey !== 'string' || !data.sitekey.trim()) {
                checkMessage('表單目前無法送出，請稍後再試，或使用上方 LINE 諮詢。', true);
                return;
            }
            if (panel.hidden) return;
            const turnstile = await loadTurnstile();
            checkMessage('請完成安全驗證後再送出。');
            const render = () => {
                if (panel.hidden) return;
                widget = turnstile.render(slot, {
                    sitekey: data.sitekey,
                    action: 'inquiry',
                    size: slot.getBoundingClientRect().width < 300 ? 'compact' : 'flexible',
                    language: 'zh-tw',
                    theme: 'light',
                    'response-field': false,
                    retry: 'never',
                    'refresh-expired': 'manual',
                    'refresh-timeout': 'manual',
                    callback(value) {
                        token = typeof value === 'string' ? value : '';
                        checkMessage(token ? '安全驗證已完成。' : '請重新載入安全驗證。', !token);
                        updateButtons();
                    },
                    'expired-callback': () => clearCheck('安全驗證已過期，請重新驗證。'),
                    'timeout-callback': () => clearCheck('安全驗證逾時，請重新驗證。'),
                    'unsupported-callback': () => clearCheck('此瀏覽器無法完成安全驗證，請使用 LINE 諮詢，或改用其他瀏覽器。'),
                    'error-callback': () => {
                        clearCheck('目前無法完成安全驗證，請重新驗證或使用 LINE 諮詢。');
                        return true;
                    },
                });
                if (typeof widget !== 'string') {
                    widget = null;
                    throw new Error('verification unavailable');
                }
            };
            if (typeof turnstile.ready === 'function') {
                await new Promise((resolve, reject) => {
                    let stalled = false;
                    const timer = setTimeout(() => {
                        stalled = true;
                        reject(new Error('verification unavailable'));
                    }, 12000);
                    turnstile.ready(() => {
                        if (stalled) return;
                        clearTimeout(timer);
                        try { render(); resolve(); } catch (error) { reject(error); }
                    });
                });
            } else {
                render();
            }
        } catch {
            clearCheck('安全驗證無法載入，請稍後重試或使用 LINE 諮詢。');
        } finally {
            booting = false;
        }
    }

    function resetCheck() {
        token = '';
        updateButtons();
        if (widget === null) {
            void initializeCheck();
            return;
        }
        checkMessage('請重新完成安全驗證。');
        try { window.turnstile.reset(widget); }
        catch {
            try { window.turnstile.remove(widget); } catch {}
            widget = null;
            slot.replaceChildren();
            clearCheck('安全驗證無法重新載入，請重試或使用 LINE 諮詢。');
        }
    }

    function openForm(service) {
        if (!sending && !retryDraft && serviceChoices.has(service)) {
            const input = fields.querySelector('input[name="service"][value="' + service + '"]');
            if (input) input.checked = true;
        }
        panel.hidden = false;
        toggle.textContent = '收合諮詢表單';
        toggle.setAttribute('aria-expanded', 'true');
        heading.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        void initializeCheck();
    }

    toggle.addEventListener('click', () => {
        if (panel.hidden) {
            openForm();
        } else {
            panel.hidden = true;
            toggle.textContent = '在本頁填寫諮詢表單';
            toggle.setAttribute('aria-expanded', 'false');
            toggle.focus();
        }
    });

    for (const link of document.querySelectorAll('a[href="#contact"]')) {
        link.addEventListener('click', event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (location.hash !== '#contact') history.pushState(null, '', '#contact');
            openForm(link.dataset.inquiryType);
        });
    }

    checkRetry.addEventListener('click', resetCheck);
    fields.addEventListener('input', event => {
        if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
    });

    function readFields() {
        const formData = new FormData(form);
        const values = Object.fromEntries(fieldNames.map(name => [name, String(formData.get(name) ?? '').trim()]));
        for (const name of ['name', 'area', 'details']) {
            if (values[name]) continue;
            form.elements.namedItem(name).setCustomValidity('請填寫此欄位。');
            form.reportValidity();
            return null;
        }
        if (!/^[0-9+()\-\s]+$/.test(values.phone) || !/^\d{8,15}$/.test(values.phone.replace(/\D/g, ''))) {
            form.elements.namedItem('phone').setCustomValidity('請輸入含 8 至 15 位數字的聯絡電話。');
            form.reportValidity();
            return null;
        }
        if (!serviceChoices.has(values.service) || !budgetChoices.has(values.budget)) return null;
        return values;
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending) return;
        if (!token) {
            show('請先完成安全驗證。', 'error');
            return;
        }
        let draft = retryDraft;
        if (!draft) {
            const values = readFields();
            if (!values) return;
            if (typeof crypto.randomUUID !== 'function') {
                show('此瀏覽器無法安全送出表單，請使用上方 LINE 諮詢。', 'error');
                return;
            }
            draft = { requestId: crypto.randomUUID(), ...values };
        }
        const verification = token;
        token = '';
        sending = true;
        updateButtons();
        show('正在送出，請稍候。');
        try {
            const { response, data } = await fetchWithTimeout(endpoint, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ ...draft, token: verification }),
            }, 25000);
            if (response.ok && data?.ok === true) {
                retryDraft = null;
                form.reset();
                show('已收到您的工程諮詢。', 'success');
            } else if (response.status === 409 || response.status >= 500 || response.ok) {
                retryDraft = draft;
                show('目前無法確認是否已送達。內容已保留。請重新驗證後按「重新確認送出結果」；不必另填一份。', 'error');
            } else if (retryDraft) {
                show('上一次的送出結果仍無法確認。請重新驗證後再確認，或透過上方 LINE 洽詢。', 'error');
            } else if (response.status === 400 || response.status === 403) {
                show('這次沒有送出。資料已保留，請檢查欄位、重新驗證後再試。', 'error');
            } else if (response.status === 429) {
                show('目前送出次數過多，這次未送出。資料已保留，請稍後再試。', 'error');
            } else {
                show('這次沒有送出。資料已保留，請重新驗證，或透過上方 LINE 諮詢。', 'error');
            }
        } catch {
            retryDraft = draft;
            show('連線中斷，無法確認是否已送達。內容已保留，可重新驗證後確認同一筆送出結果。', 'error');
        } finally {
            sending = false;
            resetCheck();
        }
    });

    updateButtons();
    toggle.hidden = false;
})();
