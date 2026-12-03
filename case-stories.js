(() => {
  const root = document.querySelector('#case-stories');
  const jump = document.querySelector('[data-case-stories-jump]');
  if (!root || !jump) return;
  const base = 'https://muguang-admin.qazabc0938.workers.dev/api/public/stories';
  const uid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const categories = ['住宅案例', '店面案例'];
  const matches = new Map();
  const imagePath = id => base + '/media/' + id + '/file';
  const el = (name, cls, str) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    if (str) node.textContent = str;
    return node;
  };
  const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
  function picture(row, decorative = true) {
    const img = el('img');
    img.alt = decorative ? '' : row.title;
    img.src = imagePath(row.id);
    img.loading = 'lazy';
    img.decoding = 'async';
    return img;
  }
  function reveal() {
    const story = matches.get(location.hash);
    if (!story) return;
    story.open = true;
    story.scrollIntoView({ block: 'start' });
  }
  function render(item, directory, catalogue) {
    const cover = item.images.find(x => x.is_cover) || item.images[0];
    const hash = '#story-' + item.id;
    const tile = el('a', 'case-tile');
    tile.href = hash;
    const tileText = el('span');
    if (item.area) tileText.append(el('small', '', item.area));
    tileText.append(el('strong', '', item.title));
    if (item.category === '店面案例' && item.description) tileText.append(el('span', 'case-shop-description', item.description));
    tileText.append(el('span', 'case-tile-link', '看工程照片 ›'));
    tile.append(picture(cover), tileText);
    tile.addEventListener('click', ev => {
      if (ev.button === 0 && !ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && location.hash === hash) reveal();
    });
    const listItem = el('li');
    listItem.append(tile);
    directory.append(listItem);

    const details = el('details', 'case-story'); details.id = hash.slice(1);
    const summary = el('summary');
    summary.append(el('strong', '', item.title), el('small', '', item.images.length + ' 張照片'));
    const panel = el('div', 'case-story-panel');
    if (item.description) panel.append(el('p', '', item.description));
    const viewer = el('figure', 'case-viewer');
    const mainImg = picture(cover, false);
    const cap = el('figcaption', '', cover.title);
    cap.setAttribute('aria-live', 'polite');
    viewer.append(mainImg, cap);
    const thumbs = el('ul', 'case-thumbs');
    thumbs.setAttribute('aria-label', '切換工程照片');
    const buttons = [];
    for (const row of item.images) {
      const option = el('button');
      option.type = 'button';
      option.setAttribute('aria-pressed', String(row.id === cover.id));
      option.setAttribute('aria-label', row.title);
      const marker = row.title.split('｜')[0];
      option.append(picture(row), el('span', '', ['完工','原況','施工','細節'].includes(marker) ? marker : '照片 ' + (buttons.length + 1)));
      option.addEventListener('click', () => {
        for (const button of buttons) button.setAttribute('aria-pressed', String(button === option));
        mainImg.alt = row.title;
        mainImg.src = imagePath(row.id);
        cap.textContent = row.title;
      });
      buttons.push(option);
      const li = el('li'); li.append(option); thumbs.append(li);
    }
    panel.append(viewer, thumbs);
    details.append(summary, panel);
    catalogue.append(details);
    matches.set(hash, details);
  }
  function normalize(payload) {
    if (!Array.isArray(payload?.projects)) return [];
    const seen = new Set();
    return payload.projects.slice(0, 150).flatMap(item => {
      if (!item || !uid.test(item.id) || seen.has(item.id) || !categories.includes(item.category) || !Array.isArray(item.images)) return [];
      const title = text(item.title, 120);
      const images = item.images.slice(0, 100).filter(x => x && uid.test(x.id)).map(row => ({
        id: row.id, title: text(row.title, 120) || '工程照片', is_cover: row.is_cover === 1,
      }));
      if (!title || !images.length) return [];
      seen.add(item.id);
      const city = text(item.city, 10), district = text(item.district, 10);
      return [{ id: item.id, title, description: text(item.description, 1200), category: item.category, area: city && district ? city + district : '', images }];
    });
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  fetch(base, { signal: controller.signal, credentials: 'omit' })
    .then(response => { if (!response.ok) throw new Error(); return response.json(); })
    .then(payload => {
      const cases = normalize(payload);
      if (!cases.length) return;
      const catalogue = root.querySelector('.case-stories-detail');
      for (const category of categories) {
        const entries = cases.filter(item => item.category === category);
        if (!entries.length) continue;
        const panel = root.querySelector(category === '住宅案例' ? '[data-residential-cases]' : '[data-shop-cases]');
        const directory = panel.querySelector('.case-grid');
        entries.forEach(item => render(item, directory, catalogue));
        panel.hidden = false;
        if (category === '店面案例') {
          const serviceLink = document.querySelector('[data-service-shop]');
          if (serviceLink) {
            const featured = entries[0];
            const cover = featured.images.find(row => row.is_cover) || featured.images[0];
            const image = picture(cover);
            image.className = 'site-service-photo';
            image.width = 480;
            image.height = 300;
            image.addEventListener('error', () => image.remove(), { once: true });
            serviceLink.href = '#shop-stories';
            serviceLink.prepend(image);
          }
        }
      }
      root.hidden = false;
      jump.hidden = false;
      window.addEventListener('hashchange', reveal);
      reveal();
    }).catch(() => { /* Hide the whole section if no confirmed publication is available. */ })
    .finally(() => clearTimeout(timeout));
})();
