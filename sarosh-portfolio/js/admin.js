/* ============================================================
   PORTFOLIO ADMIN PANEL JS
   MongoDB Atlas (Instant Draft/Publish + Contact Inbox)
   with Local Draft + GitHub Publish Fallback
   ============================================================ */
(function () {
  const DRAFT_KEY = 'msf_draft_data';
  const GH_KEY = 'msf_gh_config';
  const SNAPSHOTS_KEY = 'msf_snapshots';
  const SESSION_KEY = 'msf_admin_logged_in';
  const JWT_KEY = 'msf_jwt_token';
  const GATEWAY_KEY = 'msf_gateway_url';

  const getGateway = () => (typeof window.getGatewayUrl === 'function' ? window.getGatewayUrl() : '');
  const getJwt = () => sessionStorage.getItem(JWT_KEY) || '';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${getJwt()}`
  });

  const THEMES = [
    { id: 'charcoal-orange', name: 'Charcoal Orange', desc: 'Default cinematic dark', colors: ['#0A0A0D', '#FF5A1F', '#2F8FFF'] },
    { id: 'midnight-blue', name: 'Midnight Blue', desc: 'Deep navy & sky cyan', colors: ['#060B16', '#38BDF8', '#6366F1'] },
    { id: 'slate-purple', name: 'Slate Purple', desc: 'Smoky violet & magenta', colors: ['#0B0A14', '#A855F7', '#EC4899'] },
    { id: 'emerald-dark', name: 'Emerald Dark', desc: 'Forest obsidian & teal', colors: ['#060E0B', '#10B981', '#06B6D4'] },
    { id: 'crimson-gold', name: 'Crimson Gold', desc: 'Black, crimson & amber', colors: ['#0D080A', '#EF4444', '#F59E0B'] }
  ];

  let liveData = null;
  let draftData = null;
  let apiSnapshots = [];
  let mongoConnected = false;
  let mongoStatusDetail = 'Checking API connection…';
  let draftSyncTimer = null;

  /* ---------- Utilities ---------- */
  const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

  const sha256 = async (text) => {
    const buf = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  const escapeHtml = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const getByPath = (obj, path) => path.split('.').reduce((acc, k) => (acc ? acc[k] : undefined), obj);
  const setByPath = (obj, path, val) => {
    const keys = path.split('.');
    let cur = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]]) cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  };

  const showToast = (msg, isError = false) => {
    const el = document.getElementById('adminToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-error', isError);
    el.hidden = false;
    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.hidden = true; }, 4200);
  };

  const applyTheme = (theme) => {
    if (!theme || theme === 'charcoal-orange') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  };

  const saveDraft = () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draftData));
    updateDraftBadge();
    const gw = getGateway();
    if (mongoConnected && gw && getJwt()) {
      clearTimeout(draftSyncTimer);
      draftSyncTimer = setTimeout(async () => {
        try {
          await fetch(`${gw}/api/admin/draft`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify({ data: draftData })
          });
        } catch (e) {
          console.warn('Draft sync to Gateway failed:', e);
        }
      }, 450);
    }
  };

  const updateDraftBadge = () => {
    const badge = document.getElementById('draftBadge');
    if (!badge || !liveData || !draftData) return;
    const isDirty = JSON.stringify(liveData) !== JSON.stringify(draftData);
    badge.textContent = isDirty ? 'Unsaved Draft Changes' : 'In Sync with Live';
    badge.classList.toggle('is-dirty', isDirty);
  };

  /* ---------- Image Resize/Compression ---------- */
  const compressImageFile = (file, maxWidth = 1200, quality = 0.85) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let { width, height } = img;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  /* ---------- MongoDB Gateway Health & Data Loading ---------- */
  const checkMongoHealth = async () => {
    const gw = getGateway();
    if (!gw) {
      mongoConnected = false;
      mongoStatusDetail = 'No Gateway URL configured (using local Draft + GitHub mode).';
      return false;
    }
    try {
      const res = await fetch(`${gw}/api/health`, { cache: 'no-store' });
      const info = await res.json().catch(() => null);
      if (res.ok && info && info.ok) {
        mongoConnected = true;
        mongoStatusDetail = `Connected to Gateway (${gw} → DB: ${info.database})`;
        return true;
      }
      mongoConnected = false;
      mongoStatusDetail = (info && info.message) || 'Gateway reachable, but MongoDB connection failed.';
      return false;
    } catch {
      mongoConnected = false;
      mongoStatusDetail = `Cannot reach Gateway at ${gw}. Make sure mongodb-gateway is running.`;
      return false;
    }
  };

  const loadInitialData = async (isPanelPage) => {
    await checkMongoHealth();
    const gw = getGateway();

    if (mongoConnected && isPanelPage) {
      if (!getJwt()) {
        sessionStorage.removeItem(SESSION_KEY);
        window.location.replace('admin.html');
        return false;
      }
      try {
        const res = await fetch(`${gw}/api/admin/site-data`, {
          cache: 'no-store',
          headers: { 'Authorization': `Bearer ${getJwt()}` }
        });
        if (res.status === 401 || res.status === 403) {
          sessionStorage.removeItem(SESSION_KEY);
          sessionStorage.removeItem(JWT_KEY);
          window.location.replace('admin.html');
          return false;
        }
        if (res.ok) {
          const payload = await res.json();
          liveData = payload.live;
          draftData = payload.draft;
          apiSnapshots = payload.snapshots || [];
          localStorage.setItem(DRAFT_KEY, JSON.stringify(draftData));
          if (draftData) applyTheme(draftData.theme);
          return true;
        }
      } catch (e) {
        console.warn('Failed to load draft from MongoDB Gateway:', e);
      }
    }

    try {
      const res = await fetch('data/site-data.json', { cache: 'no-store' });
      if (res.ok) liveData = await res.json();
    } catch (e) {
      console.warn('Could not fetch data/site-data.json:', e);
    }
    const rawDraft = localStorage.getItem(DRAFT_KEY);
    if (rawDraft) {
      try { draftData = JSON.parse(rawDraft); } catch (e) { draftData = null; }
    }
    if (!draftData && liveData) {
      draftData = deepClone(liveData);
    }
    if (draftData) applyTheme(draftData.theme);
    return true;
  };

  /* ---------- Login Flow (admin.html) ---------- */
  const initLogin = async () => {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;
    const loginError = document.getElementById('loginError');
    const loginHint = document.getElementById('loginHint');
    const gwInput = document.getElementById('loginGatewayUrl');

    if (gwInput) {
      gwInput.value = getGateway();
    }

    if (mongoConnected && getJwt()) {
      try {
        const authRes = await fetch(`${getGateway()}/api/auth/me`, {
          cache: 'no-store',
          headers: { 'Authorization': `Bearer ${getJwt()}` }
        });
        if (authRes.ok) {
          sessionStorage.setItem(SESSION_KEY, '1');
          window.location.replace('admin-panel.html');
          return;
        }
      } catch {}
    } else if (!mongoConnected && sessionStorage.getItem(SESSION_KEY) === '1' && draftData && !getGateway()) {
      window.location.replace('admin-panel.html');
      return;
    }

    const activeAdmin = (draftData && draftData.admin) || (liveData && liveData.admin) || {
      username: 'admin',
      passwordHash: 'e86f78a8a3caf0b60d8e74e5942aa6d86dc150cd3c03338aef25b7d2d7e3acc7',
      isDefaultPassword: true
    };

    if (loginHint && activeAdmin.isDefaultPassword === false) {
      loginHint.hidden = true;
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginError.textContent = '';
      const user = document.getElementById('loginUser').value.trim();
      const pass = document.getElementById('loginPass').value;

      if (gwInput) {
        const typedGw = gwInput.value.trim().replace(/\/+$/, '');
        if (typedGw) {
          localStorage.setItem(GATEWAY_KEY, typedGw);
        } else {
          localStorage.removeItem(GATEWAY_KEY);
        }
        await checkMongoHealth();
      }

      const gw = getGateway();
      if (gw) {
        if (!mongoConnected) {
          loginError.textContent = mongoStatusDetail;
          return;
        }
        try {
          const res = await fetch(`${gw}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: user, password: pass })
          });
          const result = await res.json().catch(() => ({}));
          if (res.ok && result.ok && result.token) {
            sessionStorage.setItem(JWT_KEY, result.token);
            sessionStorage.setItem(SESSION_KEY, '1');
            window.location.href = 'admin-panel.html';
            return;
          }
          loginError.textContent = result.error || 'Invalid username or password.';
          return;
        } catch {
          loginError.textContent = `Could not reach Gateway at ${gw}.`;
          return;
        }
      }

      if (!draftData) {
        loginError.textContent = 'Site data could not be loaded. Run on a local server or enter a Gateway URL.';
        return;
      }
      const hash = await sha256(pass);
      const expectedUser = (draftData.admin && draftData.admin.username) || 'admin';
      const expectedHash = (draftData.admin && draftData.admin.passwordHash) || activeAdmin.passwordHash;

      if (user === expectedUser && hash === expectedHash) {
        sessionStorage.setItem(SESSION_KEY, '1');
        window.location.href = 'admin-panel.html';
      } else {
        loginError.textContent = 'Invalid username or password.';
      }
    });
  };

  /* ---------- GitHub API Helpers ---------- */
  const getGhConfig = () => {
    try {
      return JSON.parse(localStorage.getItem(GH_KEY) || '{}');
    } catch { return {}; }
  };

  const setGhConfig = (cfg) => {
    localStorage.setItem(GH_KEY, JSON.stringify(cfg));
  };

  const ghRequest = async (cfg, repoPath, method = 'GET', body = null) => {
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${repoPath}`;
    const opts = {
      method,
      headers: {
        'Authorization': `Bearer ${cfg.token}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      }
    };
    if (body) opts.body = JSON.stringify(body);
    return fetch(method === 'GET' ? `${url}?ref=${encodeURIComponent(cfg.branch)}` : url, opts);
  };

  const commitFileToGithub = async (cfg, repoPath, base64Content, message) => {
    let sha = undefined;
    const getRes = await ghRequest(cfg, repoPath, 'GET');
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }
    const putBody = {
      message,
      content: base64Content,
      branch: cfg.branch
    };
    if (sha) putBody.sha = sha;
    const putRes = await ghRequest(cfg, repoPath, 'PUT', putBody);
    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(err.message || `GitHub API error (${putRes.status})`);
    }
    return putRes.json();
  };

  const utf8ToBase64 = (str) => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  };

  /* ---------- Snapshots ---------- */
  const saveSnapshot = (dataObj) => {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(SNAPSHOTS_KEY) || '[]'); } catch { list = []; }
    list.unshift({
      date: new Date().toISOString(),
      theme: dataObj.theme,
      data: deepClone(dataObj)
    });
    list = list.slice(0, 5);
    localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(list));
  };

  /* ---------- Editors Rendering ---------- */
  const updateMongoStatusUI = () => {
    const gwInput = document.getElementById('gatewayUrlInput');
    if (gwInput && !gwInput.value) gwInput.value = getGateway();
    const statusEl = document.getElementById('mongoStatusMsg');
    if (statusEl) {
      statusEl.textContent = mongoStatusDetail;
      statusEl.style.color = mongoConnected ? '#34D399' : '';
    }
    const pubBtn = document.getElementById('publishBtn');
    if (pubBtn) {
      pubBtn.textContent = mongoConnected ? 'Publish Live (Gateway)' : 'Publish to GitHub';
    }
  };

  const renderAllEditors = () => {
    if (!draftData) return;
    updateMongoStatusUI();
    updateDraftBadge();
    renderSetupTab();
    renderThemeTab();
    renderBoundInputs();
    renderHomeEditors();
    renderPortfolioEditor();
    renderAboutEditors();
    renderServicesEditor();
    renderAwardsEditor();
    renderSnapshotsTab();
    loadInbox();
  };

  const renderBoundInputs = () => {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      const path = el.getAttribute('data-bind');
      const val = getByPath(draftData, path);
      el.value = val !== undefined && val !== null ? val : '';
      if (!el._bound) {
        el.addEventListener('input', () => {
          setByPath(draftData, path, el.value);
          saveDraft();
        });
        el._bound = true;
      }
    });
  };

  const renderSetupTab = () => {
    const cfg = getGhConfig();
    document.getElementById('ghOwner').value = cfg.owner || 'Rafai1Abdur';
    document.getElementById('ghRepo').value = cfg.repo || 'Potfolio-Website';
    document.getElementById('ghBranch').value = cfg.branch || 'website-edit';
    document.getElementById('ghBasePath').value = cfg.basePath !== undefined ? cfg.basePath : 'sarosh-portfolio';
    document.getElementById('ghToken').value = cfg.token || '';
  };

  const renderThemeTab = () => {
    const grid = document.getElementById('themeGrid');
    grid.innerHTML = THEMES.map((t) => `
      <button type="button" class="theme-card ${draftData.theme === t.id ? 'is-selected' : ''}" data-theme-id="${t.id}">
        <div class="theme-swatches">
          ${t.colors.map((c) => `<span style="background:${c}"></span>`).join('')}
        </div>
        <strong>${t.name}</strong>
        <small>${t.desc}</small>
      </button>
    `).join('');

    grid.querySelectorAll('.theme-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.theme = btn.getAttribute('data-theme-id');
        applyTheme(draftData.theme);
        saveDraft();
        renderThemeTab();
        showToast(`Theme switched to ${btn.querySelector('strong').textContent} (Draft)`);
      });
    });

    // Brand fields
    const bindBrand = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = (draftData.brand && draftData.brand[key]) || '';
      if (!el._bound) {
        el.addEventListener('input', () => {
          draftData.brand[key] = el.value;
          saveDraft();
        });
        el._bound = true;
      }
    };
    bindBrand('brandMark', 'mark');
    bindBrand('brandName', 'name');
    bindBrand('brandFullName', 'fullName');
    bindBrand('brandFooterNote', 'footerNote');
    bindBrand('brandTagline', 'tagline');
  };

  const renderHomeEditors = () => {
    // Hero photo preview
    const preview = document.getElementById('heroPhotoPreview');
    const imgSrc = draftData.home.hero.profileImage;
    preview.innerHTML = imgSrc ? `<img src="${escapeHtml(imgSrc)}" alt="Profile">` : 'MSF';

    // Stats
    const statsWrap = document.getElementById('statsEditor');
    statsWrap.innerHTML = draftData.home.stats.map((s, i) => `
      <div class="repeater-item">
        <div class="admin-grid-3">
          <div class="admin-field"><label>Number</label><input type="number" step="0.1" value="${escapeHtml(s.number)}" data-stat="${i}" data-k="number"></div>
          <div class="admin-field"><label>Suffix (e.g. +, /5)</label><input type="text" value="${escapeHtml(s.suffix)}" data-stat="${i}" data-k="suffix"></div>
          <div class="admin-field"><label>Label</label><input type="text" value="${escapeHtml(s.label)}" data-stat="${i}" data-k="label"></div>
        </div>
      </div>
    `).join('');
    statsWrap.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-stat'));
        const k = inp.getAttribute('data-k');
        draftData.home.stats[i][k] = k === 'number' ? parseFloat(inp.value || '0') : inp.value;
        saveDraft();
      });
    });

    // Home Services Teaser
    const hsWrap = document.getElementById('homeServicesEditor');
    hsWrap.innerHTML = draftData.home.servicesTeaser.items.map((item, i) => `
      <div class="repeater-item">
        <div class="admin-grid-2">
          <div class="admin-field"><label>Title</label><input type="text" value="${escapeHtml(item.title)}" data-hs="${i}" data-k="title"></div>
          <div class="admin-field"><label>Accent</label>
            <select data-hs="${i}" data-k="iconColor">
              <option value="orange" ${item.iconColor !== 'blue' ? 'selected' : ''}>Primary Accent</option>
              <option value="blue" ${item.iconColor === 'blue' ? 'selected' : ''}>Secondary Accent</option>
            </select>
          </div>
        </div>
        <div class="admin-field"><label>One-line Description</label><input type="text" value="${escapeHtml(item.desc)}" data-hs="${i}" data-k="desc"></div>
      </div>
    `).join('');
    hsWrap.querySelectorAll('input, select').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-hs'));
        const k = inp.getAttribute('data-k');
        draftData.home.servicesTeaser.items[i][k] = inp.value;
        saveDraft();
      });
    });

    // Featured Work
    const fwWrap = document.getElementById('featuredWorkEditor');
    fwWrap.innerHTML = draftData.home.featuredWork.items.map((item, i) => `
      <div class="repeater-item">
        <div class="image-upload-row">
          <div class="image-preview-box">${item.image ? `<img src="${escapeHtml(item.image)}" alt="">` : 'Gradient'}</div>
          <div class="image-upload-controls">
            <label class="btn btn--ghost btn--small upload-label">Upload Thumbnail<input type="file" accept="image/*" hidden data-fw-img="${i}"></label>
            ${item.image ? `<button type="button" class="btn btn--ghost btn--small" data-fw-clear="${i}">Use Gradient</button>` : ''}
          </div>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field"><label>Tag</label><input type="text" value="${escapeHtml(item.tag)}" data-fw="${i}" data-k="tag"></div>
          <div class="admin-field"><label>Title</label><input type="text" value="${escapeHtml(item.title)}" data-fw="${i}" data-k="title"></div>
        </div>
        <div class="admin-field"><label>Description</label><input type="text" value="${escapeHtml(item.desc)}" data-fw="${i}" data-k="desc"></div>
      </div>
    `).join('');
    fwWrap.querySelectorAll('input[data-fw]').forEach((inp) => {
      inp.addEventListener('input', () => {
        draftData.home.featuredWork.items[Number(inp.getAttribute('data-fw'))][inp.getAttribute('data-k')] = inp.value;
        saveDraft();
      });
    });
    fwWrap.querySelectorAll('input[data-fw-img]').forEach((inp) => {
      inp.addEventListener('change', async () => {
        if (!inp.files[0]) return;
        const idx = Number(inp.getAttribute('data-fw-img'));
        draftData.home.featuredWork.items[idx].image = await compressImageFile(inp.files[0]);
        saveDraft();
        renderHomeEditors();
      });
    });
    fwWrap.querySelectorAll('button[data-fw-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.home.featuredWork.items[Number(btn.getAttribute('data-fw-clear'))].image = '';
        saveDraft();
        renderHomeEditors();
      });
    });

    // Testimonials
    const tWrap = document.getElementById('testimonialsEditor');
    tWrap.innerHTML = draftData.home.testimonials.items.map((t, i) => `
      <div class="repeater-item">
        <div class="repeater-item__head">
          <span class="repeater-item__title">Testimonial #${i + 1}</span>
          <button type="button" class="btn-danger-ghost" data-del-testi="${i}">Remove</button>
        </div>
        <div class="admin-field"><label>Quote</label><textarea rows="2" data-testi="${i}" data-k="quote">${escapeHtml(t.quote)}</textarea></div>
        <div class="admin-grid-3">
          <div class="admin-field"><label>Initials</label><input type="text" value="${escapeHtml(t.initials)}" data-testi="${i}" data-k="initials"></div>
          <div class="admin-field"><label>Name / Title</label><input type="text" value="${escapeHtml(t.name)}" data-testi="${i}" data-k="name"></div>
          <div class="admin-field"><label>Company / Role</label><input type="text" value="${escapeHtml(t.role)}" data-testi="${i}" data-k="role"></div>
        </div>
      </div>
    `).join('');
    tWrap.querySelectorAll('[data-testi]').forEach((inp) => {
      inp.addEventListener('input', () => {
        draftData.home.testimonials.items[Number(inp.getAttribute('data-testi'))][inp.getAttribute('data-k')] = inp.value;
        saveDraft();
      });
    });
    tWrap.querySelectorAll('[data-del-testi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.home.testimonials.items.splice(Number(btn.getAttribute('data-del-testi')), 1);
        saveDraft();
        renderHomeEditors();
      });
    });

    // Brands CSV
    const brandsInput = document.getElementById('brandsCsvInput');
    brandsInput.value = (draftData.home.brands.items || []).join(', ');
    if (!brandsInput._bound) {
      brandsInput.addEventListener('input', () => {
        draftData.home.brands.items = brandsInput.value.split(',').map((s) => s.trim()).filter(Boolean);
        saveDraft();
      });
      brandsInput._bound = true;
    }
  };

  const renderPortfolioEditor = () => {
    const wrap = document.getElementById('projectsEditor');
    const cats = [
      { v: 'sap', l: 'SAP S/4HANA' },
      { v: 'marketing', l: 'Digital Marketing' },
      { v: 'ecommerce', l: 'ECommerce' },
      { v: 'robotics', l: 'Robotics/STEM' },
      { v: 'ai', l: 'AI Automation' }
    ];
    wrap.innerHTML = draftData.portfolio.projects.map((p, i) => `
      <div class="repeater-item">
        <div class="repeater-item__head">
          <span class="repeater-item__title">${escapeHtml(p.title || 'Untitled Project')}</span>
          <div class="repeater-item__controls">
            <label class="toggle-check"><input type="checkbox" ${p.visible !== false ? 'checked' : ''} data-proj-vis="${i}"> Visible</label>
            <button type="button" class="btn-danger-ghost" data-del-proj="${i}">Delete</button>
          </div>
        </div>
        <div class="image-upload-row">
          <div class="image-preview-box">${p.image ? `<img src="${escapeHtml(p.image)}" alt="">` : 'Gradient'}</div>
          <div class="image-upload-controls">
            <label class="btn btn--ghost btn--small upload-label">Upload Image<input type="file" accept="image/*" hidden data-proj-img="${i}"></label>
            ${p.image ? `<button type="button" class="btn btn--ghost btn--small" data-proj-clear="${i}">Use Gradient</button>` : ''}
          </div>
        </div>
        <div class="admin-grid-3">
          <div class="admin-field"><label>Category</label>
            <select data-proj="${i}" data-k="category">
              ${cats.map((c) => `<option value="${c.v}" ${p.category === c.v ? 'selected' : ''}>${c.l}</option>`).join('')}
            </select>
          </div>
          <div class="admin-field"><label>Badge Tag</label><input type="text" value="${escapeHtml(p.tag)}" data-proj="${i}" data-k="tag"></div>
          <div class="admin-field"><label>Card Title</label><input type="text" value="${escapeHtml(p.title)}" data-proj="${i}" data-k="title"></div>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field"><label>Lightbox Full Title</label><input type="text" value="${escapeHtml(p.fullTitle || p.title)}" data-proj="${i}" data-k="fullTitle"></div>
          <div class="admin-field"><label>Short Card Line</label><input type="text" value="${escapeHtml(p.line)}" data-proj="${i}" data-k="line"></div>
        </div>
        <div class="admin-field"><label>Full Lightbox Description</label><textarea rows="2" data-proj="${i}" data-k="desc">${escapeHtml(p.desc)}</textarea></div>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-proj]').forEach((el) => {
      el.addEventListener('input', () => {
        const idx = Number(el.getAttribute('data-proj'));
        const k = el.getAttribute('data-k');
        draftData.portfolio.projects[idx][k] = el.value;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-proj-vis]').forEach((el) => {
      el.addEventListener('change', () => {
        draftData.portfolio.projects[Number(el.getAttribute('data-proj-vis'))].visible = el.checked;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-del-proj]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.portfolio.projects.splice(Number(btn.getAttribute('data-del-proj')), 1);
        saveDraft();
        renderPortfolioEditor();
      });
    });
    wrap.querySelectorAll('[data-proj-img]').forEach((inp) => {
      inp.addEventListener('change', async () => {
        if (!inp.files[0]) return;
        draftData.portfolio.projects[Number(inp.getAttribute('data-proj-img'))].image = await compressImageFile(inp.files[0]);
        saveDraft();
        renderPortfolioEditor();
      });
    });
    wrap.querySelectorAll('[data-proj-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.portfolio.projects[Number(btn.getAttribute('data-proj-clear'))].image = '';
        saveDraft();
        renderPortfolioEditor();
      });
    });
  };

  const renderAboutEditors = () => {
    const narWrap = document.getElementById('narrativeEditor');
    narWrap.innerHTML = draftData.about.narrative.items.map((n, i) => `
      <div class="repeater-item">
        <div class="admin-grid-2">
          <div class="admin-field"><label>Number Mark</label><input type="text" value="${escapeHtml(n.mark)}" data-nar="${i}" data-k="mark"></div>
          <div class="admin-field"><label>Heading</label><input type="text" value="${escapeHtml(n.title)}" data-nar="${i}" data-k="title"></div>
        </div>
        <div class="admin-field"><label>Paragraph 1</label><textarea rows="2" data-nar="${i}" data-k="p1">${escapeHtml(n.p1)}</textarea></div>
        <div class="admin-field"><label>Paragraph 2</label><textarea rows="2" data-nar="${i}" data-k="p2">${escapeHtml(n.p2)}</textarea></div>
      </div>
    `).join('');
    narWrap.querySelectorAll('[data-nar]').forEach((el) => {
      el.addEventListener('input', () => {
        draftData.about.narrative.items[Number(el.getAttribute('data-nar'))][el.getAttribute('data-k')] = el.value;
        saveDraft();
      });
    });

    const tlWrap = document.getElementById('timelineEditor');
    tlWrap.innerHTML = draftData.about.timeline.items.map((m, i) => `
      <div class="repeater-item">
        <div class="repeater-item__head">
          <span class="repeater-item__title">${escapeHtml(m.title)}</span>
          <button type="button" class="btn-danger-ghost" data-del-tl="${i}">Remove</button>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field"><label>Label</label><input type="text" value="${escapeHtml(m.label)}" data-tl="${i}" data-k="label"></div>
          <div class="admin-field"><label>Title</label><input type="text" value="${escapeHtml(m.title)}" data-tl="${i}" data-k="title"></div>
        </div>
        <div class="admin-field"><label>Description</label><input type="text" value="${escapeHtml(m.desc)}" data-tl="${i}" data-k="desc"></div>
      </div>
    `).join('');
    tlWrap.querySelectorAll('[data-tl]').forEach((el) => {
      el.addEventListener('input', () => {
        draftData.about.timeline.items[Number(el.getAttribute('data-tl'))][el.getAttribute('data-k')] = el.value;
        saveDraft();
      });
    });
    tlWrap.querySelectorAll('[data-del-tl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.about.timeline.items.splice(Number(btn.getAttribute('data-del-tl')), 1);
        saveDraft();
        renderAboutEditors();
      });
    });

    const skWrap = document.getElementById('skillsEditor');
    skWrap.innerHTML = draftData.about.skills.items.map((s, i) => `
      <div class="repeater-item">
        <div class="admin-grid-3" style="align-items:end;">
          <div class="admin-field"><label>Skill Name</label><input type="text" value="${escapeHtml(s.name)}" data-sk="${i}" data-k="name"></div>
          <div class="admin-field"><label>Percentage (0-100)</label><input type="number" min="0" max="100" value="${escapeHtml(s.pct)}" data-sk="${i}" data-k="pct"></div>
          <div><button type="button" class="btn-danger-ghost" data-del-sk="${i}">Remove Skill</button></div>
        </div>
      </div>
    `).join('');
    skWrap.querySelectorAll('[data-sk]').forEach((el) => {
      el.addEventListener('input', () => {
        const idx = Number(el.getAttribute('data-sk'));
        const k = el.getAttribute('data-k');
        draftData.about.skills.items[idx][k] = k === 'pct' ? Math.min(100, Math.max(0, Number(el.value || 0))) : el.value;
        saveDraft();
      });
    });
    skWrap.querySelectorAll('[data-del-sk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.about.skills.items.splice(Number(btn.getAttribute('data-del-sk')), 1);
        saveDraft();
        renderAboutEditors();
      });
    });
  };

  const renderServicesEditor = () => {
    const wrap = document.getElementById('servicesEditor');
    wrap.innerHTML = draftData.services.items.map((s, i) => `
      <div class="repeater-item">
        <div class="repeater-item__head">
          <span class="repeater-item__title">${escapeHtml(s.title)}</span>
          <div class="repeater-item__controls">
            <label class="toggle-check"><input type="checkbox" ${s.featured ? 'checked' : ''} data-svc-feat="${i}"> Featured</label>
            <label class="toggle-check"><input type="checkbox" ${s.visible !== false ? 'checked' : ''} data-svc-vis="${i}"> Visible</label>
            <button type="button" class="btn-danger-ghost" data-del-svc="${i}">Delete</button>
          </div>
        </div>
        <div class="admin-grid-3">
          <div class="admin-field"><label>Service Title</label><input type="text" value="${escapeHtml(s.title)}" data-svc="${i}" data-k="title"></div>
          <div class="admin-field"><label>Starting Price</label><input type="text" value="${escapeHtml(s.amount)}" data-svc="${i}" data-k="amount"></div>
          <div class="admin-field"><label>Pricing Unit</label><input type="text" value="${escapeHtml(s.unit)}" data-svc="${i}" data-k="unit"></div>
        </div>
        <div class="admin-field"><label>Description</label><textarea rows="2" data-svc="${i}" data-k="desc">${escapeHtml(s.desc)}</textarea></div>
        <div class="admin-grid-2">
          <div class="admin-field"><label>Feature Tags (comma-separated)</label><input type="text" value="${escapeHtml((s.tags || []).join(', '))}" data-svc-tags="${i}"></div>
          <div class="admin-field"><label>Featured Badge Text</label><input type="text" value="${escapeHtml(s.badge || '')}" data-svc="${i}" data-k="badge"></div>
        </div>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-svc]').forEach((el) => {
      el.addEventListener('input', () => {
        draftData.services.items[Number(el.getAttribute('data-svc'))][el.getAttribute('data-k')] = el.value;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-svc-tags]').forEach((el) => {
      el.addEventListener('input', () => {
        draftData.services.items[Number(el.getAttribute('data-svc-tags'))].tags = el.value.split(',').map((t) => t.trim()).filter(Boolean);
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-svc-feat]').forEach((el) => {
      el.addEventListener('change', () => {
        draftData.services.items[Number(el.getAttribute('data-svc-feat'))].featured = el.checked;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-svc-vis]').forEach((el) => {
      el.addEventListener('change', () => {
        draftData.services.items[Number(el.getAttribute('data-svc-vis'))].visible = el.checked;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-del-svc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.services.items.splice(Number(btn.getAttribute('data-del-svc')), 1);
        saveDraft();
        renderServicesEditor();
      });
    });
  };

  const renderAwardsEditor = () => {
    const wrap = document.getElementById('awardsEditor');
    wrap.innerHTML = draftData.awards.items.map((a, i) => `
      <div class="repeater-item">
        <div class="repeater-item__head">
          <span class="repeater-item__title">${escapeHtml(a.title)}</span>
          <div class="repeater-item__controls">
            <label class="toggle-check"><input type="checkbox" ${a.visible !== false ? 'checked' : ''} data-awd-vis="${i}"> Visible</label>
            <button type="button" class="btn-danger-ghost" data-del-awd="${i}">Delete</button>
          </div>
        </div>
        <div class="admin-grid-3">
          <div class="admin-field"><label>Year</label><input type="text" value="${escapeHtml(a.year)}" data-awd="${i}" data-k="year"></div>
          <div class="admin-field"><label>Issued By</label><input type="text" value="${escapeHtml(a.issuer)}" data-awd="${i}" data-k="issuer"></div>
          <div class="admin-field"><label>Award Title</label><input type="text" value="${escapeHtml(a.title)}" data-awd="${i}" data-k="title"></div>
        </div>
        <div class="admin-field"><label>Why It Matters / Description</label><textarea rows="2" data-awd="${i}" data-k="desc">${escapeHtml(a.desc)}</textarea></div>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-awd]').forEach((el) => {
      el.addEventListener('input', () => {
        draftData.awards.items[Number(el.getAttribute('data-awd'))][el.getAttribute('data-k')] = el.value;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-awd-vis]').forEach((el) => {
      el.addEventListener('change', () => {
        draftData.awards.items[Number(el.getAttribute('data-awd-vis'))].visible = el.checked;
        saveDraft();
      });
    });
    wrap.querySelectorAll('[data-del-awd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftData.awards.items.splice(Number(btn.getAttribute('data-del-awd')), 1);
        saveDraft();
        renderAwardsEditor();
      });
    });
  };

  const loadInbox = async () => {
    const wrap = document.getElementById('inboxList');
    const badge = document.getElementById('inboxCountBadge');
    if (!wrap) return;

    if (!mongoConnected) {
      wrap.innerHTML = '<p class="admin-muted">Connect your MongoDB API Gateway in <strong>Database &amp; Security</strong> to receive and manage Contact Form messages here.</p>';
      if (badge) badge.textContent = '';
      return;
    }

    try {
      const res = await fetch(`${getGateway()}/api/admin/messages`, {
        cache: 'no-store',
        headers: { 'Authorization': `Bearer ${getJwt()}` }
      });
      if (!res.ok) {
        wrap.innerHTML = '<p class="admin-muted">Unable to load messages (check Gateway authorization).</p>';
        return;
      }
      const data = await res.json();
      const msgs = data.messages || [];
      const unread = msgs.filter((m) => !m.read).length;
      if (badge) badge.textContent = unread ? `(${unread})` : '';

      if (!msgs.length) {
        wrap.innerHTML = '<p class="admin-muted">No inquiries yet. Messages sent from the Contact page will appear here.</p>';
        return;
      }

      wrap.innerHTML = msgs.map((m) => `
        <div class="repeater-item">
          <div class="repeater-item__head">
            <div>
              <span class="repeater-item__title">${escapeHtml(m.name)} &lt;${escapeHtml(m.email)}&gt; ${m.read ? '' : '<span style="color:var(--orange-400);font-size:12px;">• Unread</span>'}</span>
              <p class="admin-muted">${new Date(m.createdAt).toLocaleString()} · ${escapeHtml(m.projectType || 'General')} · Budget: ${escapeHtml(m.budget || 'N/A')}</p>
            </div>
            <div class="repeater-item__controls">
              <button type="button" class="btn btn--ghost btn--small" data-msg-toggle="${escapeHtml(m._id)}" data-read="${m.read ? '1' : '0'}">${m.read ? 'Mark Unread' : 'Mark Read'}</button>
              <button type="button" class="btn-danger-ghost" data-msg-del="${escapeHtml(m._id)}">Delete</button>
            </div>
          </div>
          <p style="font-size:14px;color:var(--text-1);white-space:pre-wrap;">${escapeHtml(m.message)}</p>
        </div>
      `).join('');

      wrap.querySelectorAll('[data-msg-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-msg-toggle');
          const nextRead = btn.getAttribute('data-read') !== '1';
          await fetch(`${getGateway()}/api/admin/messages/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: authHeaders(),
            body: JSON.stringify({ read: nextRead })
          });
          loadInbox();
        });
      });

      wrap.querySelectorAll('[data-msg-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this message permanently?')) return;
          const id = btn.getAttribute('data-msg-del');
          await fetch(`${getGateway()}/api/admin/messages/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${getJwt()}` }
          });
          loadInbox();
        });
      });
    } catch {
      wrap.innerHTML = '<p class="admin-muted">Error loading messages from Gateway.</p>';
    }
  };

  const renderSnapshotsTab = () => {
    const wrap = document.getElementById('snapshotsList');
    let list = [];
    if (mongoConnected) {
      list = apiSnapshots || [];
    } else {
      try { list = JSON.parse(localStorage.getItem(SNAPSHOTS_KEY) || '[]'); } catch { list = []; }
    }
    if (!list.length) {
      wrap.innerHTML = '<p class="admin-muted">No published snapshots yet. Snapshots are created automatically each time you publish.</p>';
      return;
    }
    wrap.innerHTML = list.map((snap, i) => `
      <div class="repeater-item">
        <div class="repeater-item__head">
          <div>
            <span class="repeater-item__title">${new Date(snap.date).toLocaleString()}</span>
            <p class="admin-muted">Theme: ${escapeHtml(snap.theme || 'charcoal-orange')}</p>
          </div>
          <button type="button" class="btn btn--ghost btn--small" data-restore-snap="${i}">Restore into Draft</button>
        </div>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-restore-snap]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-restore-snap'));
        if (mongoConnected) {
          const res = await fetch(`${getGateway()}/api/admin/restore-snapshot`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ index: idx })
          });
          const payload = await res.json().catch(() => ({}));
          if (res.ok && payload.draft) {
            draftData = payload.draft;
            applyTheme(draftData.theme);
            localStorage.setItem(DRAFT_KEY, JSON.stringify(draftData));
            renderAllEditors();
            showToast('Snapshot restored into MongoDB Draft.');
          }
          return;
        }
        const snap = list[idx];
        if (!snap) return;
        draftData = deepClone(snap.data);
        applyTheme(draftData.theme);
        saveDraft();
        renderAllEditors();
        showToast('Snapshot restored into Draft. Preview or Publish when ready.');
      });
    });
  };

  /* ---------- Wire Global Actions ---------- */
  const wireEvents = () => {
    // Sidebar tabs
    document.querySelectorAll('.admin-nav__item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        document.querySelectorAll('.admin-nav__item').forEach((b) => b.classList.toggle('is-active', b === btn));
        document.querySelectorAll('.admin-panel').forEach((p) => p.classList.toggle('is-active', p.getAttribute('data-panel') === tab));
      });
    });

    // Topbar actions
    document.getElementById('previewDraftBtn').addEventListener('click', () => {
      saveDraft();
      window.open('index.html?preview=draft', '_blank');
    });

    document.getElementById('discardDraftBtn').addEventListener('click', async () => {
      if (!liveData) return;
      if (!confirm('Discard all unpublished draft changes and revert to the live site?')) return;
      if (mongoConnected) {
        const res = await fetch(`${getGateway()}/api/admin/discard`, {
          method: 'POST',
          headers: authHeaders()
        });
        const payload = await res.json().catch(() => ({}));
        if (res.ok && payload.draft) {
          draftData = payload.draft;
          applyTheme(draftData.theme);
          localStorage.setItem(DRAFT_KEY, JSON.stringify(draftData));
          renderAllEditors();
          showToast('MongoDB Draft reset to match the live website.');
          return;
        }
      }
      draftData = deepClone(liveData);
      applyTheme(draftData.theme);
      saveDraft();
      renderAllEditors();
      showToast('Draft reset to match the live website.');
    });

    document.getElementById('logoutBtn').addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(JWT_KEY);
      window.location.href = 'admin.html';
    });

    const saveGwBtn = document.getElementById('saveGatewayBtn');
    if (saveGwBtn) {
      saveGwBtn.addEventListener('click', async () => {
        const url = document.getElementById('gatewayUrlInput').value.trim().replace(/\/+$/, '');
        if (url) localStorage.setItem(GATEWAY_KEY, url);
        else localStorage.removeItem(GATEWAY_KEY);
        await checkMongoHealth();
        updateMongoStatusUI();
        showToast(mongoStatusDetail, !mongoConnected);
        if (mongoConnected && !getJwt()) {
          showToast('Gateway connected! Please sign in again to obtain a Gateway JWT token.');
        }
      });
    }

    const checkMongoBtn = document.getElementById('checkMongoBtn');
    if (checkMongoBtn) {
      checkMongoBtn.addEventListener('click', async () => {
        await checkMongoHealth();
        updateMongoStatusUI();
        showToast(mongoStatusDetail, !mongoConnected);
      });
    }

    const refreshInboxBtn = document.getElementById('refreshInboxBtn');
    if (refreshInboxBtn) {
      refreshInboxBtn.addEventListener('click', () => loadInbox());
    }

    // Hero photo upload
    document.getElementById('heroPhotoInput').addEventListener('change', async (e) => {
      if (!e.target.files[0]) return;
      draftData.home.hero.profileImage = await compressImageFile(e.target.files[0], 900, 0.88);
      saveDraft();
      renderHomeEditors();
      showToast('Profile photo updated in Draft.');
    });
    document.getElementById('clearHeroPhotoBtn').addEventListener('click', () => {
      draftData.home.hero.profileImage = '';
      saveDraft();
      renderHomeEditors();
    });

    // Add buttons
    document.getElementById('addTestiBtn').addEventListener('click', () => {
      draftData.home.testimonials.items.push({ quote: 'New client quote...', initials: 'N.C.', name: 'Client Name', role: 'Company' });
      saveDraft();
      renderHomeEditors();
    });
    document.getElementById('addProjectBtn').addEventListener('click', () => {
      draftData.portfolio.projects.unshift({
        id: 'proj-' + Date.now(),
        category: 'sap',
        tag: 'SAP S/4HANA',
        title: 'New Project',
        fullTitle: 'New Project — Case Study',
        line: 'Short one-line summary.',
        desc: 'Detailed description shown in the lightbox.',
        thumbClass: 'thumb--sap-1',
        image: '',
        visible: true
      });
      saveDraft();
      renderPortfolioEditor();
    });
    document.getElementById('addMilestoneBtn').addEventListener('click', () => {
      draftData.about.timeline.items.push({ label: 'Milestone', title: 'New Milestone', desc: 'Milestone description.' });
      saveDraft();
      renderAboutEditors();
    });
    document.getElementById('addSkillBtn').addEventListener('click', () => {
      draftData.about.skills.items.push({ name: 'New Skill', pct: 85 });
      saveDraft();
      renderAboutEditors();
    });
    document.getElementById('addServiceBtn').addEventListener('click', () => {
      draftData.services.items.push({
        id: 'svc-' + Date.now(),
        title: 'New Service',
        desc: 'Describe what is included in this service.',
        amount: '$200',
        unit: 'per project',
        tags: [],
        iconColor: 'orange',
        featured: false,
        badge: '',
        visible: true
      });
      saveDraft();
      renderServicesEditor();
    });
    document.getElementById('addAwardBtn').addEventListener('click', () => {
      draftData.awards.items.unshift({
        id: 'awd-' + Date.now(),
        year: '2026',
        issuer: 'Organization',
        title: 'New Award or Certification',
        desc: 'Why this achievement matters.',
        visible: true
      });
      saveDraft();
      renderAwardsEditor();
    });

    // GitHub config save & test
    const readGhInputs = () => ({
      owner: document.getElementById('ghOwner').value.trim(),
      repo: document.getElementById('ghRepo').value.trim(),
      branch: document.getElementById('ghBranch').value.trim() || 'website-edit',
      basePath: document.getElementById('ghBasePath').value.trim().replace(/^\/|\/$/g, ''),
      token: document.getElementById('ghToken').value.trim()
    });

    document.getElementById('saveGhBtn').addEventListener('click', () => {
      const cfg = readGhInputs();
      setGhConfig(cfg);
      document.getElementById('ghStatusMsg').textContent = 'Saved locally.';
      showToast('GitHub settings saved on this device.');
    });

    document.getElementById('testGhBtn').addEventListener('click', async () => {
      const cfg = readGhInputs();
      const statusEl = document.getElementById('ghStatusMsg');
      if (!cfg.owner || !cfg.repo || !cfg.token) {
        statusEl.textContent = 'Fill in Owner, Repo, and Token first.';
        return;
      }
      statusEl.textContent = 'Testing…';
      try {
        const prefix = cfg.basePath ? `${cfg.basePath}/` : '';
        const res = await ghRequest(cfg, `${prefix}data/site-data.json`, 'GET');
        if (res.ok) {
          setGhConfig(cfg);
          statusEl.textContent = 'Connected! Ready to publish.';
          showToast('GitHub connection verified!');
        } else {
          const err = await res.json().catch(() => ({}));
          statusEl.textContent = `Error ${res.status}: ${err.message || 'Check token/branch.'}`;
        }
      } catch (e) {
        statusEl.textContent = `Failed: ${e.message}`;
      }
    });

    // Change password
    document.getElementById('changePassBtn').addEventListener('click', async () => {
      const cur = document.getElementById('curPass').value;
      const next = document.getElementById('newPass').value;
      const conf = document.getElementById('confirmPass').value;
      if (!cur || !next) return showToast('Enter current and new password.', true);
      if (next.length < 6) return showToast('New password must be at least 6 characters.', true);
      if (next !== conf) return showToast('New passwords do not match.', true);

      if (mongoConnected) {
        const res = await fetch(`${getGateway()}/api/auth/change-password`, {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ currentPassword: cur, newPassword: next })
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) return showToast(result.error || 'Password update failed.', true);
        document.getElementById('curPass').value = '';
        document.getElementById('newPass').value = '';
        document.getElementById('confirmPass').value = '';
        showToast('Password updated securely in MongoDB via Gateway.');
        return;
      }

      const curHash = await sha256(cur);
      if (curHash !== draftData.admin.passwordHash) {
        return showToast('Current password is incorrect.', true);
      }
      draftData.admin.passwordHash = await sha256(next);
      draftData.admin.isDefaultPassword = false;
      saveDraft();
      document.getElementById('curPass').value = '';
      document.getElementById('newPass').value = '';
      document.getElementById('confirmPass').value = '';
      showToast('Password updated in Draft. Click Publish to GitHub to save it live.');
    });

    // Export / Import JSON
    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'site-data.json';
      a.click();
    });

    document.getElementById('importJsonInput').addEventListener('change', async (e) => {
      if (!e.target.files[0]) return;
      try {
        const text = await e.target.files[0].text();
        const parsed = JSON.parse(text);
        draftData = parsed;
        applyTheme(draftData.theme);
        saveDraft();
        renderAllEditors();
        showToast('Imported JSON into Draft.');
      } catch {
        showToast('Invalid JSON file.', true);
      }
    });

    // Publish Live (MongoDB Atlas primary, or GitHub fallback)
    document.getElementById('publishBtn').addEventListener('click', async () => {
      const btn = document.getElementById('publishBtn');

      if (mongoConnected) {
        btn.disabled = true;
        btn.textContent = 'Publishing…';
        try {
          clearTimeout(draftSyncTimer);
          const res = await fetch(`${getGateway()}/api/admin/publish`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ data: draftData })
          });
          const payload = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(payload.error || 'Publish failed');

          liveData = payload.live;
          draftData = payload.draft;
          apiSnapshots = payload.snapshots || [];
          localStorage.setItem(DRAFT_KEY, JSON.stringify(draftData));
          renderAllEditors();
          showToast('Published live via MongoDB Gateway! Changes are visible immediately.');
        } catch (err) {
          showToast(`Gateway publish failed: ${err.message}`, true);
        } finally {
          btn.disabled = false;
          updateMongoStatusUI();
        }
        return;
      }

      const cfg = getGhConfig();
      if (!cfg.owner || !cfg.repo || !cfg.token) {
        showToast('Connect MongoDB Atlas on Vercel OR configure GitHub Token in "Database & Security".', true);
        document.querySelector('[data-tab="setup"]').click();
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Publishing…';

      try {
        const prefix = cfg.basePath ? `${cfg.basePath}/` : '';
        const publishPayload = deepClone(draftData);

        const uploadDataUrlIfNeeded = async (dataUrl, filename) => {
          if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
          const base64 = dataUrl.split(',')[1];
          const relPath = `assets/images/${filename}.jpg`;
          await commitFileToGithub(cfg, `${prefix}${relPath}`, base64, `Upload ${relPath} via Admin Panel`);
          return relPath;
        };

        // Upload any newly added images to assets/images/
        if (publishPayload.home.hero.profileImage) {
          publishPayload.home.hero.profileImage = await uploadDataUrlIfNeeded(
            publishPayload.home.hero.profileImage,
            `profile-${Date.now()}`
          );
        }
        for (let i = 0; i < publishPayload.home.featuredWork.items.length; i++) {
          const item = publishPayload.home.featuredWork.items[i];
          if (item.image) {
            item.image = await uploadDataUrlIfNeeded(item.image, `featured-${i}-${Date.now()}`);
          }
        }
        for (let i = 0; i < publishPayload.portfolio.projects.length; i++) {
          const proj = publishPayload.portfolio.projects[i];
          if (proj.image) {
            proj.image = await uploadDataUrlIfNeeded(proj.image, `${proj.id || 'proj-' + i}-${Date.now()}`);
          }
        }

        // Commit site-data.json
        const jsonBase64 = utf8ToBase64(JSON.stringify(publishPayload, null, 2));
        await commitFileToGithub(cfg, `${prefix}data/site-data.json`, jsonBase64, 'Publish portfolio updates via Admin Panel');

        if (liveData) saveSnapshot(liveData);
        liveData = deepClone(publishPayload);
        draftData = deepClone(publishPayload);
        saveDraft();
        renderAllEditors();
        showToast('Published to GitHub! Vercel will deploy your live site shortly.');
      } catch (err) {
        console.error(err);
        showToast(`Publish failed: ${err.message}`, true);
      } finally {
        btn.disabled = false;
        updateMongoStatusUI();
      }
    });
  };

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    const isPanelPage = Boolean(document.getElementById('adminApp'));
    const ok = await loadInitialData(isPanelPage);
    if (!ok) return;

    if (isPanelPage) {
      if (!mongoConnected && sessionStorage.getItem(SESSION_KEY) !== '1') {
        window.location.replace('admin.html');
        return;
      }
      wireEvents();
      renderAllEditors();
    } else {
      initLogin();
    }
  });
})();
