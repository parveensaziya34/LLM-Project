export function buildEmbedScript(origin: string): string {
  const safeOrigin = JSON.stringify(origin.replace(/\/$/, ''));
  return `(function () {
  var ORIGIN = ${safeOrigin};
  var CONTAINER_ID = 'tokenaudit-widget';
  var target = document.getElementById(CONTAINER_ID);
  if (!target && document.currentScript && document.currentScript.parentNode) {
    target = document.createElement('div');
    target.id = CONTAINER_ID;
    document.currentScript.parentNode.insertBefore(target, document.currentScript.nextSibling);
  }
  if (!target) return;

  var iframe = document.createElement('iframe');
  var theme = target.getAttribute('data-theme') || 'light';
  iframe.src = ORIGIN + '/?embed=1&theme=' + encodeURIComponent(theme);
  iframe.title = 'TokenAudit LLM Cost Calculator by Meterline';
  iframe.loading = 'lazy';
  iframe.style.width = '100%';
  iframe.style.minHeight = '420px';
  iframe.style.border = '1px solid #e2e8f0';
  iframe.style.borderRadius = '16px';
  iframe.style.display = 'block';
  iframe.style.background = theme === 'dark' ? '#020617' : '#ffffff';

  window.addEventListener('message', function (event) {
    if (event.origin !== ORIGIN) return;
    if (event.data && event.data.type === 'tokenaudit:resize' && typeof event.data.height === 'number') {
      iframe.style.height = Math.max(360, Math.min(900, Math.round(event.data.height))) + 'px';
    }
  });

  target.innerHTML = '';
  target.appendChild(iframe);
})();
`;
}
