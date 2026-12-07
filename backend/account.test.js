const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { registerAccountRoutes } = require('./account');

const USER_ID = '123e4567-e89b-12d3-a456-426614174000';
const ENV = {
  SUPABASE_URL: 'https://project.example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
};

function response(status, body = null) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() {
      return body;
    },
  };
}

async function withServer(options, callback) {
  const app = express();
  registerAccountRoutes(app, options);
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();

  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('account deletion requires a signed-in session', async () => {
  let upstreamCalls = 0;
  await withServer({
    env: ENV,
    fetchImpl: async () => {
      upstreamCalls += 1;
      return response(200, { id: USER_ID });
    },
  }, async (origin) => {
    const result = await fetch(`${origin}/api/account`, { method: 'DELETE' });
    assert.equal(result.status, 401);
    assert.equal(upstreamCalls, 0);
  });
});

test('account deletion removes user-owned rows before deleting the auth account', async () => {
  const requests = [];
  const userTables = [
    'chat_messages',
    'favorites',
    'playlists',
    'playlist_feedback',
    'artist_suggestions',
    'ai_daily_usage',
  ];

  await withServer({
    env: ENV,
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), method: options.method || 'GET' });
      if (String(url).endsWith('/auth/v1/user')) return response(200, { id: USER_ID });
      return response(204);
    },
  }, async (origin) => {
    const result = await fetch(`${origin}/api/account`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-user-token' },
    });
    assert.equal(result.status, 204);
  });

  assert.deepEqual(
    requests.filter(({ url }) => url.includes('/rest/v1/')).map(({ url }) => userTables.find((table) => url.includes(`/rest/v1/${table}?`))),
    userTables
  );
  assert.equal(requests.at(-1).url, `${ENV.SUPABASE_URL}/auth/v1/admin/users/${USER_ID}`);
  assert.equal(requests.at(-1).method, 'DELETE');
});

test('account deletion stops if deleting a user-owned table fails', async () => {
  const requests = [];
  await withServer({
    env: ENV,
    fetchImpl: async (url) => {
      const requestUrl = String(url);
      requests.push(requestUrl);
      if (requestUrl.endsWith('/auth/v1/user')) return response(200, { id: USER_ID });
      if (requestUrl.includes('/rest/v1/favorites?')) return response(500);
      return response(204);
    },
  }, async (origin) => {
    const result = await fetch(`${origin}/api/account`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-user-token' },
    });
    assert.equal(result.status, 502);
  });

  assert.equal(requests.some((url) => url.includes('/auth/v1/admin/users/')), false);
});

test('account deletion reports missing server configuration', async () => {
  await withServer({ env: {}, fetchImpl: async () => response(200) }, async (origin) => {
    const result = await fetch(`${origin}/api/account`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-user-token' },
    });
    assert.equal(result.status, 503);
  });
});
