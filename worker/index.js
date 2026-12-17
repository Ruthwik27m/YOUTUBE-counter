const CHANNEL_HANDLE = '@tradwithsachin';
const INSTAGRAM_HANDLE = 'sachintradezz';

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

async function fetchInstagram(env) {
  const identifier = encodeURIComponent(INSTAGRAM_HANDLE);
  const response = await fetch(`https://api.nextcounts.com/api/instagram/user/${identifier}/realtime`,
    { headers: { accept: 'application/json' }, cf: { cacheTtl: 300, cacheEverything: true } });
  const payload = await response.json();
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || `Public profile data returned ${response.status}.`);
  const profile = payload.data;
  const count = Number(profile?.counts?.followers ?? profile?.reportedCount ?? profile?.currentCount);
  if (!Number.isFinite(count)) throw new Error(`No public follower count was returned for @${INSTAGRAM_HANDLE}.`);
  const fetchedAt = new Date().toISOString();
  const date = fetchedAt.slice(0, 10);
  await env.DB.prepare(`INSERT INTO snapshots (date, yt, ig, fetched_at) VALUES (?, 0, ?, ?)
    ON CONFLICT(date) DO UPDATE SET ig = excluded.ig, fetched_at = excluded.fetched_at`)
    .bind(date, count, fetchedAt).run();
  return { count, display: count.toLocaleString('en-US'), fetchedAt, source: 'NextCounts public data' };
}

async function responseForDashboard(env) {
  const [youtubeResult, instagramResult] = await Promise.allSettled([fetchYoutube(env), fetchInstagram(env)]);
  if (youtubeResult.status === 'rejected' && instagramResult.status === 'rejected') throw youtubeResult.reason;
  const { results = [] } = await env.DB.prepare(
    'SELECT date, yt, ig FROM snapshots ORDER BY date DESC LIMIT 365'
  ).all();
  const history = results.reverse();
  const lastInstagram = [...history].reverse().find(row => Number(row.ig) > 0);
  const youtube = youtubeResult.status === 'fulfilled' ? youtubeResult.value : null;
  const instagram = instagramResult.status === 'fulfilled' ? instagramResult.value : null;
  return { status: youtube ? 'connected' : 'error', count: youtube?.count ?? null, display: youtube?.display ?? null,
    fetchedAt: youtube?.fetchedAt ?? null, source: youtube?.source ?? null,
    instagramCount: instagram?.count ?? (lastInstagram ? Number(lastInstagram.ig) : null),
    instagramDisplay: instagram?.display ?? (lastInstagram ? Number(lastInstagram.ig).toLocaleString('en-US') : null),
    instagramFetchedAt: instagram?.fetchedAt ?? null, instagramStatus: instagram ? 'connected' : 'unavailable',
    instagramError: instagramResult.status === 'rejected' ? instagramResult.reason.message : null, history };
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
    ctx.waitUntil(Promise.allSettled([fetchYoutube(env), fetchInstagram(env)]));
  }
};
