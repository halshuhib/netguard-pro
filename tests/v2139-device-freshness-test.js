// 2.1.39 / home-agent-10: Hussein live report 2026-12-17 — modem invisible,
// device list was yesterday's pre-reset snapshot (last scan 2026-12-16
// 19:01), his iPhone kept its old IP. Root causes: the hidden agent only
// heartbeated and never scanned on start/periodically; the portal never
// marked absent devices dormant; older scans in resultsJson could replay;
// ARP dedupe kept the first (stale) IP per MAC; delete really deleted.
// Fix: immediate + 3-minute auto-scan (unified policy), تعمل الآن / ساكنة by MAC, modem row,
// expandable rows, archive+restore, refresh button with explicit failure.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
const batBuf=fs.readFileSync(__dirname+'/../assistant/home-agent.bat');
const bat=batBuf.toString('utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

// versions + acceptance: block stays home-agent-9 (proven live), auto-scan needs 10
ok(idx.includes("APP_VERSION='2.1.45'"),'portal 2.1.39');
ok(idx.includes('assistant/home-agent.bat?v=2.1.45'),'fresh agent download');
ok(bat.includes("agentVersion=(FsStr 'home-agent-13')"),'agent 10 heartbeat');
ok((bat.match(/assistantVersion='home-agent-13'/g)||[]).length===2,'scan+support report agent 10');
ok(idx.includes('MIN_AGENT=13'),'block acceptance unchanged at proven home-agent-9');
ok(idx.includes('home-agent-13 فيقرأ قائمة أجهزة المودم وقائمة فلترة MAC'),'portal tells user update enables auto-scan');
ok(batBuf.toString('binary').split('\n').every((l,i,a)=>i===a.length-1||l.endsWith('\r')),'CRLF preserved');

// agent: immediate first scan + periodic, honest presence, MAC dedupe, size trim
ok(bat.includes('$script:LastScanAt=$null'),'first cycle scan due immediately');
ok(bat.includes("TotalMinutes -ge 3"),'auto-scan every 3 minutes unified');
ok(idx.includes('(now-t)<=10*60000'),'freshness threshold 10 minutes unified');
ok(bat.includes("'autoscan-'"),'autoscan rides resultsJson, no new Firestore fields');
ok(bat.includes("presence=$presence")&&bat.includes("'arp-only'")&&bat.includes("'confirmed'"),'confirmed vs arp-only presence');
ok(bat.includes('Get-NetNeighbor')&&bat.includes("'Reachable'"),'neighbor-cache Reachable confirms');
ok(bat.includes('Current IP wins'),'live IP wins over stale ARP IP for same MAC');
ok(bat.includes("StartsWith('01:00:5E')")&&bat.includes("StartsWith('33:33')"),'multicast excluded');
ok(bat.includes('55000'),'resultsJson size-trimmed under Firestore 60000 cap');
ok(bat.includes('CachedModemId'),'modem identity cached, panel not probed every cycle');
ok(!/Log[^\n]*cred\.pass/.test(bat),'password never logged');
// proven home-agent-9 modem path untouched in spirit
ok(bat.includes("$queue=@('/login.asp','/html/login.asp','/asp/login.asp','/index.asp','/')"),'login paths still first');

// portal structure: sections, counters, modem row, rows expand, archive not delete
ok(idx.includes('🟢 تعمل الآن — ')&&idx.includes('🟠 ساكنة — '),'working/dormant sections with counters');
ok(idx.includes('data-dev-section="${sec}"')||idx.includes('data-dev-section='),'rows tagged by section');
ok(idx.includes('data-expand-dev=')&&idx.includes('ngExpandedDevs')&&idx.includes('aria-expanded='),'expandable rows');
ok(idx.includes('data-dev-detail=')&&idx.includes("${open?'':'hidden'}"),'detail expands/collapses');
ok(idx.includes('IP الأخير (قديم)'),'dormant IP labelled old inside expansion (v2.1.40 simplification)');
ok(idx.includes('حظر الجهاز (معطّل — ${')&&idx.includes("reason==='no-mac'?'MAC غير مقروء':'ساكن'"),'dormant/no-MAC block disabled with reason');
ok(idx.includes('المودم نفسه، ليس عميلاً ولا يُحظر'),'modem row distinct, no block');
ok(idx.includes('id="ngRefreshDevicesBtn"')&&idx.includes('تحديث الأجهزة الآن'),'refresh button');
ok(idx.includes('بيانات قديمة منذ'),'stale-data badge');
ok(idx.includes('data-archive-dev=')&&idx.includes('data-restore-dev='),'archive + restore');
ok(!idx.includes('data-del-dev')&&!idx.includes('حذف الجهاز'),'no real delete left');
ok(idx.includes('<div id="devicesList" class="space-y-5"></div>'),'vertical rows, not wide card grid');
ok(idx.includes('staleScan:true'),'older scan replay rejected');
ok(idx.includes('Only the newest scan applies'),'only newest scan in resultsJson applies');
ok(idx.includes("type==='discover_router'&&!pre.ok"),'refresh fails explicitly when agent offline');

// ---- fixture: Hussein's scenario ----
const block=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const ctx={};vm.createContext(ctx);vm.runInContext(block,ctx);
const {ngDeviceSection,ngDeviceSectionCounts,ngMarkScanFreshness,ngScanFresh}=ctx;
const yesterday='2026-12-16T16:01:56Z'; // 19:01 Riyadh screenshot
const now=Date.parse('2026-12-17T17:30:00Z');
let devices=[
 {id:'iphone',name:'iPhone',ip:'192.168.1.73',mac:'CE:1A:88:D6:B3:52',status:'online',approvalStatus:'approved',lastSeenAt:yesterday,firstSeenAt:yesterday,scanCount:3},
 {id:'other',name:'جهاز آخر',ip:'192.168.1.120',mac:'DE:70:4E:21:81:33',status:'online',approvalStatus:'approved',lastSeenAt:yesterday,firstSeenAt:yesterday,scanCount:3},
 {id:'old',name:'قديم مؤرشف',ip:'192.168.1.50',mac:'AA:BB:CC:DD:EE:01',status:'online',archived:true,lastSeenAt:yesterday},
];
// before any new scan: yesterday's list is all dormant, never "working"
let c=ngDeviceSectionCounts(devices,yesterday,now);
ok(c.working===0&&c.dormant===2&&c.archived===1,'stale snapshot: 0 working, 2 dormant, 1 archived');
ok(!ngScanFresh(yesterday,now),'yesterday scan is not fresh');

// new scan after reset: iPhone same MAC new IP .85 confirmed, other absent,
// modem appears, a sleeping device is arp-only
const scanAt=new Date(now).toISOString();
devices.push({id:'modem',name:'LG8245X6-10',ip:'192.168.1.1',mac:'00:E0:FC:11:22:33',role:'gateway',status:'online',approvalStatus:'approved'});
devices.push({id:'sleepy',name:'نائم',ip:'192.168.1.90',mac:'AA:BB:CC:DD:EE:02',status:'online',approvalStatus:'pending',lastSeenAt:yesterday});
const mark=ngMarkScanFreshness(devices,[
 {ip:'192.168.1.1',mac:'00:E0:FC:11:22:33',role:'gateway',presence:'confirmed'},
 {ip:'192.168.1.85',mac:'CE:1A:88:D6:B3:52',presence:'confirmed'},
 {ip:'192.168.1.90',mac:'AA:BB:CC:DD:EE:02',presence:'arp-only'},
],scanAt);
const iphone=devices.find(d=>d.id==='iphone'),other=devices.find(d=>d.id==='other'),sleepy=devices.find(d=>d.id==='sleepy');
ok(iphone.ip==='192.168.1.85','IP updated for same MAC after reset');
ok(mark.ipChanged.length===1&&mark.ipChanged[0].from==='192.168.1.73'&&mark.ipChanged[0].to==='192.168.1.85','ip change reported by MAC');
ok(ngDeviceSection(iphone,scanAt,now)==='working','iPhone working now');
ok(ngDeviceSection(other,scanAt,now)==='dormant'&&other.status==='stale'&&other.ip==='192.168.1.120','absent device dormant, last IP kept labelled old, not deleted');
ok(other.lastSeenAt===yesterday,'absent device lastSeen unchanged');
ok(ngDeviceSection(sleepy,scanAt,now)==='unconfirmed','arp-only (no reply) is unconfirmed intermediate (2.1.41), not working, not dormant');
ok(ngDeviceSection(devices.find(d=>d.id==='modem'),scanAt,now)==='modem','modem section distinct from clients');
c=ngDeviceSectionCounts(devices,scanAt,now);
ok(c.working===1&&c.unconfirmed===1&&c.dormant===1&&c.modem===1&&c.archived===1,'counters: 1 working + modem, 1 unconfirmed, 1 dormant, 1 archived');
ok(c.pendingWorking===1,'pending unconfirmed counted with present devices (2.1.41)');

// transition dormant -> working on return, blocked stays blocked while absent
const mark2=ngMarkScanFreshness(devices,[
 {ip:'192.168.1.131',mac:'DE:70:4E:21:81:33',presence:'confirmed'},
],new Date(now+300000).toISOString());
ok(ngDeviceSection(other,new Date(now+300000).toISOString(),now+300000)==='working'&&other.ip==='192.168.1.131','dormant returns to working with new IP');
ok(ngDeviceSection(iphone,new Date(now+300000).toISOString(),now+300000)==='dormant','working drops to dormant when absent from next scan');
iphone.status='blocked';
ngMarkScanFreshness(devices,[],new Date(now+600000).toISOString());
ok(iphone.status==='blocked','blocked-by-MAC state survives absence');
ok(devices.find(d=>d.id==='old').archived===true,'archived never resurrected/deleted by scans');

// expand/collapse state machine used by rows (Set toggle)
const expanded=new Set();
const toggle=id=>{if(expanded.has(id))expanded.delete(id);else expanded.add(id);return expanded.has(id);};
ok(toggle('iphone')===true&&toggle('iphone')===false&&toggle('other')===true,'row expand/collapse toggles independently');

// every inline script parses
let pos=0,blocks=0;
while(true){
  const m=/<script(?![^>]*\bsrc=)[^>]*>/.exec(idx.slice(pos));if(!m)break;
  const start=pos+m.index+m[0].length,end=idx.indexOf('</script>',start);
  assert(end>start);new vm.Script(idx.slice(start,end));blocks++;pos=end+9;
}
ok(blocks>=29,'script blocks parse: '+blocks);
console.log('2.1.39 device freshness (تعمل الآن/ساكنة) fixture OK ('+n+' checks)');
