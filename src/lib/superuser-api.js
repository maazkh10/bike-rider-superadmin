// Same-origin requests are required for the secure cookie session.
// The dev/production proxy owns the upstream URL.
const BASE = '/api/superuser';

function connectionError(error) {
  const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
  const failure = new Error(timedOut
    ? 'The backend did not respond within 60 seconds. It may be starting up. Please wait a moment and retry.'
    : 'Cannot reach the backend. Check your internet connection and that the local server is still running, then retry.');
  failure.code = timedOut ? 'BACKEND_TIMEOUT' : 'NETWORK_ERROR';
  return failure;
}

export async function requestSuperuser(path, options = {}, {
  csrfToken, onUnauthorized = () => {}, fetchImpl = fetch,
  timeoutMs = 60000, origin = typeof window === 'undefined' ? '' : window.location.origin,
} = {}) {
  let response, text;
  try {
    response = await fetchImpl(BASE + path, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: 'application/json',
        ...(options.method ? { 'Content-Type': 'application/json' } : {}),
        ...(options.method && csrfToken ? { 'X-Superuser-CSRF': csrfToken } : {}),
        ...options.headers,
      },
    });
    text = await response.text();
  } catch (error) {
    throw connectionError(error);
  }
  let body = null;
  try { body = JSON.parse(text); } catch { /* Filter/proxy errors can be plain text. */ }
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') onUnauthorized();
    const messages = {
      400: 'The server could not accept these details. Check the fields and retry.',
      401: path === '/auth/login'
        ? 'The operator username or password is incorrect.'
        : 'Your session has expired. Please sign in again.',
      403: /cors|origin/i.test(text)
        ? `The backend rejected this dashboard address${origin ? ` (${origin})` : ''}. The backend administrator needs to allow this exact address before login can work.`
        : 'Access was denied. Your session may have expired; sign in again. If it continues, ask the backend administrator to check CSRF configuration.',
      404: 'This rider or verification submission could not be found.',
      409: 'This review has changed, or the account is disabled/incomplete. Reload and review the latest details.',
      429: 'Too many login attempts. Please wait before trying again.',
      502: body?.code === 'BACKEND_DNS_LOOKUP_FAILED'
        ? 'The local server could not find the backend address. Check your internet connection and the backend URL, then retry.'
        : 'The local server could not connect to the backend. Please retry in a moment.',
      503: 'Super Admin is not enabled or session storage is unavailable on the backend.',
      504: 'The backend took too long to respond. It may be starting up. Please retry in a moment.',
    };
    const error = new Error(messages[response.status] || 'The request could not be completed. Please try again.');
    error.status = response.status;
    error.code = body?.code;
    throw error;
  }
  if (body === null) throw new Error('The backend returned an unexpected response. Please retry or ask support to check the API URL.');
  return body;
}


export function validateSuperuserSession(value) {
  if (!value || value.role !== 'SUPERUSER' || typeof value.username !== 'string' ||
      !value.username.trim() || typeof value.csrfToken !== 'string' || !value.csrfToken.trim()) {
    const error = new Error('The backend did not return a valid Super Admin session. Ask the backend administrator to check the login API.');
    error.code = 'INVALID_SESSION_RESPONSE';
    throw error;
  }
  return value;
}

export async function signInSuperuser(credentials, options = {}) {
  const username = String(credentials.username || '').trim();
  const password = String(credentials.password || '');
  if (!username || !password) throw new Error('Enter your operator username and password. Usernames are case-sensitive.');
  const loggedIn = validateSuperuserSession(await requestSuperuser('/auth/login', {
    method: 'POST', body: JSON.stringify({ username, password }),
  }, options));
  let restored;
  try {
    // A successful login JSON response alone does not prove the browser accepted its cookie.
    restored = await requestSuperuser('/auth/session', {}, { ...options, onUnauthorized: () => {} });
  } catch (error) {
    if (error.status === 401) {
      const missingCookie = new Error('Login was accepted, but the browser could not restore the session. Use this dashboard over HTTPS through its same-origin API proxy, then try again.');
      missingCookie.code = 'SESSION_COOKIE_UNAVAILABLE';
      throw missingCookie;
    }
    throw error;
  }
  const session = validateSuperuserSession(restored);
  if (session.username !== loggedIn.username) throw new Error('The signed-in account changed during login. Please sign in again.');
  return session;
}
