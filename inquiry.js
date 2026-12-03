(() => {
    const section = document.querySelector('#contact.mg-inquiry');
    if (!section) return;
    const toggle = section.querySelector('[data-inquiry-toggle]');
    const panel = section.querySelector('#inquiry-form-panel');
    const slot = section.querySelector('[data-inquiry-embed]');
    const direct = section.querySelector('[data-inquiry-form-link]');
    if (!toggle || !panel || !slot || !direct) return;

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
