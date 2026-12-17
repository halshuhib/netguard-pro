// 2.1.41 / home-agent-12: live report "لم يجد جهازي المتصل على Zain-5G".
// Fixture names/IPs/MACs below are test-only, never seeded in production.
// Evidence: autoscan devices=8, portal working 6 + modem, dormant 3,
// iPhone lastSeen fresh but dormant (ARP-only), panel read ssids=0
// every ~28s, model LG8245X6 without -10.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
const batBuf=fs.readFileSync(__dirname+'/../assistant/home-agent.bat');
const bat=batBuf.toString('utf8');
const one=fs.readFileSync(__dirname+'/../assistant/hisn-assistant.bat','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

// versions; block acceptance unchanged (proven home-agent-9)
ok(idx.includes("APP_VERSION='2.1.46'"),'portal 2.1.44 (podcast in-page Spotify + honest presence, agent unchanged)');
ok(idx.includes('assistant/home-agent.bat?v=2.1.46'),'fresh agent download');
ok(bat.includes("agentVersion=(FsStr 'home-agent-14')"),'agent 12 heartbeat');
ok((bat.match(/assistantVersion='home-agent-14'/g)||[]).length===2,'scan+support agent 12');
ok(idx.includes('MIN_AGENT=14'),'block acceptance stays home-agent-9');
ok(one.includes('assistantVersion="2.1.41"'),'one-time assistant 2.1.41');
ok(batBuf.toString('binary').split('\n').every((l,i,a)=>i===a.length-1||l.endsWith('\r')),'CRLF');
ok(!idx.includes('Zain-4G')&&!bat.includes('Zain-5G')&&!one.includes('Zain-5G'),'SSID names not seeded');
ok(!bat.includes('CE:1A:88:D6:B3:52')&&!idx.includes('CE:1A:88:D6:B3:52'),'phone MAC not seeded');

// agent multi-source: ping both /24, neighbor as source, arp, panel devices
ok(bat.includes('multi-source discovery'),'agent documents multi-source');
ok(bat.includes("foreach($cand in @($net.gateway,$net.myIp))"),'sweeps gateway and PC subnets');
ok(bat.includes("'neighbor' $conf"),'neighbor cache is a source');
ok(bat.includes('Get-DevicesFromModemPage'),'panel device list parsed');
ok(bat.includes("'modem-panel' $false"),'panel-only devices added, not just annotated');
ok(bat.includes('Targeted second ping'),'sleepy device retry');
ok(bat.includes('Private/locally')||bat.includes('private Wi-Fi'),'private MAC kept');
ok(!/Log[^\n]*cred\.pass/.test(bat),'password never logged');
ok(bat.includes('scan diag at='),'safe scan diagnostic log');
ok(bat.includes('knownMissing=')&&bat.includes('known ip='),'known MAC/IP presence logged');
ok(bat.includes('panel devices backoff'),'panel backoff');
ok(bat.includes('3*[Math]::Pow(2'),'backoff 3-6-12-24 cap');
ok(bat.includes('DoneCmdIds'),'command never re-executed (28s panel loop root cause)');
ok(idx.includes('Prune commands no longer pending'),'portal prunes mirrored commands');
ok(bat.includes("'/html/bbsp/userdevinfo/userdevinfo.asp'"),'userdevinfo path tried');
ok(bat.includes('status=')&&bat.includes('len=')&&bat.includes('reason='),'per-page status/length/reason diag');
ok(bat.includes('Get-OptiXstarModel'),'model suffix normalization');
ok(bat.includes('x2d'),'encoded suffix decoded');
ok(idx.includes('Never downgrade a fuller known model'),'portal keeps LG8245X6-10');
ok(one.includes('Get-NetNeighbor')&&one.includes("'arp-only'"),'one-time assistant multi-source + presence');

// portal pure functions
const fresh=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const dual=idx.slice(idx.indexOf('/*DUAL_SSID_START'),idx.indexOf('/*DUAL_SSID_END*/'));
const ctx={};vm.createContext(ctx);vm.runInContext(fresh+'\n'+dual,ctx);
const {ngDeviceSection,ngDeviceSectionCounts,ngMarkScanFreshness,ngDedupeScanDevices,
  ngCanBlockDevice,ngScanDiagWarning,ngScanDiagLines}=ctx;
const NOW=Date.parse('2026-12-17T21:07:08+03:00');
const SCAN=new Date(NOW).toISOString();
const IPHONE='CE:1A:88:D6:B3:52';

// Scenario: PC on first SSID, iPhone on second at .19 (was .73),
// extender + device behind it; ARP misses iPhone, modem list finds it.
let known=[
 {id:'gw',mac:'AA:BB:CC:00:00:01',ip:'192.168.1.1',role:'gateway',presence:'confirmed',seenInLastScan:true,lastSeenAt:SCAN},
 {id:'pc',mac:'AA:BB:CC:00:00:02',ip:'192.168.1.10',role:'this-pc',presence:'confirmed',seenInLastScan:true,lastSeenAt:SCAN},
 {id:'iphone',mac:IPHONE,ip:'192.168.1.73',presence:'absent',seenInLastScan:false,lastSeenAt:'2026-12-16T19:01:00Z',lastKnownSsid:'Zain-4G'},
 {id:'behind',mac:'AA:BB:CC:00:00:03',ip:'192.168.1.54',presence:'absent',seenInLastScan:false},
 {id:'old1',mac:'AA:BB:CC:00:00:30',ip:'192.168.1.30',presence:'absent',seenInLastScan:false},
 {id:'old2',mac:'AA:BB:CC:00:00:08',ip:'192.168.1.8',presence:'absent',seenInLastScan:false},
];
let scanDevs=[
 {mac:'AA:BB:CC:00:00:01',ip:'192.168.1.1',role:'gateway',presence:'confirmed',sources:['ping','neighbor']},
 {mac:'AA:BB:CC:00:00:02',ip:'192.168.1.10',role:'this-pc',presence:'confirmed',sources:['neighbor']},
 {mac:IPHONE,ip:'192.168.1.19',presence:'modem-panel',sources:['modem-panel'],ssid:'Zain-5G'},
 {mac:'AA:BB:CC:00:00:03',ip:'192.168.1.54',presence:'confirmed',sources:['arp','modem-panel'],ssid:'Zain-4G',accessPoint:'extender',accessPointMac:'AA:BB:CC:DD:EE:10',accessPointName:'موسع الصالة'},
];
let out=ngMarkScanFreshness(known,scanDevs,SCAN,{panel:{attempted:true,ok:true}});
let iphone=known.find(d=>d.id==='iphone');
ok(iphone.ip==='192.168.1.19','IP .73 -> .19 same MAC');
ok(iphone.ssid==='Zain-5G','shown on correct second SSID');
ok(ngDeviceSection(iphone,SCAN,NOW)==='working','panel-found iPhone working now');
ok(out.ipChanged.some(x=>x.mac===IPHONE&&x.from==='192.168.1.73'&&x.to==='192.168.1.19'),'ip change recorded');
ok(known.filter(d=>d.mac===IPHONE).length===1,'no duplicate');
ok(ngDeviceSection(known.find(d=>d.id==='behind'),SCAN,NOW)==='working','behind extender working');
ok(known.find(d=>d.id==='behind').accessPointMac==='AA:BB:CC:DD:EE:10','extender attachment kept');

// Reverse: panel fails, ARP/neighbor finds iPhone confirmed.
known.find(d=>d.id==='iphone').presence='absent';
out=ngMarkScanFreshness(known,[{mac:IPHONE,ip:'192.168.1.19',presence:'confirmed',sources:['neighbor','arp'],ssid:''}],SCAN,
  {panel:{attempted:true,ok:false,error:'userdevinfo-unread'}});
ok(ngDeviceSection(iphone,SCAN,NOW)==='working','ARP-found iPhone working when panel fails');
ok(known.find(d=>d.id==='old1').presence==='absent-unverified','partial scan: absent is unverified, not definitive');
ok(ngScanDiagWarning({panel:{attempted:true,ok:false,error:'userdevinfo-unread',nextStep:'خطوة'}}).includes('غير مقروءة'),'explicit panel-failure diagnosis');
ok(ngScanDiagWarning({panel:{attempted:true,ok:true},lanOk:true})==='','no warning when all sources ok');
ok(ngScanDiagWarning({panel:{attempted:false,error:'no-saved-credentials'}}).includes('غير محفوظة'),'no-credentials diagnosis');

// Live counts: scan 8 = gateway + 6 working clients + iPhone ARP-only;
// dormant 3 includes iPhone before fix. Now iPhone is unconfirmed.
let live=[{mac:'AA:00:00:00:00:01',role:'gateway',presence:'confirmed',seenInLastScan:true}];
for(let i=0;i<6;i++)live.push({mac:'AA:00:00:00:01:0'+i,presence:'confirmed',seenInLastScan:true,approvalStatus:'approved'});
live.push({mac:IPHONE,ip:'192.168.1.19',presence:'arp-only',seenInLastScan:true,lastSeenAt:SCAN,approvalStatus:'approved'});
live.push({mac:'AA:00:00:00:00:30',presence:'absent',seenInLastScan:false});
live.push({mac:'AA:00:00:00:00:08',presence:'absent',seenInLastScan:false});
let counts=ngDeviceSectionCounts(live,SCAN,NOW);
ok(counts.working===6&&counts.unconfirmed===1&&counts.dormant===2&&counts.modem===1,
  'autoscan 8 reconciles: 6 working + modem + 1 unconfirmed; dormant 2');
ok(ngDeviceSection(live[7],SCAN,NOW)==='unconfirmed','fresh ARP-only iPhone is unconfirmed, not dormant');
ok(ngCanBlockDevice(live[7],'unconfirmed').ok===true,'fresh MAC unconfirmed can block by MAC');
ok(ngCanBlockDevice(live[8],'dormant').ok===false,'dormant block still disabled with reason');
ok(idx.includes('ظاهرة في الشبكة دون رد'),'honest unconfirmed label in UI');

// Private MAC changed on .19: new working device, no false merge with old.
let deduped=ngDedupeScanDevices([
 {mac:IPHONE,ip:'192.168.1.73',presence:'arp-only',sources:['arp']},
 {mac:'DE:AD:BE:EF:00:19',ip:'192.168.1.19',presence:'confirmed',sources:['neighbor'],ssid:'Zain-5G'},
 {mac:'DE:AD:BE:EF:00:19',ip:'192.168.1.19',presence:'modem-panel',sources:['modem-panel'],ssid:'Zain-5G'},
]);
ok(deduped.length===2,'changed private MAC is separate device, not merged');
let newDev=deduped.find(d=>d.mac==='DE:AD:BE:EF:00:19');
ok(newDev.presence==='confirmed'&&newDev.sources.includes('modem-panel')&&newDev.sources.includes('neighbor'),
  'sources merged by MAC, confirmed wins');
let marked=[{id:'old',mac:IPHONE,ip:'192.168.1.73',presence:'absent',seenInLastScan:false}];
ngMarkScanFreshness(marked,deduped.filter(d=>d.mac!=='DE:AD:BE:EF:00:19'),SCAN,null);
ok(marked[0].ip==='192.168.1.73','old identity not overwritten by new MAC at .19');

// Diag lines carry counts/pages, no secrets
let lines=ngScanDiagLines({pcIp:'192.168.1.10',pcSsid:'Zain-4G',gatewayIp:'192.168.1.1',prefixLength:24,
 subnets:['192.168.1.0/24'],pingAlive:7,pingTried:254,neighborCount:8,neighborReachable:6,arpCount:8,
 panel:{attempted:true,ok:false,error:'userdevinfo-unread',deviceCount:0,
   pages:[{path:'/html/bbsp/userdevinfo/userdevinfo.asp',status:200,length:1234,devices:0,reason:'userdevinfo-no-mac-ip-records'}]},
 mergedCount:8,confirmedCount:6,panelCount:0,arpOnlyCount:1,knownTotal:3,knownFound:2,knownMissing:[IPHONE]});
let allLines=lines.map(l=>l.label+': '+l.text).join('\n');
ok(allLines.includes('userdevinfo')&&allLines.includes('طول 1234'),'diag shows page path/status/length');
ok(allLines.includes(IPHONE),'diag shows known missing MAC only');
ok(!/password|كلمة مرور المودم المحفوظة هي/i.test(allLines),'no secret in diag');

// Empty scan guard in mergeScan
ok(idx.includes('scanIncomplete')&&idx.includes('أبقينا بيانات آخر مسح سليم'),'empty scan does not brand dormant');

console.log('2.1.41 device discovery (multi-source/panel/backoff/unconfirmed) fixture OK ('+n+' checks)');
