/* ============================================================
   CONTACT PAGE JS — Wired to MongoDB API Gateway
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {

  const form = document.getElementById('contactForm');
  const submitBtn = document.getElementById('submitBtn');
  const submitText = submitBtn ? submitBtn.querySelector('.contact-form__submit-text') : null;
  const status = document.getElementById('formStatus');

  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      status.textContent = 'Please fill in all required fields.';
      status.className = 'contact-form__status is-error';
      return;
    }

    const gatewayUrl = typeof window.getGatewayUrl === 'function' ? window.getGatewayUrl() : '';
    if (!gatewayUrl) {
      status.textContent = 'Gateway URL is not configured yet. Please email saroshfaheem.sf@gmail.com directly.';
      status.className = 'contact-form__status is-error';
      return;
    }

    submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sending…';
    status.textContent = '';
    status.className = 'contact-form__status';

    const payload = {
      name: form.name.value.trim(),
      email: form.email.value.trim(),
      projectType: form.projectType.value,
      budget: form.budget.value,
      message: form.message.value.trim()
    };

    try {
      const res = await fetch(`${gatewayUrl}/api/public/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        status.textContent = data.message || "Message received! Thank you for reaching out — I'll follow up personally.";
        status.className = 'contact-form__status is-success';
        form.reset();
      } else {
        status.textContent = data.error || 'Could not send right now. Please email saroshfaheem.sf@gmail.com directly.';
        status.className = 'contact-form__status is-error';
      }
    } catch (err) {
      status.textContent = 'Could not reach the API Gateway. Please email saroshfaheem.sf@gmail.com directly.';
      status.className = 'contact-form__status is-error';
    } finally {
      submitBtn.disabled = false;
      if (submitText) submitText.textContent = 'Send Message';
    }
  });

});
