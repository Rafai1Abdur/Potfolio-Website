/* ============================================================
   PORTFOLIO PAGE JS — filters, staggered reveal, lightbox
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  if (window.SiteDataReady) {
    try { await window.SiteDataReady; } catch (e) {}
  }

  const grid = document.getElementById('portfolioGrid');
  const cards = Array.from(document.querySelectorAll('.project-card'));
  const tabs = Array.from(document.querySelectorAll('.filter-tab'));
  const indicator = document.getElementById('filterIndicator');
  const emptyMsg = document.getElementById('portfolioEmpty');
  let activeFilter = 'all';

  /* ---------- Staggered reveal on scroll (independent of main.js) ---------- */
  const cardObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        const card = entry.target;
        const delay = (Array.from(grid.children).indexOf(card) % 6) * 70;
        card.style.animationDelay = `${delay}ms`;
        card.classList.add('is-visible');
        cardObserver.unobserve(card);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  cards.forEach(card => cardObserver.observe(card));

  /* ---------- Filter tab indicator position ---------- */
  const moveIndicator = (tab) => {
    if (!tab || !indicator) return;
    const trackRect = tab.parentElement.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    indicator.style.width = `${tabRect.width}px`;
    indicator.style.transform = `translateX(${tabRect.left - trackRect.left - 6}px)`;
  };

  /* ---------- Filtering logic ---------- */
  const applyFilter = (filter) => {
    activeFilter = filter;
    let visibleCount = 0;

    cards.forEach(card => {
      const matches = filter === 'all' || card.getAttribute('data-category') === filter;
      if (matches) {
        visibleCount++;
        card.classList.remove('is-hidden');
        // re-trigger a soft entrance if it was already revealed
        card.classList.remove('is-visible');
        void card.offsetWidth; // reflow to restart animation
        const delay = (visibleCount - 1) % 6 * 60;
        card.style.animationDelay = `${delay}ms`;
        card.classList.add('is-visible');
      } else {
        card.classList.add('is-hidden');
        card.classList.remove('is-visible');
      }
    });

    emptyMsg.hidden = visibleCount !== 0;
  };

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => {
        t.classList.remove('is-active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('is-active');
      tab.setAttribute('aria-selected', 'true');
      moveIndicator(tab);
      applyFilter(tab.getAttribute('data-filter'));
    });
  });

  // initial indicator position (after fonts/layout settle)
  window.requestAnimationFrame(() => {
    const activeTab = document.querySelector('.filter-tab.is-active');
    moveIndicator(activeTab);
  });
  window.addEventListener('resize', () => {
    const activeTab = document.querySelector('.filter-tab.is-active');
    moveIndicator(activeTab);
  });

  /* ---------- Lightbox ---------- */
  const lightbox = document.getElementById('lightbox');
  const lightboxImage = document.getElementById('lightboxImage');
  const lightboxTag = document.getElementById('lightboxTag');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxDesc = document.getElementById('lightboxDesc');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxBackdrop = document.getElementById('lightboxBackdrop');
  let lastFocusedCard = null;

  const openLightbox = (card) => {
    lastFocusedCard = card;
    const thumb = card.querySelector('.project-card__thumb');
    const imgSrc = card.getAttribute('data-image');
    lightboxImage.className = 'lightbox__image';
    lightboxImage.innerHTML = '';
    if (imgSrc) {
      const img = document.createElement('img');
      img.src = imgSrc;
      img.alt = card.getAttribute('data-title') || 'Project image';
      lightboxImage.appendChild(img);
    } else if (thumb) {
      // copy the thumbnail's gradient class so the lightbox image matches
      thumb.classList.forEach(cls => {
        if (cls.startsWith('thumb--')) lightboxImage.classList.add(cls);
      });
    }
    lightboxTag.textContent = card.getAttribute('data-tag') || '';
    lightboxTitle.textContent = card.getAttribute('data-title') || '';
    lightboxDesc.textContent = card.getAttribute('data-desc') || '';

    lightbox.hidden = false;
    document.body.classList.add('lightbox-locked');
    requestAnimationFrame(() => lightbox.classList.add('is-open'));
    lightboxClose.focus();
  };

  const closeLightbox = () => {
    lightbox.classList.remove('is-open');
    document.body.classList.remove('lightbox-locked');
    setTimeout(() => { lightbox.hidden = true; }, 350);
    if (lastFocusedCard) lastFocusedCard.focus();
  };

  cards.forEach(card => {
    card.addEventListener('click', () => openLightbox(card));
  });

  lightboxClose.addEventListener('click', closeLightbox);
  lightboxBackdrop.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !lightbox.hidden) closeLightbox();
  });

});
