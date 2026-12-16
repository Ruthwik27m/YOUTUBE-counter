import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const statePath = join(root, 'youtube-state.json');
const channelUrl = 'https://www.youtube.com/@tradwithsachin';
const refreshMs = 30 * 60 * 1000;
let state = { status: 'waiting', count: null, fetchedAt: null, error: null, history: [] };

try { state = { ...state, ...JSON.parse(await readFile(statePath, 'utf8')) }; } catch {}

function parseCount(html) {
  const patterns = [
    /"subscriberCountText"\s*:\s*\{\s*"simpleText"\s*:\s*"([^"]+)"/,
    /"subscriberCountText"\s*:\s*\{\s*"runs"\s*:\s*\[\s*\{\s*"text"\s*:\s*"([^"]+)"/
  ];
  let text;
  for (const pattern of patterns) { const match = html.match(pattern); if (match) { text = match[1]; break; } }
  if (!text) throw new Error('YouTube did not include a public subscriber count in its response.');
  const m = text.replace(/\\u00a0/g, ' ').match(/([\d,.]+)\s*([KMB])?/i);
  if (!m) throw new Error(`Could not read the subscriber count: ${text}`);
  const value = Number(m[1].replace(/,/g, '')) * ({ K: 1e3, M: 1e6, B: 1e9 }[String(m[2] || '').toUpperCase()] || 1);
  if (!Number.isFinite(value)) throw new Error('YouTube returned an invalid subscriber count.');
  return { count: Math.round(value), display: text.replace(/\\u00a0/g, ' ') };
}

async function fetchYoutube() {
  const response = await fetch(channelUrl, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; CreatorTrack/1.0)', 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`YouTube responded with HTTP ${response.status}.`);
  const html = await response.text();
  const result = parseCount(html);
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  state = { ...state, status: 'connected', count: result.count, display: result.display, fetchedAt: now.toISOString(), error: null };
  const previous = state.history.findIndex(row => row.date === date);
  const sample = { date, yt: result.count };
  if (previous >= 0) state.history[previous] = sample;
  else state.history.push(sample);
  state.history = state.history.slice(-365);
  await writeFile(statePath, JSON.stringify(state, null, 2), 'utf8');
  return state;
}

let refreshPromise;
async function getFreshState(force = false) {
  const stale = !state.fetchedAt || Date.now() - Date.parse(state.fetchedAt) > refreshMs;
  if ((force || stale) && !refreshPromise) refreshPromise = fetchYoutube().catch(error => {
    state = { ...state, status: 'error', error: error.message };
    return state;
  }).finally(() => { refreshPromise = null; });
  if (refreshPromise) await refreshPromise;
  return state;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/youtube') {
    const result = await getFreshState(url.searchParams.get('refresh') === '1');
    res.writeHead(result.status === 'error' ? 502 : 200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(result)); return;
  }
  const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = join(root, pathname.replace(/^[/\\]+/, ''));
  if (!file.startsWith(root)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const body = await readFile(file);
    const type = extname(file) === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': type }); res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});

const port = Number(process.env.PORT || 4173);
server.listen(port, () => console.log(`Creator Track is running at http://localhost:${port}`));
getFreshState(true).catch(() => {});
setInterval(() => getFreshState(true), refreshMs).unref();
