// v2.1.44 بودكاست (أُنشئ برقم v2.1.43 مبدئياً ثم رُقّم بعد دمج الحضور) «تك الخليج»: تشغيل Spotify داخل الصفحة، بلا روابط خارجية.
const fs=require('fs'),assert=require('assert'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const idx=fs.readFileSync(path.join(root,'index.html'),'utf8');
const latest=JSON.parse(fs.readFileSync(path.join(root,'podcast/latest.json'),'utf8'));
const wf=fs.readFileSync(path.join(root,'podcast/podcast-latest.workflow.yml'),'utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

// إصدار وموضع الزر أعلى الصفحة قبل واجهة الزائر
ok(idx.includes("APP_VERSION='2.1.45'"),'portal 2.1.44');
const barAt=idx.indexOf('id="ngPodcastBar"');
ok(barAt>0&&barAt<idx.indexOf('id="publicLandingView"'),'podcast bar at top of page');
ok(idx.includes('▶ تك الخليج — أحدث حلقة'),'button label');
ok(idx.includes('id="ngPodcastPanel" hidden'),'panel hidden initially');
ok(idx.includes('⏹ إيقاف وإغلاق'),'explicit stop/close');
ok(idx.includes('id="ngPodcastToggle"'),'explicit play/pause toggle');
ok(idx.includes('id="ngPodcastRetry" hidden'),'retry hidden initially');
ok(idx.includes("fetch('podcast/latest.json'"),'same-origin latest.json fetch on load');
ok(idx.includes("media-src 'self' https://anchor.fm https://*.cloudfront.net"),'CSP narrow media-src');
const block=idx.slice(idx.indexOf('/*PODCAST_START'),idx.indexOf('/*PODCAST_END*/'));
ok(!block.includes('innerHTML'),'textContent only, no innerHTML');
ok(!/autoplay/.test(block),'no autoplay');
ok(block.includes("audioEl.preload='auto'"),'audio prepared on load');
ok(!/instagram|facebook/i.test(block),'no social links in podcast block');
ok(!block.includes("createElement('a')")&&!block.includes('_blank'),'no external anchors/windows');
ok(block.includes('تعذّر جلب أحدث حلقة'),'explicit fallback message');
ok(block.includes('إعادة المحاولة'),'retry on audio error');

// latest.json = حلقة Spotify الأحدث بصوتها، بلا روابط اجتماعية
ok(latest.title==='أخبار التكنولوجيا اليومية: رقائق ووكلاء ومنافسة','latest title');
ok(latest.date==='2026-12-17'&&latest.publishedAt==='2026-12-17T17:51:10.000Z','latest timestamp');
ok(latest.guid==='1ba7fdd1-7ae5-49a7-86ea-e94b7132b69c'&&latest.duration==='00:08:02','guid+duration');
ok(latest.audioUrl.startsWith('https://anchor.fm/s/11b918a18/podcast/play/131630959/'),'anchor enclosure');
ok(latest.spotifyUrl==='https://open.spotify.com/show/3D14VK9Qz8P64oYqEnEoUB','spotify show data');
ok(latest.source==='spotify-rss','source spotify-rss');
ok(latest.instagramUrl===''&&latest.facebookUrl===''&&latest.appleUrl==='','social urls zeroed');
ok(block.includes(latest.audioUrl)&&block.includes(latest.guid),'embedded fallback = latest episode+audio');

// DOM وهمي: تجهيز عند التحميل، نقرة أولى تشغّل، إيقاف/استئناف/إغلاق/خطأ
function El(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.textContent='';this.hidden=false;this.attrs={};this.listeners={};this.paused=true;this.playCalls=0;this.loadCalls=0;}
El.prototype.appendChild=function(c){this.children.push(c);return c;};
El.prototype.replaceChildren=function(){this.children=[];};
El.prototype.setAttribute=function(k,v){this.attrs[k]=v;};
El.prototype.addEventListener=function(k,f){this.listeners[k]=f;};
El.prototype.load=function(){this.loadCalls++;};
El.prototype.play=function(){this.playCalls++;this.paused=false;if(this.listeners.play)this.listeners.play();return Promise.resolve();};
El.prototype.pause=function(){this.paused=true;if(this.listeners.pause)this.listeners.pause();};
async function run(fetchImpl){
  const els={};
  ['ngPodcastBtn','ngPodcastLabel','ngPodcastSub','ngPodcastPanel','ngPodcastTitle','ngPodcastDate','ngPodcastBody','ngPodcastStatus','ngPodcastNote','ngPodcastToggle','ngPodcastRetry','ngPodcastClose']
    .forEach(id=>{els[id]=new El('div');});
  els.ngPodcastPanel.hidden=true;els.ngPodcastNote.hidden=true;els.ngPodcastRetry.hidden=true;
  const ctx={console,URL,fetch:fetchImpl,
    document:{getElementById:id=>els[id]||null,createElement:t=>new El(t)}};
  vm.createContext(ctx);vm.runInContext(block,ctx);
  await new Promise(r=>setTimeout(r,10));
  return {els,ctx};
}
(async()=>{
  // جلب ناجح بنفس الحلقة: صوت مجهز، لا تشغيل قبل نقرة، لا روابط
  let {els,ctx}=await run(async()=>({ok:true,json:async()=>latest}));
  ok(els.ngPodcastSub.textContent.includes('2026-12-17'),'subtitle shows date');
  let audio=els.ngPodcastBody.children[0];
  ok(audio&&audio.tagName==='AUDIO'&&audio.controls===true&&audio.preload==='auto','native player prepared');
  ok(audio.src===latest.audioUrl&&audio.loadCalls>=1,'audio src set+loaded on page load');
  ok(audio.playCalls===0&&els.ngPodcastPanel.hidden===true,'no autoplay before click');
  ok(els.ngPodcastBody.children.length===1,'only audio element, no external links');
  // النقرة الأولى: فتح + تشغيل فوري داخل الصفحة
  els.ngPodcastBtn.listeners.click();
  ok(els.ngPodcastPanel.hidden===false&&audio.playCalls===1&&audio.paused===false,'first click plays in-page');
  ok(els.ngPodcastStatus.textContent.includes('يعمل الآن'),'playing status clear');
  ok(els.ngPodcastToggle.textContent.includes('إيقاف مؤقت'),'pause button clear');
  // نقرة الزر العلوي توقف، وزر الاستئناف يستأنف
  els.ngPodcastBtn.listeners.click();
  ok(audio.paused===true&&els.ngPodcastToggle.textContent.includes('استئناف'),'top click pauses, resume offered');
  els.ngPodcastToggle.listeners.click();
  ok(audio.paused===false&&audio.playCalls===2,'resume plays again');
  // إيقاف وإغلاق
  els.ngPodcastClose.listeners.click();
  ok(audio.paused===true&&els.ngPodcastPanel.hidden===true,'close stops and hides');
  // خطأ صوت: رسالة عربية + إعادة محاولة فقط، وإعادتها تشغّل
  els.ngPodcastBtn.listeners.click();
  audio.listeners.error();
  ok(els.ngPodcastNote.hidden===false&&els.ngPodcastNote.textContent.includes('تعذّر تشغيل'),'arabic audio error');
  ok(els.ngPodcastRetry.hidden===false,'retry button shown on error');
  const before=audio.playCalls;
  els.ngPodcastRetry.listeners.click();
  ok(audio.playCalls===before+1&&els.ngPodcastRetry.hidden===true,'retry reloads and plays');

  // فشل الجلب: fallback مضمن بصوته + رسالة صريحة، والنقرة تشغّل
  ({els}=await run(async()=>{throw new Error('offline');}));
  ok(els.ngPodcastTitle.textContent.includes(latest.title),'fallback keeps embedded episode');
  ok(els.ngPodcastNote.hidden===false&&els.ngPodcastNote.textContent.includes('تعذّر'),'fallback message shown');
  audio=els.ngPodcastBody.children[0];
  ok(audio.src===latest.audioUrl,'fallback audio ready');
  els.ngPodcastBtn.listeners.click();
  ok(audio.paused===false,'fallback plays on click');

  // روابط خبيثة تُرفض، وملف أقدم/بلا صوت لا ينزّل المعروض
  ok(ctx.ngPodcastSafeAudioUrl('javascript:alert(1)')==='','javascript: rejected');
  ok(ctx.ngPodcastSafeAudioUrl('http://anchor.fm/x.mp3')==='','http rejected');
  ok(ctx.ngPodcastSafeAudioUrl('https://anchor.fm.evil.example/x.mp3')==='','lookalike host rejected');
  ok(ctx.ngPodcastSafeAudioUrl('https://www.instagram.com/reel/x/')==='','social host rejected as audio');
  ok(ctx.ngPodcastSafeAudioUrl('https://user:pass@anchor.fm/x.mp3')==='','credentials rejected');
  ok(ctx.ngPodcastSafeAudioUrl('https://d3ctxlq1ktw2nl.cloudfront.net/x.mp3')!=='','cloudfront allowed');
  ({els}=await run(async()=>({ok:true,json:async()=>({title:'حلقة أقدم',date:'2026-12-17',
    publishedAt:'2026-12-17T10:00:00.000Z',guid:'old-guid',
    audioUrl:'https://anchor.fm/old.mp3'})})));
  ok(els.ngPodcastTitle.textContent.includes(latest.title),'same-day older file does not downgrade UI');
  ({els}=await run(async()=>({ok:true,json:async()=>({title:'بلا صوت',date:'2026-12-18',
    audioUrl:'',instagramUrl:'https://www.instagram.com/reel/x/'})})));
  ok(els.ngPodcastTitle.textContent.includes(latest.title),'no-audio file does not replace playable UI');

  // سكربت التحديث: Spotify RSS، طابع كامل، نفس اليوم، لا تنزيل
  const upd=await import(path.join(root,'podcast/update-latest.mjs'));
  const item=(title,pub,guid,enc)=>'<item><title>'+title+'</title><pubDate>'+pub+'</pubDate>'+
    '<guid>'+guid+'</guid><itunes:duration>00:08:02</itunes:duration>'+
    (enc?'<enclosure url="'+enc+'" type="audio/mpeg"/>':'')+'</item>';
  const rss='<rss><channel>'+
    item('أقدم نفس اليوم','Thu, 17 Dec 2026 10:00:00 GMT','g-old','https://anchor.fm/old.mp3')+
    item(latest.title,'Thu, 17 Dec 2026 17:51:10 GMT',latest.guid,latest.audioUrl)+
    '</channel></rss>';
  const cand=upd.parseLatestEpisode(rss);
  ok(cand.guid===latest.guid&&cand.publishedAt===latest.publishedAt,'latest by full timestamp, not day');
  ok(cand.audioUrl===latest.audioUrl&&cand.duration==='00:08:02'&&cand.source==='spotify-rss','enclosure+duration+source');
  ok(cand.instagramUrl===''&&cand.facebookUrl===''&&cand.spotifyUrl.includes('open.spotify.com'),'no social urls in output');
  ok(upd.decideUpdate(latest,cand)===null,'same guid: no churn');
  const older=upd.parseLatestEpisode('<rss><channel>'+
    item('أقدم','Thu, 17 Dec 2026 10:00:00 GMT','g-old','https://anchor.fm/old.mp3')+'</channel></rss>');
  ok(upd.decideUpdate(latest,older)===null,'same-day older never downgrades');
  const socialOnly={title:'اجتماعية',date:'2026-12-17',audioUrl:'',instagramUrl:'https://www.instagram.com/reel/x/'};
  ok(upd.decideUpdate(socialOnly,cand)===cand,'same day: audio candidate replaces no-audio current');
  const newerGuid=upd.parseLatestEpisode('<rss><channel>'+
    item('أحدث نفس اليوم','Thu, 17 Dec 2026 20:00:00 GMT','g-new','https://d123.cloudfront.net/new.mp3')+'</channel></rss>');
  ok(upd.decideUpdate(latest,newerGuid)===newerGuid,'same day newer guid+timestamp updates');
  const noAudio=upd.parseLatestEpisode('<rss><channel>'+
    item('بلا صوت','Fri, 18 Dec 2026 10:00:00 GMT','g-noaudio','')+'</channel></rss>');
  ok(upd.decideUpdate(latest,noAudio)===null,'no-audio candidate never replaces playable');
  const evil=upd.parseLatestEpisode('<rss><channel>'+
    item('خبيث','Fri, 18 Dec 2026 10:00:00 GMT','g-evil','https://evil.example/x.mp3')+'</channel></rss>');
  ok(evil.audioUrl===''&&upd.decideUpdate(latest,evil)===null,'evil enclosure host rejected');
  ok(upd.parseLatestEpisode('<rss><channel></channel></rss>')===null,'empty RSS -> no update');
  ok(upd.SPOTIFY_RSS_URL==='https://anchor.fm/s/11b918a18/podcast/rss','spotify rss constant');

  // workflow: مصدر Spotify، مجدول، صلاحية دنيا
  ok(wf.includes("cron: '15 6 * * *'")&&wf.includes('workflow_dispatch'),'daily schedule + manual');
  ok(wf.includes('permissions:\n  contents: write'),'minimal contents:write only');
  ok((wf.match(/RSS_URL:/g)||[]).length===1&&wf.includes('RSS_URL: https://anchor.fm/s/11b918a18/podcast/rss'),'single Spotify RSS_URL');
  ok(!wf.includes('muse.ai/podcasts'),'old muse feed gone');
  const handover=fs.readFileSync(path.join(root,'DEVELOPER-HANDOVER.md'),'utf8');
  ok(handover.includes('v2.1.44')&&handover.includes('بلا صلاحية workflows'),'handover documents v2.1.44 + workflow blocker');
  ok(handover.includes('honest device presence')&&idx.includes('ngDevicePresenceInfo'),'presence v2.1.43 kept alongside podcast v2.1.44');

  console.log('v2143-podcast-spotify-test: '+n+' checks passed');
})().catch(e=>{console.error(e);process.exit(1);});
