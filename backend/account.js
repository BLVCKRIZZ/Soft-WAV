const USER_DATA_TABLES = [
  'chat_messages',
  'favorites',
  'playlists',
  'playlist_feedback',
  'artist_suggestions',
  'ai_daily_usage',
];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function registerAccountRoutes(app, { env = process.env, fetchImpl = fetch } = {}) {
  app.delete('/api/account', async (req, res) => {
    const supabaseUrl = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const accessToken = /^Bearer\s+([^\s]+)$/i.exec(req.get('Authorization') || '')?.[1];

    if (!accessToken) {
      return res.status(401).json({ error: 'Sign in again before deleting your account.' });
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(503).json({ error: 'Account deletion is not configured on the server.' });
    }

    let projectOrigin;
    try {
      const parsedUrl = new URL(supabaseUrl);
      if (parsedUrl.protocol !== 'https:' || parsedUrl.pathname !== '/' || parsedUrl.search || parsedUrl.hash) {
        return res.status(503).json({ error: 'Account deletion server configuration is invalid.' });
      }
      projectOrigin = parsedUrl.origin;
    } catch {
      return res.status(503).json({ error: 'Account deletion server configuration is invalid.' });
    }

    try {
      const userResponse = await fetchWithTimeout(fetchImpl, `${projectOrigin}/auth/v1/user`, {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (userResponse.status === 401 || userResponse.status === 403) {
        return res.status(401).json({ error: 'Your session expired. Sign in again and retry.' });
      }
      if (!userResponse.ok) {
        console.error(`Supabase account verification failed (${userResponse.status}).`);
        return res.status(502).json({ error: 'Could not verify your account. Please try again.' });
      }

      const user = await userResponse.json();
      if (!UUID_PATTERN.test(String(user?.id || ''))) {
        return res.status(401).json({ error: 'Your session could not be verified. Sign in again.' });
      }

      for (const table of USER_DATA_TABLES) {
        const response = await fetchWithTimeout(
          fetchImpl,
          `${projectOrigin}/rest/v1/${table}?user_id=eq.${encodeURIComponent(user.id)}`,
          {
            method: 'DELETE',
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`,
            },
          }
        );

        if (!response.ok) {
          console.error(`Supabase user data deletion failed for ${table} (${response.status}).`);
          return res.status(502).json({ error: 'Could not delete all account data. Please retry or contact support.' });
        }
      }

      const deleteResponse = await fetchWithTimeout(
        fetchImpl,
        `${projectOrigin}/auth/v1/admin/users/${encodeURIComponent(user.id)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        }
      );

      if (!deleteResponse.ok) {
        console.error(`Supabase auth account deletion failed (${deleteResponse.status}).`);
        return res.status(502).json({ error: 'Could not delete the account. Please retry or contact support.' });
      }

      return res.sendStatus(204);
    } catch (error) {
      console.error('Supabase account deletion request failed:', error.message);
      return res.status(502).json({ error: 'Account deletion service is unavailable. Please try again later.' });
    }
  });
}

module.exports = { registerAccountRoutes };
