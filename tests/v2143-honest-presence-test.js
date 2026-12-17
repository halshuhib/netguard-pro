// v2.1.43 honest presence (portal only, home-agent-12 unchanged).
// Live screenshot after v2.1.42/home-agent-12: Hussein's iPhone in actual
// use on the second SSID, yet filed «ظاهر في الشبكة دون رد», network/AP
// unknown. MAC CE:1A:88:D6:B3:52, IP 192.168.1.19, last seen 21:32:33
// (a minute ago), last real reply/panel 21:29:12, sources ARP+neighbor,
// 14 sightings, approved. Fixture values are test-only, never seeded.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
const bat=fs.readFileSync(__dirname+'/../assistant/home-agent.bat','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

ok(idx.includes("APP_VERSION='2.1.45'"),'portal 2.1.44 (presence from v2.1.43)');
ok(bat.includes("agentVersion=(FsStr 'home-agent-13')"),'agent stays home-agent-12 (no re-download)');
ok(idx.includes('assistant/home-agent.bat?v=2.1.45'),'agent download unchanged');
ok(idx.includes('MIN_AGENT=13'),'block acceptance stays home-agent-9');
ok(!bat.includes('CE:1A:88:D6:B3:52'),'phone MAC not seeded in agent');

const fresh=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const dual=idx.slice(idx.indexOf('/*DUAL_SSID_START'),idx.indexOf('/*DUAL_SSID_END*/'));
const ctx={};vm.createContext(ctx);vm.runInContext(fresh+'\n'+dual,ctx);
const {ngDeviceSection,ngDeviceSectionCounts,ngMarkScanFreshness,
  ngDevicePresenceInfo,ngPresenceEvidenceLabel,ngDeviceSsidText,
  ngDeviceAccessPointText,ngCanBlockDevice}=ctx;

const SCAN='2026-12-17T21:32:33+03:00';
const NOW=Date.parse('2026-12-17T21:33:33+03:00'); // «قبل دقيقة»

// --- Literal screenshot record, as stored before the fix ---
const iphone={id:'iphone',name:'iPhone',mac:'CE:1A:88:D6:B3:52',ip:'192.168.1.19',
  presence:'arp-only',seenInLastScan:true,scanSources:['arp','neighbor'],
  scanCount:14,approvalStatus:'approved',status:'unconfirmed',
  lastSeenAt:SCAN,lastConfirmedAt:'2026-12-17T21:29:12+03:00',ssid:'',accessPoint:''};
let info=ngDevicePresenceInfo(iphone,SCAN,NOW);
ok(info.section==='working','screenshot iPhone now working, not «دون رد»');
ok(info.kind==='cache-repeated','kind names the cache evidence');
ok(info.dualCache&&info.repeated&&info.recentConfirmed,'dual cache + repeated + recent proof');
ok(info.confirmedAgeMin===3,'last real reply ~3 minutes before scan');
ok(ngDeviceSection(iphone,SCAN,NOW)==='working','section working');
let label=ngPresenceEvidenceLabel(iphone,SCAN,NOW);
ok(label.includes('ARP وذاكرة جيران'),'evidence names both sources: '+label);
ok(label.includes('14 مسوح'),'evidence names repetition');
ok(label.includes('قبل نحو 3 دقائق'),'evidence names recent real reply');
ok(label.includes('لم يرد على فحص هذا المسح'),'honest: no claim this ping was answered');
ok(ngCanBlockDevice(iphone,'working').ok===true,'block by MAC still available');

// SSID/AP unknown with reason, working state not hidden, no SSID invented.
let ssidText=ngDeviceSsidText(iphone,'working',{panel:{attempted:true,ok:true}});
ok(ssidText.startsWith('غير معروفة'),'SSID honestly unknown');
ok(ssidText.includes('لا يقرآن اسم الشبكة'),'reason: cache sources carry no SSID');
ok(!ssidText.includes('Zain'),'no invented SSID');
let ssidPanelDown=ngDeviceSsidText(iphone,'working',{panel:{attempted:true,ok:false,error:'userdevinfo-unread'}});
ok(ssidPanelDown.includes('قائمة المودم غير مقروءة'),'panel-unread reason named');
let apText=ngDeviceAccessPointText(iphone,[]);
ok(apText.startsWith('نقطة الاتصال غير معروفة')&&apText.includes('قائمة المودم فقط'),'AP unknown with reason');
// A panel-read SSID still shows as itself.
ok(ngDeviceSsidText({...iphone,ssid:'HomeNet'},'working',null)==='HomeNet','read SSID shown verbatim');

// --- Transition through a fresh scan apply (ngMarkScanFreshness) ---
let known=[{...iphone,status:'unconfirmed'}];
ngMarkScanFreshness(known,[{mac:iphone.mac,ip:'192.168.1.19',presence:'arp-only',
  sources:['arp','neighbor'],ssid:''}],SCAN,{panel:{attempted:true,ok:true}});
ok(known[0].status==='online','scan apply flips status unconfirmed -> online');
ok(ngDeviceSection(known[0],SCAN,NOW)==='working','still working after scan apply');
ok(known[0].lastConfirmedAt==='2026-12-17T21:29:12+03:00','cache sighting does not fake a reply time');

// --- Working by each honest path ---
const base={mac:'AA:BB:CC:00:00:77',ip:'192.168.1.77',seenInLastScan:true,lastSeenAt:SCAN,approvalStatus:'approved'};
ok(ngDeviceSection({...base,presence:'confirmed',scanSources:['neighbor']},SCAN,NOW)==='working','real reply = working');
ok(ngDeviceSection({...base,presence:'modem-panel',scanSources:['modem-panel']},SCAN,NOW)==='working','modem list = working');
ok(ngDeviceSection({...base,presence:'arp-only',scanSources:['arp','neighbor'],scanCount:2},SCAN,NOW)==='working',
  'repeated dual-cache fresh = working even without recent reply');
ok(ngDeviceSection({...base,presence:'arp-only',scanSources:['neighbor'],scanCount:5,
  lastConfirmedAt:'2026-12-17T21:28:00+03:00'},SCAN,NOW)==='working',
  'single cache source + repeated + reply within 10m = working');

// --- «دون رد» only for single/unconfirmed cache sightings ---
ok(ngDeviceSection({...base,presence:'arp-only',scanSources:['arp','neighbor'],scanCount:1},SCAN,NOW)==='unconfirmed',
  'first-ever dual-cache sighting stays unconfirmed');
ok(ngDeviceSection({...base,presence:'arp-only',scanSources:['arp'],scanCount:9},SCAN,NOW)==='unconfirmed',
  'one cache source, no recent proof, stays unconfirmed however often seen');
ok(ngDeviceSection({...base,presence:'arp-only',scanSources:['arp','neighbor'],scanCount:1,
  lastConfirmedAt:'2026-12-17T21:30:00+03:00'},SCAN,NOW)==='unconfirmed',
  'single sighting not promoted by recent reply alone');

// --- No reviving an old/absent device ---
ok(ngDeviceSection({...iphone,seenInLastScan:false,presence:'absent'},SCAN,NOW)==='dormant',
  'absent in fresh scan = dormant despite 14 sightings + recent reply');
ok(ngDeviceSection(iphone,SCAN,NOW+11*60000)==='dormant','scan older than 10m = dormant');
ok(ngDeviceSection({...iphone,lastConfirmedAt:'2026-12-17T20:00:00+03:00',
  scanSources:['arp'],scanCount:14},SCAN,NOW)==='unconfirmed',
  'old proof (92m) + one source does not promote');
let stale={...iphone,mac:'AA:BB:CC:00:00:79',seenInLastScan:false,presence:'absent-unverified',
  lastSeenAt:'2026-12-16T19:01:00+03:00',lastConfirmedAt:'2026-12-16T19:01:00+03:00'};
ok(ngDeviceSection(stale,SCAN,NOW)==='dormant','yesterday device not revived');
ok(ngPresenceEvidenceLabel(stale,SCAN,NOW).includes('غير ظاهر'),'dormant evidence honest');

// Counts reconcile with the screenshot device in working.
let counts=ngDeviceSectionCounts([iphone,
  {...base,mac:'AA:BB:CC:00:00:78',presence:'arp-only',scanSources:['arp'],scanCount:1},
  stale],SCAN,NOW);
ok(counts.working===1&&counts.unconfirmed===1&&counts.dormant===1,
  'counts: 1 working (screenshot) + 1 unconfirmed + 1 dormant');

// UI wording carries the definition + evidence + unknown-with-reason.
ok(idx.includes('الدليل: ${esc(ngPresenceEvidenceLabel(d,lastScan))}'),'row shows evidence source');
ok(idx.includes('لا ندّعي رد فحص لم يحدث'),'definition honesty in summary');
ok(idx.includes('ARP وذاكرة جيران متكرران'),'working section names cache path');
ok(idx.includes('ظهور وحيد/غير متكرر'),'unconfirmed section narrowed to single sightings');

console.log('v2.1.43 honest presence fixture OK ('+n+' checks)');
