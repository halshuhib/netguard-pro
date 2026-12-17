// v2.1.42 بودكاست «تك الخليج»: زر أعلى الصفحة + latest.json + تحديث RSS دون تنزيل.
const fs=require('fs'),assert=require('assert'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const idx=fs.readFileSync(path.join(root,'index.html'),'utf8');
const latest=JSON.parse(fs.readFileSync(path.join(root,'podcast/latest.json'),'utf8'));
const wf=fs.readFileSync(path.join(root,'podcast/podcast-latest.workflow.yml'),'utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

// إصدار وموضع الزر أعلى الصفحة قبل واجهة الزائر، دون كسر الدخول
ok(idx.includes("APP_VERSION='2.1.42'"),'portal 2.1.42');
const barAt=idx.indexOf('id="ngPodcastBar"');
ok(barAt>0&&barAt<idx.indexOf('id="publicLandingView"'),'podcast bar at top of page');
ok(idx.includes('▶ تك الخليج — أحدث حلقة'),'button label');
ok(idx.includes('id="ngPodcastPanel" hidden'),'panel hidden initially');
ok(idx.includes('⏹ إيقاف وإغلاق'),'explicit stop/close');
ok(idx.includes("fetch('podcast/latest.json'"),'same-origin latest.json fetch');
ok(idx.includes("media-src 'self' https:"),'CSP allows external audio element');
const block=idx.slice(idx.indexOf('/*PODCAST_START'),idx.indexOf('/*PODCAST_END*/'));
ok(!block.includes('innerHTML'),'textContent only, no innerHTML');
ok(!/autoplay/.test(block),'no autoplay');
ok(block.includes("audioEl.preload='none'"),'audio preload none');
ok(block.includes('تعذّر جلب أحدث حلقة'),'explicit fallback message');

// latest.json = الحلقة الأحدث فعلاً (17 اجتماعية، بلا صوت RSS بعد)
ok(latest.date==='2026-12-17'&&latest.title==='دفاع مقيد وثغرة مفتوحة ورقائق عملاقة','latest is 2026-12-17 episode');
ok(latest.audioUrl==='','no audioUrl yet (RSS has only 16)');
ok(latest.instagramUrl==='https://www.instagram.com/reel/DhCaLt6sP-L/','instagram link');
ok(latest.facebookUrl==='https://facebook.com/reel/1493011012938366/','facebook link');

// دوال نقية + DOM وهمي: فتح/إغلاق، fallback، رفض خبيث، مشغل صوت
function El(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.textContent='';this.hidden=false;this.attrs={};this.listeners={};}
El.prototype.appendChild=function(c){this.children.push(c);return c;};
El.prototype.replaceChildren=function(){this.children=[];};
El.prototype.setAttribute=function(k,v){this.attrs[k]=v;};
El.prototype.addEventListener=function(k,f){this.listeners[k]=f;};
El.prototype.pause=function(){this.paused=true;};
async function run(fetchImpl){
  const els={};
  ['ngPodcastBtn','ngPodcastSub','ngPodcastPanel','ngPodcastTitle','ngPodcastDate','ngPodcastBody','ngPodcastNote','ngPodcastClose']
    .forEach(id=>{els[id]=new El('div');});
  els.ngPodcastPanel.hidden=true;els.ngPodcastNote.hidden=true;
  const ctx={console,URL,fetch:fetchImpl,
    document:{getElementById:id=>els[id]||null,createElement:t=>new El(t)}};
  vm.createContext(ctx);vm.runInContext(block,ctx);
  await new Promise(r=>setTimeout(r,10));
  return {els,ctx};
}
(async()=>{
  // جلب ناجح بنفس البيانات: أزرار اجتماعية بصدق، فتح/إغلاق
  let {els,ctx}=await run(async()=>({ok:true,json:async()=>latest}));
  ok(els.ngPodcastSub.textContent.includes('2026-12-17'),'subtitle shows date');
  ok(els.ngPodcastBody.children.length===2,'instagram+facebook buttons, no fake player');
  ok(els.ngPodcastBody.children.every(a=>a.tagName==='A'),'social links are anchors');
  els.ngPodcastBtn.listeners.click();
  ok(els.ngPodcastPanel.hidden===false&&els.ngPodcastBtn.attrs['aria-expanded']==='true','click opens panel');
  els.ngPodcastClose.listeners.click();
  ok(els.ngPodcastPanel.hidden===true,'close hides panel');

  // فشل الجلب: fallback مضمن + رسالة صريحة
  ({els}=await run(async()=>{throw new Error('offline');}));
  ok(els.ngPodcastTitle.textContent.includes(latest.title),'fallback keeps embedded episode');
  ok(els.ngPodcastNote.hidden===false&&els.ngPodcastNote.textContent.includes('تعذّر'),'fallback message shown');

  // روابط خبيثة تُرفض، وملف أقدم لا يُنزّل المعروض
  ok(ctx.ngPodcastSafeUrl('javascript:alert(1)')==='','javascript: rejected');
  ok(ctx.ngPodcastSafeUrl('http://www.instagram.com/reel/x/')==='','http rejected');
  ok(ctx.ngPodcastSafeUrl('https://instagram.com.evil.example/reel/x/')==='','lookalike host rejected');
  ok(ctx.ngPodcastSafeUrl('https://evil.example/x.mp3')==='','unknown host rejected');
  ok(ctx.ngPodcastSafeUrl('https://user:pass@www.instagram.com/reel/x/')==='','credentials rejected');
  ({els}=await run(async()=>({ok:true,json:async()=>({title:'حلقة أقدم',date:'2026-12-16',
    audioUrl:'https://evil.example/x.mp3',instagramUrl:'javascript:alert(1)',facebookUrl:''})})));
  ok(els.ngPodcastTitle.textContent.includes(latest.title),'older/malicious file does not downgrade UI');

  // audioUrl عام مسموح: مشغل أصلي بلا تشغيل تلقائي، والإغلاق يوقف
  ({els}=await run(async()=>({ok:true,json:async()=>({title:'حلقة صوتية',date:'2026-12-18',
    audioUrl:'https://muse.ai/podcasts/ep18.mp3',instagramUrl:'',facebookUrl:''})})));
  const audio=els.ngPodcastBody.children[0];
  ok(audio&&audio.tagName==='AUDIO'&&audio.controls===true&&audio.preload==='none'&&!audio.autoplay,'native audio player, no autoplay');
  els.ngPodcastBtn.listeners.click();els.ngPodcastClose.listeners.click();
  ok(audio.paused===true,'close pauses audio');

  // سكربت التحديث: لا تنزيل من 17 إلى 16، ويقبل الأحدث مع enclosure
  const upd=await import(path.join(root,'podcast/update-latest.mjs'));
  const rss16='<rss><channel><item><title>حلقة 16</title>'+
    '<pubDate>Wed, 16 Dec 2026 04:46:00 GMT</pubDate>'+
    '<enclosure url="https://muse.ai/podcasts/ep16.mp3" type="audio/mpeg"/></item></channel></rss>';
  const cand16=upd.parseLatestEpisode(rss16);
  ok(cand16.date==='2026-12-16'&&cand16.audioUrl.endsWith('ep16.mp3'),'RSS parse title/date/enclosure');
  ok(upd.decideUpdate(latest,cand16)===null,'workflow never downgrades 17 -> 16');
  const rss18=rss16.replace('حلقة 16','حلقة 18').replace('16 Dec','18 Dec').replace('ep16','ep18');
  const next=upd.decideUpdate(latest,upd.parseLatestEpisode(rss18));
  ok(next&&next.date==='2026-12-18'&&next.audioUrl.endsWith('ep18.mp3'),'newer RSS episode updates');
  ok(upd.parseLatestEpisode('<rss><channel></channel></rss>')===null,'empty RSS -> no update');

  // workflow: مجدول، صلاحية دنيا، رابط RSS سطر واحد قابل للتبديل إلى Spotify
  ok(wf.includes("cron: '15 6 * * *'")&&wf.includes('workflow_dispatch'),'daily schedule + manual');
  ok(wf.includes('permissions:\n  contents: write'),'minimal contents:write only');
  ok((wf.match(/RSS_URL:/g)||[]).length===1&&wf.includes('https://muse.ai/podcasts/feed/1356937357509605/0ef4c0c6-f592-4e15-88a4-c6247f0f55b5'),'single RSS_URL line (swap to Spotify later)');
  ok(wf.includes('لا تدخل تلقائياً'),'documents social-only limit');
ok(fs.readFileSync(path.join(root,'DEVELOPER-HANDOVER.md'),'utf8').includes('بلا صلاحية workflows'),'documents workflow activation blocker honestly');

  console.log('v2142-podcast-test: '+n+' checks passed');
})().catch(e=>{console.error(e);process.exit(1);});
