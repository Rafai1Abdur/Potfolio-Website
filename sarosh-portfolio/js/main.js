/* ============================================================
   SAROSH FAHEEM — PORTFOLIO SITE JS
   Vanilla JS only. No external libraries.
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  if (window.SiteDataReady) {
    try { await window.SiteDataReady; } catch (e) {}
  }

  /* ---------- Footer year ---------- */
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Mobile nav toggle ---------- */
  const navToggle = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---------- Scroll reveal ---------- */
  const revealEls = document.querySelectorAll('[data-reveal], [data-reveal-photo]');
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });
  revealEls.forEach(el => revealObserver.observe(el));

  /* Photo wipe reveal shares the same trigger as the hero photo block */
  const photoWipe = document.querySelector('.photo-frame__wipe');
  const photoBlock = document.querySelector('[data-reveal-photo]');
  if (photoWipe && photoBlock) {
    const wipeObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          photoWipe.classList.add('in-view');
          wipeObserver.disconnect();
        }
      });
    }, { threshold: 0.2 });
    wipeObserver.observe(photoBlock);
  }

  /* ---------- Animated stat counters ---------- */
  const counters = document.querySelectorAll('[data-count-to]');
  const animateCounter = (el) => {
    const target = parseFloat(el.getAttribute('data-count-to'));
    const decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    const suffix = el.getAttribute('data-suffix') || '';
    const duration = 1800;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out-quart
      const eased = 1 - Math.pow(1 - progress, 4);
      const value = target * eased;
      el.textContent = value.toFixed(decimals) + suffix;
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = target.toFixed(decimals) + suffix;
      }
    };
    requestAnimationFrame(tick);
  };

  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        counterObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.6 });
  counters.forEach(el => counterObserver.observe(el));

  /* ---------- Testimonial slider ---------- */
  const testiCards = document.querySelectorAll('.testi__card');
  const testiDots = document.querySelectorAll('[data-testi-dot]');
  let testiIndex = 0;
  let testiTimer;

  const showTesti = (index) => {
    testiCards.forEach((card, i) => card.classList.toggle('is-active', i === index));
    testiDots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
    testiIndex = index;
  };

  const nextTesti = () => showTesti((testiIndex + 1) % testiCards.length);

  const startTestiAuto = () => {
    stopTestiAuto();
    testiTimer = setInterval(nextTesti, 5500);
  };
  const stopTestiAuto = () => { if (testiTimer) clearInterval(testiTimer); };

  if (testiCards.length) {
    testiDots.forEach((dot, i) => {
      dot.addEventListener('click', () => {
        showTesti(i);
        startTestiAuto();
      });
    });
    const testiWrap = document.querySelector('.testi');
    if (testiWrap) {
      testiWrap.addEventListener('mouseenter', stopTestiAuto);
      testiWrap.addEventListener('mouseleave', startTestiAuto);
    }
    startTestiAuto();
  }

  /* ---------- Nav shadow / density on scroll ---------- */
  const nav = document.querySelector('.nav');
  if (nav) {
    window.addEventListener('scroll', () => {
      nav.style.boxShadow = window.scrollY > 12
        ? '0 10px 30px -20px rgba(0,0,0,0.6)'
        : 'none';
    }, { passive: true });
  }

});
