/* ============================================================
   ABOUT PAGE JS — animated skill meters on scroll
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  if (window.SiteDataReady) {
    try { await window.SiteDataReady; } catch (e) {}
  }

  const skillBars = document.querySelectorAll('[data-fill-bar]');
  const skillPcts = document.querySelectorAll('[data-fill-to]');

  const animatePct = (el) => {
    const target = parseInt(el.getAttribute('data-fill-to'), 10);
    const duration = 1400;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const value = Math.round(target * eased);
      el.textContent = `${value}%`;
      if (progress < 1) requestAnimationFrame(tick);
      else el.textContent = `${target}%`;
    };
    requestAnimationFrame(tick);
  };

  const skillObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const skill = entry.target;
        const bar = skill.querySelector('[data-fill-bar]');
        const pct = skill.querySelector('[data-fill-to]');
        if (bar) {
          const target = bar.getAttribute('data-fill-bar');
          // slight delay so the reveal fade finishes first, then the bar fills
          setTimeout(() => { bar.style.width = `${target}%`; }, 150);
        }
        if (pct) animatePct(pct);
        skillObserver.unobserve(skill);
      }
    });
  }, { threshold: 0.4 });

  document.querySelectorAll('.skill').forEach(skill => skillObserver.observe(skill));

});
