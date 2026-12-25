import dns from 'node:dns';
import https from 'node:https';

// Retry name resolution only. Never replay a payment, review, or login HTTP request.
export function createLookup(lookup = dns.lookup, delay = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  return function boundedLookup(hostname, options, callback) {
    let retries = 0;
    const attempt = () => lookup(hostname, options, (error, ...addresses) => {
      if (error && ['ENOTFOUND', 'EAI_AGAIN'].includes(error.code) && retries < 2) {
        const pause = [250, 750][retries++];
        void delay(pause).then(attempt);
      } else callback(error, ...addresses);
    });
    attempt();
  };
}

export function sendProxyError(error, _request, response) {
  if (!response || response.headersSent || typeof response.writeHead !== 'function') return;
  const dnsFailure = ['ENOTFOUND', 'EAI_AGAIN'].includes(error?.code);
  const timedOut = ['ETIMEDOUT', 'ESOCKETTIMEDOUT'].includes(error?.code);
  response.writeHead(timedOut ? 504 : 502, {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify({
    code: dnsFailure ? 'BACKEND_DNS_LOOKUP_FAILED' : timedOut ? 'BACKEND_TIMEOUT' : 'BACKEND_CONNECTION_FAILED',
  }));
}

export function createBackendProxy(target) {
  const url = new URL(target);
  return {
    target,
    changeOrigin: true,
    // Keep certificate checks and the browser's real Origin; the backend owns access policy.
    secure: true,
    ...(url.protocol === 'https:' ? { agent: new https.Agent({ lookup: createLookup() }) } : {}),
    proxyTimeout: 65000,
    timeout: 70000,
    configure(proxy) { proxy.on('error', sendProxyError); },
  };
}
