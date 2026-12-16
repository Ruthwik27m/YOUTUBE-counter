const CHANNEL_HANDLE = '@tradwithsachin';

async function fetchYoutube(env) {
  const identifier = encodeURIComponent(CHANNEL_HANDLE);
  const response = await fetch(`https://api.nextcounts.com/api/youtube/channel/${identifier}`,
    { headers: { accept: 'application/json' }, cf: { cacheTtl: 300, cacheEverything: true } });
  const payload = await response.json();
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || `Public channel data returned ${response.status}.`);
  const channel = payload.data;
  const count = Number(channel?.subscribersCount ?? channel?.currentCount);
  if (!Number.isFinite(count)) throw new Error(`No public subscriber count was returned for ${CHANNEL_HANDLE}.`);
  const fetchedAt = new Date().toISOString();
  const date = fetchedAt.slice(0, 10);
  await env.DB.prepare(`INSERT INTO snapshots (date, yt, fetched_at) VALUES (?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET yt = excluded.yt, fetched_at = excluded.fetched_at`)
    .bind(date, count, fetchedAt).run();
  return { count, display: count.toLocaleString('en-US'), fetchedAt, source: 'NextCounts public data' };
}

async function responseForDashboard(env) {
  const current = await fetchYoutube(env);
  const { results = [] } = await env.DB.prepare(
    'SELECT date, yt, ig FROM snapshots ORDER BY date DESC LIMIT 365'
  ).all();
  return { status: 'connected', count: current.count, display: current.display,
    fetchedAt: current.fetchedAt, source: current.source, history: results.reverse() };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/youtube') {
      try {
        const result = await responseForDashboard(env);
        return Response.json(result, { headers: { 'cache-control': 'no-store' } });
      } catch (error) {
        return Response.json({ status: 'error', error: error.message }, { status: 502,
          headers: { 'cache-control': 'no-store' } });
      }
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(fetchYoutube(env).catch(error => console.error('Scheduled YouTube refresh failed:', error.message)));
  }
};
