/* ============================================================
   API GATEWAY CONFIGURATION
   Set DEFAULT_GATEWAY_URL to your deployed mongodb-gateway URL
   (e.g., 'https://sarosh-mongo-gateway.onrender.com') so all
   live visitors load content and submit messages through it.
   Leave empty to use static data/site-data.json unless overridden
   in the Admin Panel (saved locally in msf_gateway_url).
   ============================================================ */
(function () {
  window.DEFAULT_GATEWAY_URL = '';

  window.getGatewayUrl = function () {
    var saved = '';
    try {
      saved = localStorage.getItem('msf_gateway_url') || '';
    } catch (e) {}
    var url = (saved || window.DEFAULT_GATEWAY_URL || '').trim();
    return url.replace(/\/+$/, '');
  };
})();
