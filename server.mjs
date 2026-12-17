import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const apiUrl = process.env.CLOUDFLARE_API_URL || 'https://creator-track-dashboard.powerboygaming81.workers.dev/api/youtube';
const instagramHandle = 'sachintradezz';

async function fetchInstagram() {
  const url = `https://api.nextcounts.com/api/instagram/user/${encodeURIComponent(instagramHandle)}/realtime`;
  const response = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      referer: 'https://nextcounts.com/'
    },
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.text();
  let payload;
  try { payload = JSON.parse(body); } catch { throw new Error(`Instagram data source returned non-JSON (${response.status}).`); }
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || `Instagram data returned ${response.status}.`);
  const profile = payload.data;
  const count = Number(profile?.counts?.followers ?? profile?.reportedCount ?? profile?.currentCount);
  if (!Number.isFinite(count)) throw new Error(`No public follower count was returned for @${instagramHandle}.`);
  return { count, display: count.toLocaleString('en-US'), fetchedAt: new Date().toISOString() };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/youtube') {
    try {
      const api = new URL(apiUrl);
      if (url.searchParams.get('refresh') === '1') api.searchParams.set('refresh', '1');
      const [youtubeResult, instagramResult] = await Promise.allSettled([
        fetch(api, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }).then(async response => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || `YouTube data returned ${response.status}.`);
          return data;
        }),
        fetchInstagram()
      ]);
      if (youtubeResult.status === 'rejected') throw youtubeResult.reason;
      const data = youtubeResult.value;
      const instagram = instagramResult.status === 'fulfilled' ? instagramResult.value : null;
      const today = new Date().toISOString().slice(0, 10);
      const history = Array.isArray(data.history) ? data.history : [];
      const todaySnapshot = history.find(row => row.date === today);
      if (instagram && todaySnapshot) todaySnapshot.ig = instagram.count;
      else if (instagram) history.push({ date: today, yt: Number(data.count) || 0, ig: instagram.count });
      const result = {
        ...data,
        instagramCount: instagram?.count ?? null,
        instagramDisplay: instagram?.display ?? null,
        instagramFetchedAt: instagram?.fetchedAt ?? null,
        instagramStatus: instagram ? 'connected' : 'unavailable',
        instagramError: instagramResult.status === 'rejected' ? instagramResult.reason.message : null,
        history
      };
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(502, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ status: 'error', error: error.message }));
    }
    return;
  }

  const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = join(root, pathname.replace(/^[/\\]+/, ''));
  if (!file.startsWith(root)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const body = await readFile(file);
    const type = extname(file) === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

const port = Number(process.env.PORT || 4173);
server.listen(port, () => console.log(`Creator Track is running at http://localhost:${port}`));
