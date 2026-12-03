(() => {
    'use strict';

    const root = document.querySelector('#carbon-engineering');
    if (!root) return;
    const status = root.querySelector('#carbon-case-status');
    const api = 'https://muguang-admin.qazabc0938.workers.dev/api/public/carbon';
    const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
    const isId = value => typeof value === 'string' && uuid.test(value);
    const categories = new Set(['天花板及樓板補強', '樑體碳纖維補強', '地面碳纖維施作', '施工過程紀錄']);
    const prohibited = /\u8a2d\u8a08|(?:路|街|大道|巷|弄)\s*[0-9０-９一二三四五六七八九十]+\s*(?:之\s*[0-9０-９]+\s*)?號/;
    const text = (value, limit = 120) => {
        if (typeof value !== 'string' || prohibited.test(value)) return '';
        return value.trim().slice(0, limit);
    };
    const area = record => {
        const city = text(record.city, 5);
        const district = text(record.district, 10);
        return /^[\p{Script=Han}]{2,4}[縣市]$/u.test(city) && /^[\p{Script=Han}]{1,8}[區鎮鄉市]$/u.test(district)
            ? city + district
            : '';
    };
    const number = value => Number.isSafeInteger(value) && value >= 0 ? value : Number.MAX_SAFE_INTEGER;
    const byOrder = (a, b) => number(a.sort_order) - number(b.sort_order) || a.id.localeCompare(b.id);
    const memberList = items => Array.isArray(items) ? items.filter(item => item && isId(item.id)) : [];
    const mediaUrl = id => api + '/media/' + encodeURIComponent(id) + '/file';

    function makeText(tag, value, className) {
        const node = document.createElement(tag);
        node.textContent = value;
        if (className) node.className = className;
        return node;
    }

    function normalize(payload) {
        const images = [];
        const videos = [];
        const used = new Set();
        if (!Array.isArray(payload?.projects)) throw new Error('公開工程案例資料格式不正確。');
        const projects = memberList(payload.projects).filter(p => text(p.title)).sort(byOrder);

        for (const project of projects) {
            const photos = memberList(project.images).filter(item => text(item.title)).sort((a, b) =>
                Number(b.is_cover === 1) - Number(a.is_cover === 1) || byOrder(a, b)
            );
            const imageIds = new Set();
            function itemInfo(item) {
                return {
                    id: item.id,
                    title: text(item.title),
                    project: text(project.title),
                    category: categories.has(item.category) ? item.category : categories.has(project.category) ? project.category : '',
                    area: area(item) || area(project),
                    description: text(item.description, 1200) || text(project.description, 1200),
                };
            }
            for (const photo of photos) {
                if (used.has(photo.id)) continue;
                used.add(photo.id);
                imageIds.add(photo.id);
                images.push(itemInfo(photo));
            }
            for (const video of memberList(project.videos).filter(item => text(item.title)).sort(byOrder)) {
                if (used.has(video.id)) continue;
                used.add(video.id);
                const cover = video.cover_media_id;
                videos.push({ ...itemInfo(video), cover: imageIds.has(cover) ? cover : null });
            }
        }
        return { images, videos };
    }

    function renderGallery(kind, items) {
        if (!items.length) return;
        const gallery = root.querySelector('[data-carbon-gallery="' + kind + '"]');
        const stage = gallery.querySelector('.carbon-main');
        const fileError = gallery.querySelector('.carbon-file-error');
        const meta = gallery.querySelector('.carbon-meta');
        const picker = gallery.querySelector('.carbon-picker');
        const track = gallery.querySelector('.carbon-thumbnails');
        const previous = picker.querySelector('[data-direction="-1"]');
        const next = picker.querySelector('[data-direction="1"]');
        const isVideo = kind === 'video';
        let current = -1;

        const buttons = items.map(item => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'carbon-thumb';
            button.setAttribute('aria-label', '切換至' + (isVideo ? '影片：' : '照片：') + item.title + '，' + item.project);
            const coverId = isVideo ? item.cover : item.id;
            if (coverId) {
                const image = document.createElement('img');
                image.alt = '';
                image.loading = 'lazy';
                image.decoding = 'async';
                image.src = mediaUrl(coverId);
                image.addEventListener('error', () => image.replaceWith(thumbPlaceholder(isVideo)), { once: true });
                button.append(image);
            } else {
                button.append(thumbPlaceholder(isVideo));
            }
            button.append(makeText('span', item.title, 'carbon-thumb-title'));
            const li = document.createElement('li');
            li.append(button);
            track.append(li);
            return button;
        });

        function show(index, focus, reveal) {
            if (index < 0 || index >= items.length || current === index) return;
            current = index;
            const item = items[index];
            const label = item.title + (item.area ? '，' + item.area : '');
            fileError.hidden = true;
            if (isVideo) {
                stage.pause();
                stage.setAttribute('aria-label', label);
                if (item.cover) stage.poster = mediaUrl(item.cover);
                else stage.removeAttribute('poster');
                stage.src = mediaUrl(item.id);
                stage.load();
            } else {
                stage.alt = label;
                stage.src = mediaUrl(item.id);
            }

            const context = [item.project !== item.title ? item.project : '', item.area, item.category].filter(Boolean).join(' · ');
            meta.replaceChildren(makeText('h4', item.title));
            if (context) meta.append(makeText('p', context, 'carbon-context'));
            if (item.description) meta.append(makeText('p', item.description, 'carbon-description'));

            buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
            previous.disabled = index === 0;
            next.disabled = index === items.length - 1;
            if (focus) buttons[index].focus({ preventScroll: true });
            if (reveal) {
                const target = buttons[index].parentElement;
                const box = track.getBoundingClientRect();
                const child = target.getBoundingClientRect();
                if (child.left < box.left) track.scrollLeft += child.left - box.left - 6;
                else if (child.right > box.right) track.scrollLeft += child.right - box.right + 6;
            }
        }

        function thumbPlaceholder(video) {
            const placeholder = makeText('span', video ? '▶' : '照片', 'carbon-thumb-placeholder');
            placeholder.setAttribute('aria-hidden', 'true');
            return placeholder;
        }

        buttons.forEach((button, i) => {
            button.addEventListener('click', () => show(i, false, true));
            button.addEventListener('keydown', event => {
                const candidate = {
                    ArrowLeft: Math.max(0, i - 1),
                    ArrowRight: Math.min(items.length - 1, i + 1),
                    Home: 0,
                    End: items.length - 1,
                }[event.key];
                if (candidate === undefined) return;
                event.preventDefault();
                show(candidate, true, true);
                if (current === candidate) buttons[candidate].focus({ preventScroll: true });
            });
        });
        previous.addEventListener('click', () => show(current - 1, current === 1, true));
        next.addEventListener('click', () => show(current + 1, current === items.length - 2, true));
        stage.addEventListener('error', () => { fileError.hidden = false; });
        picker.hidden = items.length < 2;
        gallery.hidden = false;
        show(0, false, false);
    }

    const consultation = root.querySelector('.carbon-consult');
    consultation.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const toggle = document.getElementById('consult-form-toggle');
        const form = document.getElementById('consult-form');
        if (!toggle || !form || !form.hidden) return;
        event.preventDefault();
        toggle.click();
        // Keep the original consultation control as the keyboard focus target.
        toggle.focus({ preventScroll: true });
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    fetch(api, { signal: controller.signal, credentials: 'omit', cache: 'no-store' })
        .then(response => {
            if (!response.ok) throw new Error('公開工程案例暫時無法載入。');
            return response.json();
        })
        .then(payload => {
            const { images, videos } = normalize(payload);
            renderGallery('image', images);
            renderGallery('video', videos);
            status.hidden = images.length + videos.length > 0;
        })
        .catch(() => {
            status.textContent = '工程案例目前無法載入，請稍後再試。';
        })
        .finally(() => clearTimeout(timeout));
})();
