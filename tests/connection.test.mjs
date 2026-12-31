import test from 'node:test';
import assert from 'node:assert/strict';
import { requestSuperuser } from '../src/lib/superuser-api.js';
import { createLookup, sendProxyError, createBackendProxy } from '../server/proxy.mjs';
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => typeof body === 'string' ? body : JSON.stringify(body) });

test('login carries cookies and CSRF remains mandatory for authenticated changes', async () => {
  let sent;
  const result = await requestSuperuser('/riders/11/verification', { method: 'PATCH', body: '{}' }, {
    csrfToken: 'test-only-token', fetchImpl: async (url, options) => { sent = { url, options }; return response(200, { verified: false }); },
  });
  assert.equal(result.verified, false);
  assert.equal(sent.options.credentials, 'include');
  assert.equal(sent.options.cache, 'no-store');
  assert.equal(sent.options.headers['X-Superuser-CSRF'], 'test-only-token');
  assert.equal(sent.url, '/api/superuser/riders/11/verification');
});

test('normal signed-out session clears identity; failed login does not claim session expiry', async () => {
  let cleared = 0;
  const options = { onUnauthorized: () => cleared++, fetchImpl: async () => response(401, {}) };
  await assert.rejects(requestSuperuser('/auth/session', {}, options), /session has expired/);
  assert.equal(cleared, 1);
  await assert.rejects(requestSuperuser('/auth/login', { method: 'POST' }, options), /username or password/);
  assert.equal(cleared, 1);
});

test('plain-text CORS response identifies the exact real frontend origin', async () => {
  await assert.rejects(requestSuperuser('/auth/login', { method: 'POST' }, {
    origin: 'https://localhost:5173', fetchImpl: async () => response(403, 'Invalid CORS request'),
  }), /rejected this dashboard address \(https:\/\/localhost:5173\)/);
});

test('network, timeout and DNS errors stay actionable without raw server details', async () => {
  await assert.rejects(requestSuperuser('/auth/session', {}, { fetchImpl: async () => { throw new DOMException('signal timed out', 'TimeoutError'); } }), /backend did not respond/);
  await assert.rejects(requestSuperuser('/auth/session', {}, { fetchImpl: async () => { throw TypeError('Failed to fetch'); } }), /Cannot reach the backend/);
  await assert.rejects(requestSuperuser('/auth/session', {}, { fetchImpl: async () => response(502, { code: 'BACKEND_DNS_LOOKUP_FAILED' }) }), /could not find the backend address/);
});

test('only temporary DNS failures are retried, with a strict limit', async () => {
  let calls = 0;
  const lookup = createLookup((_host, _opts, cb) => {
    calls++;
    if (calls < 3) cb(Object.assign(Error('DNS'), { code: 'EAI_AGAIN' }));
    else cb(null, [{ address: '127.0.0.1', family: 4 }]);
  }, async () => {});
  const values = await new Promise((resolve, reject) => lookup('example.test', { all: true }, (e, result) => e ? reject(e) : resolve(result)));
  assert.equal(calls, 3); assert.equal(values[0].address, '127.0.0.1');
  calls = 0;
  const missing = createLookup((_h, _o, cb) => { calls++; cb(Object.assign(Error('DNS'), { code: 'ENOTFOUND' })); }, async () => {});
  await assert.rejects(new Promise((resolve, reject) => missing('example.test', {}, e => e ? reject(e) : resolve())), /DNS/);
  assert.equal(calls, 3);
});

test('proxy keeps TLS and Origin protections and sends sanitized uncached errors', () => {
  const config = createBackendProxy('https://example.test');
  assert.equal(config.secure, true);
  assert.equal(config.headers, undefined, 'Do not spoof or replace Origin');
  let status, headers, body;
  sendProxyError({ code: 'ENOTFOUND', message: 'sensitive internal details' }, {}, {
    writeHead: (s, h) => { status = s; headers = h; }, end: b => { body = b; },
  });
  assert.equal(status, 502); assert.equal(headers['Cache-Control'], 'no-store');
  assert.equal(JSON.parse(body).code, 'BACKEND_DNS_LOOKUP_FAILED');
  assert.equal(body.includes('sensitive'), false);
});

test('login confirms the cookie before returning an authenticated session', async () => {
  const { signInSuperuser } = await import('../src/lib/superuser-api.js');
  const calls = [];
  const session = { username: 'test.operator', role: 'SUPERUSER', csrfToken: 'test-csrf' };
  const restored = await signInSuperuser({ username: ' test.operator ', password: 'test-only-password' }, {
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return response(200, { ...session, csrfToken: calls.length === 1 ? 'login-csrf' : 'restored-csrf' });
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, '/api/superuser/auth/login');
  assert.equal(JSON.parse(calls[0].options.body).username, 'test.operator');
  assert.equal(calls[1].url, '/api/superuser/auth/session');
  assert.equal(calls[1].options.credentials, 'include');
  assert.equal(restored.csrfToken, 'restored-csrf');
});

test('a rejected or missing cookie never opens a successful-looking session', async () => {
  const { signInSuperuser } = await import('../src/lib/superuser-api.js');
  const session = { username: 'test.operator', role: 'SUPERUSER', csrfToken: 'test-csrf' };
  await assert.rejects(signInSuperuser({ username: 'test.operator', password: 'test-only' }, {
    fetchImpl: async url => url.endsWith('/login') ? response(200, session) : response(401, {}),
  }), error => error.code === 'SESSION_COOKIE_UNAVAILABLE');
});

test('invalid login payloads and wrong roles do not grant dashboard access', async () => {
  const { signInSuperuser, validateSuperuserSession } = await import('../src/lib/superuser-api.js');
  for (const value of [null, {}, { username: 'test', role: 'ADMIN', csrfToken: 'test' }, { username: 'test', role: 'SUPERUSER', csrfToken: '' }]) {
    assert.throws(() => validateSuperuserSession(value), error => error.code === 'INVALID_SESSION_RESPONSE');
  }
  let calls = 0;
  await assert.rejects(signInSuperuser({ username: 'test', password: 'test-only' }, {
    fetchImpl: async () => { calls++; return response(200, { token: 'mobile-jwt-not-a-session' }); },
  }), error => error.code === 'INVALID_SESSION_RESPONSE');
  assert.equal(calls, 1);
  await assert.rejects(signInSuperuser({ username: ' ', password: 'test-only' }), /Enter your operator username/);
});

test('a backend policy failure is reported and never retried with a spoofed Origin', async () => {
  const { signInSuperuser } = await import('../src/lib/superuser-api.js');
  let calls = 0;
  await assert.rejects(signInSuperuser({ username: 'test', password: 'test-only' }, {
    fetchImpl: async (_url, options) => {
      calls++;
      assert.equal(options.headers.Origin, undefined);
      return response(403, 'Invalid CORS request');
    },
  }), error => error.status === 403);
  assert.equal(calls, 1);
});
