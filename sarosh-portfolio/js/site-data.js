/* ============================================================
   SITE DATA LOADER & DYNAMIC RENDERER
   Loads data/site-data.json for live visitors, or localStorage
   draft when ?preview=draft (or active preview session) is set.
   ============================================================ */
(function () {
  const DRAFT_KEY = 'msf_draft_data';
  const PREVIEW_KEY = 'msf_preview_mode';

  const params = new URLSearchParams(window.location.search);
  if (params.get('preview') === 'draft') {
    sessionStorage.setItem(PREVIEW_KEY, '1');
  } else if (params.get('preview') === 'live') {
    sessionStorage.removeItem(PREVIEW_KEY);
  }

  const isPreviewMode = sessionStorage.getItem(PREVIEW_KEY) === '1';

  const escapeHtml = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const applyTheme = (theme) => {
    if (!theme || theme === 'charcoal-orange') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  };

  const showPreviewBanner = () => {
    if (document.getElementById('draftPreviewBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'draftPreviewBanner';
    banner.className = 'draft-preview-banner';
    banner.innerHTML = `
      <span class="draft-preview-banner__dot"></span>
      <span>Draft Preview (Not Live)</span>
      <a href="admin-panel.html">Back to Admin</a>
      <button type="button" id="exitPreviewBtn">Exit Preview</button>
    `;
    document.body.appendChild(banner);
    document.getElementById('exitPreviewBtn').addEventListener('click', () => {
      sessionStorage.removeItem(PREVIEW_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete('preview');
      window.location.href = url.toString();
    });
  };

  const renderSharedChrome = (data) => {
    const { brand, contact } = data;
    if (brand) {
      document.querySelectorAll('.nav__brand-mark').forEach((el) => {
        el.textContent = brand.mark || 'MSF';
      });
      document.querySelectorAll('.nav__brand-text').forEach((el) => {
        el.textContent = brand.name || 'Sarosh Faheem';
      });
      const footerTagline = document.querySelector('.footer__brand p');
      if (footerTagline && brand.tagline) footerTagline.textContent = brand.tagline;

      const footerBottomSpans = document.querySelectorAll('.footer__bottom span');
      if (footerBottomSpans.length >= 2 && brand.footerNote) {
        footerBottomSpans[footerBottomSpans.length - 1].textContent = brand.footerNote;
      }
    }

    if (contact) {
      const socials = contact.socials || {};
      document.querySelectorAll('.footer__socials a, .info-card__socials a').forEach((a) => {
        const label = (a.getAttribute('aria-label') || '').toLowerCase();
        if (label === 'email' && contact.email) {
          a.href = `mailto:${contact.email}`;
        } else if (socials[label]) {
          a.href = socials[label];
          if (socials[label] !== '#') {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
          }
        }
      });
    }
  };

  const renderHome = (data) => {
    const h = data.home;
    if (!h) return;

    // Hero
    if (h.hero) {
      const set = (sel, val) => { const el = document.querySelector(sel); if (el && val !== undefined) el.textContent = val; };
      set('.hero__content .eyebrow', h.hero.eyebrow);
      const nameEl = document.querySelector('.hero__name');
      if (nameEl) {
        nameEl.innerHTML = `${escapeHtml(h.hero.firstName)}<br><span class="text-accent-gradient">${escapeHtml(h.hero.lastName)}</span>`;
      }
      const titleEl = document.querySelector('.hero__title');
      if (titleEl) {
        titleEl.innerHTML = `${escapeHtml(h.hero.titleLine1)}<br class="hero__title-break">${escapeHtml(h.hero.titleLine2)}`;
      }
      set('.hero__tagline', h.hero.tagline);
      const badgeEl = document.querySelector('.photo-badge');
      if (badgeEl && h.hero.availabilityBadge) {
        badgeEl.innerHTML = `<span class="photo-badge__dot"></span>${escapeHtml(h.hero.availabilityBadge)}`;
      }
      const photoBox = document.querySelector('.photo-frame__image');
      if (photoBox) {
        if (h.hero.profileImage) {
          photoBox.innerHTML = `<img src="${escapeHtml(h.hero.profileImage)}" alt="${escapeHtml(h.hero.firstName + ' ' + h.hero.lastName)}">`;
        } else {
          const mark = (data.brand && data.brand.mark) || 'MSF';
          photoBox.innerHTML = `<span class="photo-frame__initials">${escapeHtml(mark)}</span>`;
        }
      }
    }

    // Stats
    const statsInner = document.querySelector('.stats__inner');
    if (statsInner && Array.isArray(h.stats)) {
      statsInner.innerHTML = h.stats.map((s) => `
        <div class="stat" data-reveal>
          <span class="stat__number" data-count-to="${escapeHtml(s.number)}" ${s.decimals ? `data-decimals="${escapeHtml(s.decimals)}"` : ''} data-suffix="${escapeHtml(s.suffix || '')}">0</span>
          <span class="stat__label">${escapeHtml(s.label)}</span>
        </div>
      `).join('');
    }

    // Services teaser
    const svcSection = document.getElementById('services');
    if (svcSection && h.servicesTeaser) {
      const eyebrow = svcSection.querySelector('.eyebrow');
      const title = svcSection.querySelector('.section-title');
      if (eyebrow) eyebrow.textContent = h.servicesTeaser.eyebrow;
      if (title) title.textContent = h.servicesTeaser.title;
      const grid = svcSection.querySelector('.services__grid');
      const icons = [
        '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><rect x="3" y="3" width="20" height="20" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M8 13H18M8 9H14M8 17H15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
        '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><circle cx="13" cy="13" r="3.2" stroke="currentColor" stroke-width="1.6"/><path d="M13 3V6.5M13 19.5V23M23 13H19.5M6.5 13H3M19.6 6.4L17.2 8.8M8.8 17.2L6.4 19.6M19.6 19.6L17.2 17.2M8.8 8.8L6.4 6.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
        '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><path d="M4 17V9L13 4L22 9V17L13 22L4 17Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 9L13 14L22 9M13 14V22" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
        '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><rect x="8" y="11" width="10" height="9" rx="1.6" stroke="currentColor" stroke-width="1.6"/><path d="M13 11V7M10.5 4.5H15.5M6 15H8M18 15H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="10.7" cy="15.3" r="0.9" fill="currentColor"/><circle cx="15.3" cy="15.3" r="0.9" fill="currentColor"/></svg>'
      ];
      if (grid && Array.isArray(h.servicesTeaser.items)) {
        grid.innerHTML = h.servicesTeaser.items.map((item, idx) => `
          <div class="service-card" data-reveal>
            <div class="service-card__icon service-card__icon--${item.iconColor === 'blue' ? 'blue' : 'orange'}">
              ${icons[idx % icons.length]}
            </div>
            <h3>${escapeHtml(item.title)}</h3>
            <p>${escapeHtml(item.desc)}</p>
          </div>
        `).join('');
      }
    }

    // Featured work
    const workSection = document.getElementById('work');
    if (workSection && h.featuredWork) {
      const eyebrow = workSection.querySelector('.eyebrow');
      const title = workSection.querySelector('.section-title');
      if (eyebrow) eyebrow.textContent = h.featuredWork.eyebrow;
      if (title) title.textContent = h.featuredWork.title;
      const grid = workSection.querySelector('.work__grid');
      if (grid && Array.isArray(h.featuredWork.items)) {
        grid.innerHTML = h.featuredWork.items.map((item) => `
          <a href="portfolio.html" class="work-card" data-reveal>
            <div class="work-card__thumb ${escapeHtml(item.thumbClass || 'work-card__thumb--a')}">
              ${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">` : ''}
              <span class="work-card__tag">${escapeHtml(item.tag)}</span>
            </div>
            <div class="work-card__meta">
              <h3>${escapeHtml(item.title)}</h3>
              <p>${escapeHtml(item.desc)}</p>
            </div>
          </a>
        `).join('');
      }
    }

    // Testimonials
    const testiSection = document.getElementById('testimonials');
    if (testiSection && h.testimonials) {
      const eyebrow = testiSection.querySelector('.eyebrow');
      const title = testiSection.querySelector('.section-title');
      if (eyebrow) eyebrow.textContent = h.testimonials.eyebrow;
      if (title) title.textContent = h.testimonials.title;
      const track = document.getElementById('testiTrack');
      const controls = testiSection.querySelector('.testi__controls');
      if (track && Array.isArray(h.testimonials.items)) {
        track.innerHTML = h.testimonials.items.map((t, i) => `
          <figure class="testi__card ${i === 0 ? 'is-active' : ''}">
            <p class="testi__quote">&ldquo;${escapeHtml(t.quote)}&rdquo;</p>
            <figcaption class="testi__author">
              <span class="testi__avatar">${escapeHtml(t.initials)}</span>
              <span>
                <strong>${escapeHtml(t.name)}</strong>
                <em>${escapeHtml(t.role)}</em>
              </span>
            </figcaption>
          </figure>
        `).join('');
        if (controls) {
          controls.innerHTML = h.testimonials.items.map((_, i) => `
            <button class="testi__dot ${i === 0 ? 'is-active' : ''}" data-testi-dot="${i}" aria-label="Testimonial ${i + 1}"></button>
          `).join('');
        }
      }
    }

    // Brands marquee
    const brandsSection = document.querySelector('.brands');
    if (brandsSection && h.brands) {
      const label = brandsSection.querySelector('.brands__label');
      if (label) label.textContent = h.brands.label;
      const track = brandsSection.querySelector('.marquee__track');
      if (track && Array.isArray(h.brands.items)) {
        const itemsHtml = h.brands.items.map((b) => `<span>${escapeHtml(b)}</span>`).join('');
        const dupHtml = h.brands.items.map((b) => `<span aria-hidden="true">${escapeHtml(b)}</span>`).join('');
        track.innerHTML = itemsHtml + dupHtml;
      }
    }

    // Closing CTA
    if (h.closingCta) renderClosingCta(h.closingCta);
  };

  const renderClosingCta = (cta) => {
    const el = document.querySelector('.closing-cta');
    if (!el || !cta) return;
    const eyebrow = el.querySelector('.eyebrow');
    const title = el.querySelector('.closing-cta__title');
    const sub = el.querySelector('.closing-cta__sub');
    if (eyebrow) eyebrow.textContent = cta.eyebrow;
    if (title) title.innerHTML = `${escapeHtml(cta.titleLine1)}<br><span class="text-accent-gradient">${escapeHtml(cta.titleLine2)}</span>`;
    if (sub) sub.textContent = cta.sub;
  };

  const renderPortfolio = (data) => {
    const p = data.portfolio;
    if (!p) return;
    if (p.hero) {
      const eyebrow = document.querySelector('.page-hero .eyebrow');
      const title = document.querySelector('.page-hero__title');
      const sub = document.querySelector('.page-hero__sub');
      if (eyebrow) eyebrow.textContent = p.hero.eyebrow;
      if (title) title.innerHTML = `${escapeHtml(p.hero.titlePrefix)}<span class="text-accent-gradient">${escapeHtml(p.hero.titleAccent)}</span>`;
      if (sub) sub.textContent = p.hero.sub;
    }
    const grid = document.getElementById('portfolioGrid');
    if (grid && Array.isArray(p.projects)) {
      const visibleProjects = p.projects.filter((item) => item.visible !== false);
      grid.innerHTML = visibleProjects.map((item) => `
        <button class="project-card" data-category="${escapeHtml(item.category)}"
          data-title="${escapeHtml(item.fullTitle || item.title)}"
          data-desc="${escapeHtml(item.desc)}"
          data-tag="${escapeHtml(item.tag)}"
          data-image="${escapeHtml(item.image || '')}">
          <span class="project-card__thumb ${escapeHtml(item.thumbClass || 'thumb--sap-1')}">
            ${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">` : ''}
            <span class="project-card__zoom-icon">＋</span>
          </span>
          <span class="project-card__body">
            <span class="project-card__tag">${escapeHtml(item.tag)}</span>
            <span class="project-card__title">${escapeHtml(item.title)}</span>
            <span class="project-card__line">${escapeHtml(item.line)}</span>
          </span>
        </button>
      `).join('');
    }
  };

  const renderAbout = (data) => {
    const a = data.about;
    if (!a) return;
    if (a.hero) {
      const eyebrow = document.querySelector('.page-hero .eyebrow');
      const title = document.querySelector('.page-hero__title');
      const sub = document.querySelector('.page-hero__sub');
      if (eyebrow) eyebrow.textContent = a.hero.eyebrow;
      if (title) title.innerHTML = `${escapeHtml(a.hero.titleLine1)}<br>to <span class="text-accent-gradient">${escapeHtml(a.hero.titleAccent)}</span>`;
      if (sub) sub.textContent = a.hero.sub;
    }
    const narGrid = document.querySelector('.narrative__grid');
    if (narGrid && a.narrative && Array.isArray(a.narrative.items)) {
      narGrid.innerHTML = a.narrative.items.map((n) => `
        <div class="narrative__col" data-reveal>
          <span class="narrative__mark">${escapeHtml(n.mark)}</span>
          <h2>${escapeHtml(n.title)}</h2>
          <p>${escapeHtml(n.p1)}</p>
          <p>${escapeHtml(n.p2)}</p>
        </div>
      `).join('');
    }
    const quoteEl = document.querySelector('.narrative__quote');
    if (quoteEl && a.narrative) {
      quoteEl.innerHTML = `<p>${escapeHtml(a.narrative.quote)}</p><cite>${escapeHtml(a.narrative.quoteCite)}</cite>`;
    }
    const tlSection = document.getElementById('timeline');
    if (tlSection && a.timeline) {
      const eyebrow = tlSection.querySelector('.eyebrow');
      const title = tlSection.querySelector('.section-title');
      if (eyebrow) eyebrow.textContent = a.timeline.eyebrow;
      if (title) title.textContent = a.timeline.title;
      const tlWrap = tlSection.querySelector('.timeline');
      if (tlWrap && Array.isArray(a.timeline.items)) {
        tlWrap.innerHTML = `<div class="timeline__line" aria-hidden="true"></div>` + a.timeline.items.map((m) => `
          <div class="timeline__item" data-reveal>
            <div class="timeline__dot"></div>
            <div class="timeline__card">
              <span class="timeline__label">${escapeHtml(m.label)}</span>
              <h3>${escapeHtml(m.title)}</h3>
              <p>${escapeHtml(m.desc)}</p>
            </div>
          </div>
        `).join('');
      }
    }
    const skSection = document.getElementById('skills');
    if (skSection && a.skills) {
      const eyebrow = skSection.querySelector('.eyebrow');
      const title = skSection.querySelector('.section-title');
      if (eyebrow) eyebrow.textContent = a.skills.eyebrow;
      if (title) title.textContent = a.skills.title;
      const grid = skSection.querySelector('.skills-grid');
      if (grid && Array.isArray(a.skills.items)) {
        grid.innerHTML = a.skills.items.map((s) => `
          <div class="skill" data-reveal>
            <div class="skill__head"><span>${escapeHtml(s.name)}</span><span class="skill__pct" data-fill-to="${escapeHtml(s.pct)}">0%</span></div>
            <div class="skill__track"><div class="skill__fill" data-fill-bar="${escapeHtml(s.pct)}"></div></div>
          </div>
        `).join('');
      }
    }
    if (a.closingCta) renderClosingCta(a.closingCta);
  };

  const renderServices = (data) => {
    const s = data.services;
    if (!s) return;
    if (s.hero) {
      const eyebrow = document.querySelector('.page-hero .eyebrow');
      const title = document.querySelector('.page-hero__title');
      const sub = document.querySelector('.page-hero__sub');
      if (eyebrow) eyebrow.textContent = s.hero.eyebrow;
      if (title) title.innerHTML = `${escapeHtml(s.hero.titlePrefix)}<span class="text-accent-gradient">${escapeHtml(s.hero.titleAccent)}</span>`;
      if (sub) sub.textContent = s.hero.sub;
    }
    const grid = document.querySelector('.services-page__grid');
    const icons = [
      '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><rect x="4" y="4" width="18" height="18" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M8 9.5H18M8 13H15M8 16.5H12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
      '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><circle cx="13" cy="9" r="3.4" stroke="currentColor" stroke-width="1.6"/><path d="M6 21C6 16.8 9.13 14 13 14C16.87 14 20 16.8 20 21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
      '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><circle cx="11.5" cy="11.5" r="7" stroke="currentColor" stroke-width="1.6"/><path d="M16.6 16.6L21.5 21.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
      '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><rect x="3.5" y="5.5" width="19" height="14" rx="2.4" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 9.5H22.5" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="7.5" r="0.9" fill="currentColor"/></svg>'
    ];
    if (grid && Array.isArray(s.items)) {
      const visible = s.items.filter((item) => item.visible !== false);
      grid.innerHTML = visible.map((item, idx) => `
        <article class="pricing-card ${item.featured ? 'pricing-card--featured' : ''}" data-reveal>
          ${item.featured && item.badge ? `<span class="pricing-card__badge">${escapeHtml(item.badge)}</span>` : ''}
          <div class="pricing-card__icon pricing-card__icon--${item.iconColor === 'blue' ? 'blue' : 'orange'}">
            ${icons[idx % icons.length]}
          </div>
          <h2>${escapeHtml(item.title)}</h2>
          <p class="pricing-card__desc">${escapeHtml(item.desc)}</p>
          ${Array.isArray(item.tags) && item.tags.length ? `<ul class="pricing-card__tags">${item.tags.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : ''}
          <div class="pricing-card__price">
            <span class="pricing-card__amount">${escapeHtml(item.amount)}</span>
            <span class="pricing-card__unit">${escapeHtml(item.unit)}</span>
          </div>
          <a href="contact.html" class="btn ${item.featured ? 'btn--primary' : 'btn--ghost'} btn--small pricing-card__cta">Get Started
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none"><path d="M4 9H14M14 9L9.5 4.5M14 9L9.5 13.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
        </article>
      `).join('');
    }
    if (s.closingCta) renderClosingCta(s.closingCta);
  };

  const renderAwards = (data) => {
    const a = data.awards;
    if (!a) return;
    if (a.hero) {
      const eyebrow = document.querySelector('.page-hero .eyebrow');
      const title = document.querySelector('.page-hero__title');
      const sub = document.querySelector('.page-hero__sub');
      if (eyebrow) eyebrow.textContent = a.hero.eyebrow;
      if (title) title.innerHTML = `${escapeHtml(a.hero.titleLine1)}<br><span class="text-accent-gradient">${escapeHtml(a.hero.titleAccent)}</span>`;
      if (sub) sub.textContent = a.hero.sub;
    }
    const timeline = document.querySelector('.awards-timeline');
    const starIcon = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none"><path d="M11 2L13.35 7.9L19.5 8.4L14.8 12.5L16.3 18.5L11 15.1L5.7 18.5L7.2 12.5L2.5 8.4L8.65 7.9L11 2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    if (timeline && Array.isArray(a.items)) {
      const visible = a.items.filter((item) => item.visible !== false);
      timeline.innerHTML = `<div class="awards-timeline__line" aria-hidden="true"></div>` + visible.map((item) => `
        <article class="award" data-reveal>
          <div class="award__marker">
            <div class="award__icon">${starIcon}</div>
          </div>
          <div class="award__card">
            <div class="award__meta">
              <span class="award__year">${escapeHtml(item.year)}</span>
              <span class="award__issuer">${escapeHtml(item.issuer)}</span>
            </div>
            <h3 class="award__title">${escapeHtml(item.title)}</h3>
            <p class="award__desc">${escapeHtml(item.desc)}</p>
          </div>
        </article>
      `).join('');
    }
    if (a.closingCta) renderClosingCta(a.closingCta);
  };

  const renderContact = (data) => {
    const c = data.contact;
    if (!c) return;
    if (c.hero) {
      const eyebrow = document.querySelector('.page-hero .eyebrow');
      const title = document.querySelector('.page-hero__title');
      const sub = document.querySelector('.page-hero__sub');
      if (eyebrow) eyebrow.textContent = c.hero.eyebrow;
      if (title) title.innerHTML = `${escapeHtml(c.hero.titlePrefix)}<span class="text-accent-gradient">${escapeHtml(c.hero.titleAccent)}</span>`;
      if (sub) sub.textContent = c.hero.sub;
    }
    const infoCards = document.querySelectorAll('.contact-info .info-card');
    if (infoCards.length >= 4) {
      const emailLink = infoCards[0].querySelector('.info-card__value');
      if (emailLink && c.email) {
        emailLink.textContent = c.email;
        emailLink.href = `mailto:${c.email}`;
      }
      const waVal = infoCards[1].querySelector('.info-card__value');
      const waLink = infoCards[1].querySelector('.info-card__link');
      if (waVal) waVal.textContent = c.whatsapp || 'Available on request';
      if (waLink) {
        if (c.whatsappNumber) {
          const digits = c.whatsappNumber.replace(/[^0-9]/g, '');
          waLink.href = `https://wa.me/${digits}`;
          waLink.target = '_blank';
          waLink.rel = 'noopener noreferrer';
          waLink.textContent = 'Chat on WhatsApp →';
        } else if (c.email) {
          waLink.href = `mailto:${c.email}?subject=WhatsApp%20Number%20Request`;
          waLink.textContent = 'Request the number →';
        }
      }
      const respP = infoCards[3].querySelector('p');
      if (respP && c.responseTime) respP.textContent = c.responseTime;
    }
  };

  const loadSiteData = async () => {
    let data = null;
    const gatewayUrl = typeof window.getGatewayUrl === 'function' ? window.getGatewayUrl() : '';
    const jwt = sessionStorage.getItem('msf_jwt_token') || '';

    if (isPreviewMode) {
      if (gatewayUrl && jwt) {
        try {
          const res = await fetch(`${gatewayUrl}/api/admin/site-data`, {
            cache: 'no-store',
            headers: { 'Authorization': `Bearer ${jwt}` }
          });
          if (res.ok) {
            const payload = await res.json();
            if (payload && payload.draft) data = payload.draft;
          }
        } catch (e) {}
      }

      if (!data) {
        try {
          const rawDraft = localStorage.getItem(DRAFT_KEY);
          if (rawDraft) data = JSON.parse(rawDraft);
        } catch (e) {
          console.warn('Invalid draft data in localStorage, falling back to live JSON.', e);
        }
      }
    }

    if (!data && gatewayUrl) {
      try {
        const apiRes = await fetch(`${gatewayUrl}/api/public/site-data`, { cache: 'no-store' });
        if (apiRes.ok) data = await apiRes.json();
      } catch (e) {}
    }

    if (!data) {
      try {
        const res = await fetch('data/site-data.json', { cache: 'no-store' });
        if (res.ok) data = await res.json();
      } catch (e) {
        // Fallback to static HTML when opened via file:// without a server
        return null;
      }
    }

    if (!data) return null;

    applyTheme(data.theme);
    renderSharedChrome(data);

    const path = window.location.pathname.toLowerCase();
    if (path.endsWith('portfolio.html')) renderPortfolio(data);
    else if (path.endsWith('about.html')) renderAbout(data);
    else if (path.endsWith('services.html')) renderServices(data);
    else if (path.endsWith('awards.html')) renderAwards(data);
    else if (path.endsWith('contact.html')) renderContact(data);
    else renderHome(data);

    if (isPreviewMode) {
      showPreviewBanner();
    }

    return { data, isPreview: isPreviewMode };
  };

  window.SiteDataReady = new Promise((resolve) => {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => loadSiteData().then(resolve));
    } else {
      loadSiteData().then(resolve);
    }
  });
})();
