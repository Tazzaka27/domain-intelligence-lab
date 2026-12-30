// Privacy-conscious GA4 page measurement for DomainScope.
// The shared flag prevents duplicate initialization if another page script also loads GA4.
if (location.hostname === 'www.domainscopelab.xyz' && !window.__domainscopeGa4Initialized) {
  window.__domainscopeGa4Initialized = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function(){ window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  const safePageLocation = new URL(window.location.href);
  safePageLocation.search = '';
  safePageLocation.hash = '';
  let safePageReferrer = '';
  try {
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      referrer.search = '';
      referrer.hash = '';
      safePageReferrer = referrer.toString();
    }
  } catch (_) {}
  window.gtag('config', 'G-VR7TWXEDL4', {
    page_location: safePageLocation.toString(),
    page_referrer: safePageReferrer
  });
  const gaScript = document.createElement('script');
  gaScript.async = true;
  gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-VR7TWXEDL4';
  document.head.appendChild(gaScript);
}
