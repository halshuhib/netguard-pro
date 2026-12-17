// تحديث podcast/latest.json من خلاصة RSS لبودكاست «تك الخليج».
// يُشغَّل يومياً من .github/workflows/podcast-latest.yml (مجاني، دون إدخال يدوي).
// لتبديل مصدر الخلاصة إلى Spotify لاحقاً: غيّر سطر RSS_URL واحداً في ملف الـ workflow.
// حد صريح: الحلقات المنشورة اجتماعياً فقط (إنستغرام/فيسبوك) لا تدخل تلقائياً
// قبل جاهزية RSS؛ هذا السكربت يقرأ RSS فقط ولا يخترع روابط.
// قاعدة عدم التنزيل: لا يُكتب شيء إن لم تكن أحدث حلقة في RSS أحدث تاريخاً
// من الموجود في latest.json (فلا تُستبدل حلقة 17 الاجتماعية بحلقة 16 من RSS).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ALLOWED_HOSTS = ['instagram.com', 'facebook.com', 'muse.ai', 'spotify.com', 'apple.com'];

export function isAllowedHttpsUrl(value) {
  try {
    const u = new URL(String(value || ''));
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_HOSTS.some((h) => host === h || host.endsWith('.' + h));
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
    const date = riyadhDate(tagText(item, 'pubDate'));
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const enc = item.match(/<enclosure[^>]*\burl="([^"]+)"/i);
    const audioUrl = enc && isAllowedHttpsUrl(decodeXml(enc[1])) ? decodeXml(enc[1]) : '';
    const urls = (item.match(/https:\/\/[^\s"'<>]+/g) || []).map((u) => decodeXml(u).replace(/[).,]+$/, ''));
    const pick = (host) => urls.find((u) => isAllowedHttpsUrl(u) && new URL(u).hostname.toLowerCase().endsWith(host)) || '';
    const ep = {
      title, date, audioUrl,
      instagramUrl: pick('instagram.com'),
      facebookUrl: pick('facebook.com'),
      spotifyUrl: pick('spotify.com'),
      appleUrl: pick('apple.com'),
    };
    if (!best || ep.date > best.date) best = ep;
  }
  return best;
}

// يعيد الحلقة الجديدة إن كانت أحدث من الموجودة، وإلا null (لا تنزيل أبداً).
export function decideUpdate(current, candidate) {
  if (!candidate) return null;
  const curDate = current && /^\d{4}-\d{2}-\d{2}$/.test(current.date || '') ? current.date : '';
  return candidate.date > curDate ? candidate : null;
}

async function main() {
  const rssUrl = process.env.RSS_URL || '';
  const latestPath = process.env.LATEST_PATH || new URL('./latest.json', import.meta.url);
  if (!/^https:\/\//.test(rssUrl)) { console.error('RSS_URL missing/not https'); process.exit(1); }
  const current = JSON.parse(readFileSync(latestPath, 'utf8'));
  const res = await fetch(rssUrl, { headers: { 'user-agent': 'tak-alkhaleej-latest-updater' } });
  if (!res.ok) { console.error('RSS fetch failed: HTTP ' + res.status); process.exit(1); }
  const candidate = parseLatestEpisode(await res.text());
  const next = decideUpdate(current, candidate);
  if (!next) {
    console.log('No newer episode in RSS (current ' + (current.date || '?') +
      ', rss ' + (candidate ? candidate.date : 'none') + '); latest.json unchanged.');
    return;
  }
  writeFileSync(latestPath, JSON.stringify(next, null, 2) + '\n');
  console.log('Updated latest.json to ' + next.date + ' — ' + next.title);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
}
