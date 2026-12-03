(() => {
    const section = document.querySelector('#contact.mg-inquiry');
    if (!section) return;
    const toggle = section.querySelector('[data-inquiry-toggle]');
    const panel = section.querySelector('#inquiry-form-panel');
    const slot = section.querySelector('[data-inquiry-embed]');
    const direct = section.querySelector('[data-inquiry-form-link]');
    if (!toggle || !panel || !slot || !direct) return;

    const service = section.querySelector('[data-inquiry-services]');
    const status = section.querySelector('[data-inquiry-service-status]');
    const choices = new Map(Array.from(service?.querySelectorAll('input[type="radio"]') ?? [], input => [input.value, input]));
    const serviceLabels = new Map([['interior', '室內裝修'], ['carbon', '碳纖維結構補強']]);
    function showService(choice) {
        const radio = choices.get(choice);
        const label = serviceLabels.get(choice);
        if (!radio || !label || !status) return;
        radio.checked = true;
        status.textContent = '您選的是「' + label + '」。填表或傳 LINE 訊息時，可在需求說明中註明。';
    }
    service?.addEventListener('change', ({ target }) => showService(target.value));
    for (const link of document.querySelectorAll('a[data-inquiry-type]')) {
        link.addEventListener('click', event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            showService(link.dataset.inquiryType);
        });
    }
    for (const [key, input] of choices) {
        if (input.checked) showService(key);
    }

    // Reuse the visible responder link; no iframe Google request occurs before the visitor opens it.
    const source = new URL(direct.href);
    source.searchParams.set('embedded', 'true');
    toggle.addEventListener('click', () => {
        const open = panel.hidden;
        if (open && !slot.firstElementChild) {
            const frame = document.createElement('iframe');
            frame.title = '沐光方寸空間工程諮詢表單';
            frame.referrerPolicy = 'no-referrer';
            frame.src = source.href;
            slot.append(frame);
        }
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? '收合諮詢表單' : '在本頁填寫諮詢表單';
    });
    toggle.hidden = false;
})();
