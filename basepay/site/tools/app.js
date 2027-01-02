(() => {
  const state = { data: null, filter: 'All', query: '', sort: 'newest' };

  function withReferral(url, code) {
    if (!code || !url || !url.startsWith('https://apify.com/')) return url;
    const parsed = new URL(url);
    parsed.searchParams.set('fpr', code);
    return parsed.href;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  function platformLabel(platform) {
    if (platform === 'chrome') return 'Chrome Extension';
    if (platform === 'web') return 'Live Web Tool';
    if (platform === 'apify') return 'Apify Scraper';
    if (platform === 'shopify') return 'Shopify App';
    if (platform === 'n8n') return 'Free n8n';
    if (platform === 'wordpress') return 'WordPress Plugin';
    return platform;
  }

  function ctaLabel(item) {
    if (item.platform === 'chrome') return 'Add to Chrome (Free)';
    if (item.platform === 'web') return 'Open Live Tool';
    if (item.platform === 'apify') return 'Open on Apify Store';
    if (item.platform === 'n8n') return 'Get free JSON templates';
    if (item.platform === 'wordpress') return 'Install from WordPress.org';
    if (item.url && item.url.includes('youtu')) return 'Watch demo video';
    return 'View app details';
  }

  function renderFilters(categories) {
    const el = document.getElementById('filters');
    const items = ['All', 'Chrome', 'WordPress', 'Web Tools', 'Apify', 'Shopify', 'Free n8n', ...categories];
    el.innerHTML = items.map((label) => (
      `<button type="button" class="pill${state.filter === label ? ' active' : ''}" data-filter="${escapeHtml(label)}">${escapeHtml(label)}</button>`
    )).join('');
  }

  function renderGrid() {
    const { products, studio } = state.data;
    const q = state.query.trim().toLowerCase();
    let list = products.filter((item) => {
      if (state.filter === 'Chrome' && item.platform !== 'chrome') return false;
      if (state.filter === 'Web Tools' && item.platform !== 'web') return false;
      if (state.filter === 'Apify' && item.platform !== 'apify') return false;
      if (state.filter === 'Shopify' && item.platform !== 'shopify') return false;
      if (state.filter === 'Free n8n' && item.platform !== 'n8n') return false;
      if (state.filter === 'WordPress' && item.platform !== 'wordpress') return false;
      if (!['All', 'Chrome', 'Web Tools', 'WordPress', 'Apify', 'Shopify', 'Free n8n'].includes(state.filter) && item.category !== state.filter) return false;
      if (!q) return true;
      const hay = [item.title, item.category, item.platform, item.summary, item.pricing, ...(item.outputs || [])].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if (state.sort === 'az') list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    else if (state.sort === 'platform') list = [...list].sort((a, b) => a.platform.localeCompare(b.platform) || a.title.localeCompare(b.title));
    else list = [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const grid = document.getElementById('grid');
    const empty = document.getElementById('empty');
    if (!list.length) {
      grid.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    grid.innerHTML = list.map((item) => {
      const href = withReferral(item.url, studio.apifyReferralCode);
      const badgeClass = item.platform === 'apify' ? 'badge-apify' : item.platform === 'chrome' ? 'badge-chrome' : item.platform === 'web' ? 'badge-web' : item.platform === 'n8n' ? 'badge-n8n' : 'badge-shopify';
      const proBtn = item.proUrl
        ? `<a class="card-pro" href="${escapeHtml(item.proUrl)}" target="_blank" rel="noopener">${escapeHtml(item.proLabel || 'Get Pro')} &rarr;</a>`
        : '';
      return `
        <article class="card">
          <div class="card-top">
            <span class="badge ${badgeClass}">${escapeHtml(platformLabel(item.platform))} · ${escapeHtml(item.category)}</span>
            <span class="status">${escapeHtml(item.status)}</span>
          </div>
          <h3>${escapeHtml(item.title)}</h3>
          <p class="price">${escapeHtml(item.pricing)}</p>
          <p class="summary">${escapeHtml(item.summary)}</p>
          <div class="tags">${(item.outputs || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>
          <div class="card-actions">
            <a class="card-cta" href="${escapeHtml(href)}" target="_blank" rel="noopener">
              <span>${escapeHtml(ctaLabel(item))}</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
            ${proBtn}
          </div>
        </article>`;
    }).join('');
  }

  async function init() {
    const response = await fetch('./catalog.json');
    state.data = await response.json();
    const { products, studio } = state.data;

    const apifyProfile = withReferral(studio.apifyProfileUrl, studio.apifyReferralCode);
    const apifyBtn = document.getElementById('hero-apify');
    if (apifyBtn) apifyBtn.href = apifyProfile;
    if (studio.apifyReferralCode) {
      const note = document.getElementById('affiliate-note');
      if (note) note.textContent = 'Apify links include a partner referral code that supports maintenance at no extra cost to you.';
    }

    document.getElementById('stat-total').textContent = String(products.length);
    document.getElementById('stat-apify').textContent = String(products.filter((p) => p.platform === 'wordpress' || p.platform === 'chrome').length);
    document.getElementById('stat-shopify').textContent = String(products.filter((p) => p.platform === 'apify').length);
    document.getElementById('stat-n8n').textContent = String(products.filter((p) => p.platform === 'web').length);

    const categories = [...new Set(products.map((p) => p.category))];
    renderFilters(categories);
    renderGrid();

    document.getElementById('filters').addEventListener('click', (event) => {
      const btn = event.target.closest('[data-filter]');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      renderFilters(categories);
      renderGrid();
    });
    document.getElementById('search').addEventListener('input', (event) => {
      state.query = event.target.value;
      renderGrid();
    });
    document.getElementById('sort').addEventListener('change', (event) => {
      state.sort = event.target.value;
      renderGrid();
    });
  }

  init().catch((err) => {
    document.getElementById('grid').innerHTML = `<p class="empty">Failed to load tools catalog: ${escapeHtml(err.message)}</p>`;
  });
})();
