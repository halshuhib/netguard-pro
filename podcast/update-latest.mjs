// تحديث podcast/latest.json من خلاصة Spotify (Anchor) لبودكاست «تك الخليج».
// يُشغَّل يومياً من .github/workflows/podcast-latest.yml (مجاني، دون إدخال يدوي).
// التشغيل داخل الصفحة فقط: audioUrl من enclosure الخلاصة، ولا روابط
// إنستغرام/فيسبوك في الناتج إطلاقاً (تُصفَّر دائماً).
// قاعدة عدم التنزيل: المقارنة بالطابع الزمني الكامل publishedAt لا اليوم
// فقط؛ لا يُستبدل الحالي بحلقة أقدم، وفي نفس اليوم يُحدَّث إن كان المرشح
// له صوت والحالي بلا صوت، أو guid مختلف أحدث زمنياً/بلا guid حالي.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SPOTIFY_RSS_URL = 'https://anchor.fm/s/11b918a18/podcast/rss';
export const SPOTIFY_SHOW_URL = 'https://open.spotify.com/show/3D14VK9Qz8P64oYqEnEoUB';

// الصوت المسموح https فقط من مضيفات Spotify/Anchor وCloudFront.
const AUDIO_HOSTS = ['anchor.fm', 'cloudfront.net'];

export function isAllowedAudioUrl(value) {
  try {
    const u = new URL(String(value || ''));
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return AUDIO_HOSTS.some((h) => host === h || host.endsWith('.' + h));
  } catch { return false; }
}

// توافق خلفي لاسم الدالة القديم، بمعنى الصوت المسموح فقط.
export const isAllowedHttpsUrl = isAllowedAudioUrl;

function isSpotifyUrl(value) {
  try {
    const u = new URL(String(value || ''));
    return u.protocol === 'https:' && !u.username && !u.password &&
      u.hostname.toLowerCase() === 'open.spotify.com';
  } catch { return false; }
}

function decodeXml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function tagText(item, tag) {
  const m = item.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
  return m ? decodeXml(m[1]) : '';
}

// تاريخ الحلقة بتوقيت الرياض (يوم النشر المحلي) بصيغة YYYY-MM-DD
export function riyadhDate(pubDate) {
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

export function parseLatestEpisode(rssXml) {
  const items = String(rssXml || '').match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  let best = null;
  for (const item of items) {
    const title = tagText(item, 'title').slice(0, 200);
    const published = new Date(tagText(item, 'pubDate'));
    if (!title || Number.isNaN(published.getTime())) continue;
    const enc = item.match(/<enclosure[^>]*\burl="([^"]+)"/i);
    const rawAudio = enc ? decodeXml(enc[1]) : '';
    const audioUrl = isAllowedAudioUrl(rawAudio) ? rawAudio : '';
    const link = tagText(item, 'link');
    const ep = {
      title,
      date: riyadhDate(published),
      publishedAt: published.toISOString(),
      guid: tagText(item, 'guid').slice(0, 200),
      duration: tagText(item, 'itunes:duration').slice(0, 20),
      audioUrl,
      spotifyUrl: isSpotifyUrl(link) ? link : SPOTIFY_SHOW_URL,
      source: 'spotify-rss',
      instagramUrl: '',
      facebookUrl: '',
      appleUrl: '',
    };
    // الأحدث بالطابع الزمني الكامل؛ عند التساوي يُفضَّل من له صوت.
    if (!best || ep.publishedAt > best.publishedAt ||
        (ep.publishedAt === best.publishedAt && ep.audioUrl && !best.audioUrl)) best = ep;
  }
  return best;
}

function tsOf(ep) {
  const t = ep && ep.publishedAt ? Date.parse(ep.publishedAt) : NaN;
  return Number.isNaN(t) ? null : t;
}

// يعيد الحلقة الجديدة إن كانت أحدث فعلاً، وإلا null (لا تنزيل أبداً).
export function decideUpdate(current, candidate) {
  if (!candidate || !candidate.audioUrl) return null; // لا مشغل بلا صوت
  if (!current || !current.title) return candidate;
  const curTs = tsOf(current);
  const candTs = tsOf(candidate);
  if (candidate.guid && current.guid && candidate.guid === current.guid) {
    // نفس الحلقة: لا كتابة إلا إن كان الحالي بلا صوت والمرشح بصوت.
    return current.audioUrl ? null : candidate;
  }
  if (curTs !== null && candTs !== null) {
    if (candTs > curTs) return candidate;
    if (candTs < curTs) return null; // أقدم ولو في نفس اليوم
    // نفس اللحظة وguid مختلف: يُحدَّث إن أضاف صوتاً غير موجود.
    return current.audioUrl ? null : candidate;
  }
  // الحالي بلا طابع زمني (حلقة اجتماعية قديمة): قارن باليوم.
  const curDate = /^\d{4}-\d{2}-\d{2}$/.test(current.date || '') ? current.date : '';
  if (candidate.date > curDate) return candidate;
  if (candidate.date < curDate) return null;
  // نفس اليوم: صوت جديد مكان لا صوت، أو guid جديد مكان بلا guid.
  if (!current.audioUrl && candidate.audioUrl) return candidate;
  if (!current.guid && candidate.guid) return candidate;
  return null;
}

async function main() {
  const rssUrl = process.env.RSS_URL || SPOTIFY_RSS_URL;
  const latestPath = process.env.LATEST_PATH || new URL('./latest.json', import.meta.url);
  if (!/^https:\/\//.test(rssUrl)) { console.error('RSS_URL not https'); process.exit(1); }
  const current = JSON.parse(readFileSync(latestPath, 'utf8'));
  const res = await fetch(rssUrl, { headers: { 'user-agent': 'tak-alkhaleej-latest-updater' } });
  if (!res.ok) { console.error('RSS fetch failed: HTTP ' + res.status); process.exit(1); }
  const candidate = parseLatestEpisode(await res.text());
  const next = decideUpdate(current, candidate);
  if (!next) {
    console.log('No newer playable episode in Spotify RSS (current ' +
      (current.publishedAt || current.date || '?') + ', rss ' +
      (candidate ? candidate.publishedAt : 'none') + '); latest.json unchanged.');
    return;
  }
  writeFileSync(latestPath, JSON.stringify(next, null, 2) + '\n');
  console.log('Updated latest.json to ' + next.publishedAt + ' — ' + next.title);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
}
