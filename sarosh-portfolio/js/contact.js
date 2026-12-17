/* ============================================================
   CONTACT PAGE JS
   NOTE: This is a static front-end form. There is no backend yet,
   so submissions are not actually sent or stored anywhere. This
   simulates a submit flow for now; real delivery (email/database)
   should be wired up once the Admin Panel backend exists.
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {

  const form = document.getElementById('contactForm');
  const submitBtn = document.getElementById('submitBtn');
  const submitText = submitBtn ? submitBtn.querySelector('.contact-form__submit-text') : null;
  const status = document.getElementById('formStatus');

  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    // Basic native validation check
    if (!form.checkValidity()) {
      form.reportValidity();
      status.textContent = 'Please fill in all required fields.';
      status.className = 'contact-form__status is-error';
      return;
    }

    submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sending…';
    status.textContent = '';
    status.className = 'contact-form__status';

    // Simulated submit — no backend connected yet.
    setTimeout(() => {
      submitBtn.disabled = false;
      if (submitText) submitText.textContent = 'Send Message';
      status.textContent = "Thanks — this form isn't wired to a backend yet, so nothing was actually sent. Please email directly for now.";
      status.className = 'contact-form__status is-success';
      form.reset();
    }, 900);
  });

});
