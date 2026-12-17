// 2.1.40 / home-agent-11: Hussein's modem has TWO SSIDs plus extenders
// attached to it, and the system must discover them itself — the names
// below are fixture-only and must never be seeded in production code.
// Block/approval/identity/counters are MAC only; IP/SSID/access-point
// update when a device moves between SSIDs or modem/extender.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
const batBuf=fs.readFileSync(__dirname+'/../assistant/home-agent.bat');
const bat=batBuf.toString('utf8');
const oneBuf=fs.readFileSync(__dirname+'/../assistant/hisn-assistant.bat');
const one=oneBuf.toString('utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

// versions + proven block acceptance unchanged
ok(idx.includes("APP_VERSION='2.1.45'"),'portal 2.1.40');
ok(idx.includes('assistant/home-agent.bat?v=2.1.45'),'fresh agent download');
ok(idx.includes('assistant/modem-check.bat?v=2.1.41'),'fresh modem-check download');
ok(bat.includes("agentVersion=(FsStr 'home-agent-13')"),'agent 11 heartbeat');
ok((bat.match(/assistantVersion='home-agent-13'/g)||[]).length===2,'scan+support report agent 11');
ok(idx.includes('MIN_AGENT=13'),'block acceptance stays proven home-agent-9');
ok(batBuf.toString('binary').split('\n').every((l,i,a)=>i===a.length-1||l.endsWith('\r')),'home-agent CRLF');
ok(oneBuf.toString('binary').split('\n').every((l,i,a)=>i===a.length-1||l.endsWith('\r')),'hisn-assistant CRLF');

// fixture names are NOT seeded in production; no manual SSID input in home path
ok(!idx.includes('Zain-4G')&&!idx.includes('Zain-5G'),'SSID names not seeded in portal');
ok(!bat.includes('Zain-4G')&&!bat.includes('Zain-5G')&&!one.includes('Zain-4G'),'SSID names not seeded in agents');
const homeTab=idx.slice(idx.indexOf('id="tab-home"'),idx.indexOf('id="tab-modems"'));
ok(!/<input[^>]+(ssid|SSID)/.test(homeTab),'no manual SSID input in شبكتي وأجهزتي');
ok(idx.includes('لا حاجة لإدخال اسمها يدوياً'),'unread second SSID needs no manual entry');
ok(idx.includes('الشبكة الثانية: -- غير مقروءة بعد')||idx.includes("'-- غير مقروءة بعد"),'explicit unread second network');

// agent discovery: netsh visible + BSSID family + authenticated panel, saved cred only
ok(bat.includes('netsh wlan show networks mode=bssid'),'agent reads visible networks');
ok(bat.includes('Test-BssidFamily'),'neighbours filtered by modem BSSID family');
ok(bat.includes('Get-OptiXstarPanelNetworks')&&bat.includes('modem-panel'),'panel SSID read');
ok(bat.includes('ONLY the already-saved local credentials'),'panel uses saved credentials only');
ok(bat.includes('secondSsidUnread')&&bat.includes('ssidNetworks=@($disc.networks)'),'scan sends ssidNetworks + unread flag');
ok(bat.includes('ssid=$net.ssid;ssids='),'legacy ssid kept for compatibility');
ok(one.includes('netsh wlan show networks mode=bssid')&&one.includes('secondSsidUnread'),'one-time assistant discovers both SSIDs');
// LAN coverage honesty + extender candidates + scope audit
ok(bat.includes('gateway /24 AND this PC /24'),'LAN coverage documented in agent (2.1.41 multi-source)');
ok(bat.includes('visible-bssid-candidate')&&bat.includes('scan-hint'),'extender confidence labelled');
ok(bat.includes('Get-ExtendersFromModemPage')&&bat.includes('Get-DeviceAccessFromModemPage'),'panel extender/attachment parse');
ok(bat.includes('global-page-no-ssid-field')&&bat.includes('per-ssid-detected'),'MAC filter scope audit');
ok(bat.includes('macFilterScope=')&&bat.includes('verified by re-reading the modem list'),'block evidence carries scope + re-read proof');
ok(bat.includes('فلم ننفذ أي حظر على IP'),'agent no-MAC: no IP fallback, explicit');
ok(!/Log[^\n]*cred\.pass/.test(bat),'password never logged');

// simplification: one status, folded technical details/events, steps hide when linked
ok(idx.includes('تفاصيل تقنية (لمن يحتاجها فقط)'),'technical details folded');
ok(idx.includes('شبكتك تعمل الآن'),'one clear status');
ok(idx.includes('id="ngHomeSteps"')&&idx.includes("steps.classList.toggle('hidden',st==='linked')"),'steps hidden once linked');
ok(idx.includes('<details ${pending?'),'events folded unless pending');
ok(idx.includes('التفاصيل والحظر'),'collapsed row points to expansion');
ok(idx.includes('⚠️ حظر جهاز')&&idx.includes('نعم، احظر الجهاز')&&idx.includes('لا، إلغاء'),'block warning + clear cancel');
ok(idx.includes('نقطة الاتصال غير معروفة'),'unknown access point explicit');
ok(idx.includes('خلف موسع الشبكة'),'grouped behind extender');
ok(idx.includes('موسع شبكة: ${esc(e.name)}'),'extender node row distinct');

// ---- fixture ----
const fresh=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const dual=idx.slice(idx.indexOf('/*DUAL_SSID_START'),idx.indexOf('/*DUAL_SSID_END*/'));
const ctx={};vm.createContext(ctx);vm.runInContext(fresh+'\n'+dual,ctx);
const {ngNormSsidNetworks,ngSsidLines,ngNormExtenders,ngDeviceAccessPoint,
  ngGroupWorkingByAccessPoint,ngDedupeScanDevices,ngDeviceCurrentSsid,
  ngCanBlockDevice,ngBlockPayload,ngValidMac,ngDeviceSection,
  ngDeviceSectionCounts,ngMarkScanFreshness}=ctx;

const dn={ssid:'Zain-5G',gatewayIp:'192.168.1.1',
  ssidNetworks:[{name:'Zain-5G',band:'5 GHz',status:'connected',source:'netsh-connected'},
                {name:'Zain-4G',band:'2.4 GHz',status:'visible',source:'netsh-visible-bssid-family'}],
  secondSsidUnread:false,
  extenders:[{name:'موسع الصالة',mac:'AA:BB:CC:DD:EE:10',ssid:'Zain-4G',source:'modem-panel',confidence:'modem-panel'}]};
let norm=ngNormSsidNetworks(dn);
ok(norm.networks.length===2&&norm.secondSsidUnread===false,'two SSIDs discovered automatically');
let lines=ngSsidLines(dn);
ok(lines[0].text.includes('Zain-5G')&&lines[1].text.includes('Zain-4G'),'modem row shows both SSID names');
lines=ngSsidLines({ssid:'Zain-5G',secondSsidUnread:true});
ok(lines.length===2&&lines[1].text.startsWith('-- غير مقروءة بعد'),'unread second shown explicitly, not invented');
ok(ngNormSsidNetworks({ssid:'OnlyOne',ssidReadComplete:true,ssidNetworks:[{name:'OnlyOne',status:'configured'}]}).secondSsidUnread===false,'panel-complete single SSID is truth, not unread');

const IPHONE='CE:1A:88:D6:B3:52',EXT='AA:BB:CC:DD:EE:10';
let devices=[
 {id:'modem',name:'LG8245X6-10',ip:'192.168.1.1',mac:'00:E0:FC:11:22:33',role:'gateway',status:'online',approvalStatus:'approved'},
 {id:'ext',name:'موسع الصالة',ip:'192.168.1.2',mac:EXT,role:'extender',isExtender:true,status:'online',approvalStatus:'approved',ssid:'Zain-4G'},
 {id:'iphone',name:'iPhone',ip:'192.168.1.73',mac:IPHONE,status:'online',approvalStatus:'approved',ssid:'Zain-4G',lastKnownSsid:'Zain-4G',accessPoint:'extender',accessPointMac:EXT,accessPointName:'موسع الصالة',lastKnownAccessPoint:'extender'},
 {id:'direct',name:'تلفاز',ip:'192.168.1.40',mac:'AA:BB:CC:DD:EE:20',status:'online',approvalStatus:'approved',ssid:'Zain-5G',lastKnownSsid:'Zain-5G',accessPoint:'modem',lastKnownAccessPoint:'modem'},
 {id:'unknown-ap',name:'جهاز آخر',ip:'192.168.1.41',mac:'AA:BB:CC:DD:EE:21',status:'online',approvalStatus:'pending'},
];
const now=Date.parse('2026-12-17T17:50:00Z'),scanAt=new Date(now).toISOString();
// scan lists iPhone on BOTH SSIDs (mid-move) -> one device
const scan1=ngDedupeScanDevices([
 {ip:'192.168.1.1',mac:'00:E0:FC:11:22:33',role:'gateway',presence:'confirmed'},
 {ip:'192.168.1.2',mac:EXT,role:'extender',isExtender:true,presence:'confirmed',ssid:'Zain-4G'},
 {ip:'192.168.1.73',mac:IPHONE,presence:'confirmed',ssid:'Zain-4G',accessPointMac:EXT,accessPointName:'موسع الصالة'},
 {ip:'192.168.1.19',mac:IPHONE,presence:'arp-only',ssid:'Zain-5G'},
 {ip:'192.168.1.40',mac:'AA:BB:CC:DD:EE:20',presence:'confirmed',ssid:'Zain-5G',accessPoint:'modem'},
 {ip:'192.168.1.41',mac:'AA:BB:CC:DD:EE:21',presence:'confirmed'},
]);
ok(scan1.filter(d=>d.mac===IPHONE).length===1,'same MAC on both SSIDs deduped to one');
ok(scan1.find(d=>d.mac===IPHONE).ip==='192.168.1.73','confirmed entry wins over arp-only duplicate');
ngMarkScanFreshness(devices,scan1,scanAt);
let c=ngDeviceSectionCounts(devices,scanAt,now);
ok(c.working===3&&c.dormant===0&&c.modem===1&&c.extender===1,'counters: 3 clients + modem + extender, no double count');
const iphone=devices.find(d=>d.id==='iphone');
ok(ngDeviceCurrentSsid(iphone,'working')==='Zain-4G','iPhone current SSID from modem data');
ok(ngDeviceAccessPoint(iphone,ngNormExtenders(dn,devices)).includes('موسع الصالة'),'iPhone behind extender');
ok(ngDeviceAccessPoint(devices.find(d=>d.id==='unknown-ap'),[])==='نقطة الاتصال غير معروفة','unknown AP explicit, no guessing');
let groups=ngGroupWorkingByAccessPoint(devices.filter(d=>ngDeviceSection(d,scanAt,now)==='working'),ngNormExtenders(dn,devices));
ok(groups.some(g=>g.label.includes('خلف موسع')&&g.devices.some(d=>d.id==='iphone')),'grouped behind extender');
ok(groups.some(g=>g.label.includes('بالمودم مباشرة')&&g.devices.some(d=>d.id==='direct')),'direct group');
ok(groups.some(g=>g.label.includes('غير معروفة')&&g.devices.some(d=>d.id==='unknown-ap')),'unknown group');

// block by MAC, then move extender/Zain-4G .73 -> modem/Zain-5G .19
iphone.status='blocked';
const payload=ngBlockPayload(iphone,dn,'online');
ok(payload.mac===IPHONE&&!('ip' in payload),'block payload MAC only, no IP fallback field');
ok(payload.ssids.join(',')==='Zain-5G,Zain-4G'&&payload.extenders.length===1,'payload carries both SSIDs + extender');
const modemList=new Set([payload.mac]); // fixture modem MAC blacklist
const scan2At=new Date(now+180000).toISOString();
const mark2=ngMarkScanFreshness(devices,[
 {ip:'192.168.1.1',mac:'00:E0:FC:11:22:33',role:'gateway',presence:'confirmed'},
 {ip:'192.168.1.2',mac:EXT,role:'extender',isExtender:true,presence:'confirmed',ssid:'Zain-4G'},
 {ip:'192.168.1.19',mac:IPHONE,presence:'confirmed',ssid:'Zain-5G',accessPoint:'modem'},
 {ip:'192.168.1.40',mac:'AA:BB:CC:DD:EE:20',presence:'confirmed',ssid:'Zain-5G',accessPoint:'modem'},
],scan2At);
ok(iphone.ip==='192.168.1.19'&&iphone.ssid==='Zain-5G','move updates IP+SSID for same MAC');
ok(mark2.networkChanged.length===1&&mark2.accessPointChanged.length===1,'SSID and access-point change reported');
ok(iphone.status==='blocked'&&modemList.has(IPHONE),'block survives SSID/IP/extender move');
c=ngDeviceSectionCounts(devices,scan2At,now+180000);
ok(c.working===2&&c.dormant===1&&c.extender===1,'counters after move: no new device');
ok(ngDeviceAccessPoint(iphone,ngNormExtenders(dn,devices))==='المودم مباشرة','now direct on modem');
// unblock removes the MAC regardless of current SSID/IP
modemList.delete(ngBlockPayload(iphone,dn,'blocked').mac);
ok(!modemList.has(IPHONE),'unblock by MAC after move');

// no MAC / dormant / extender / gateway cannot block
ok(ngCanBlockDevice({name:'x',ip:'192.168.1.99'},'working').reason==='no-mac','no MAC disables block');
ok(ngCanBlockDevice({name:'x',ip:'192.168.1.99'},'working').message.includes('لن نحظره على IP'),'no-MAC explanation + next step');
ok(ngCanBlockDevice({mac:IPHONE,status:'stale'},'dormant').reason==='dormant','dormant block disabled');
ok(ngCanBlockDevice({mac:EXT,role:'extender'},'working').reason==='extender','extender not blockable');
ok(ngCanBlockDevice({mac:'00:E0:FC:11:22:33',role:'gateway'},'working').reason==='gateway','modem not blockable');
ok(ngValidMac(IPHONE)&&!ngValidMac('192.168.1.19'),'IP is not a MAC identity');
// absent device: current SSID/AP unknown, last known kept, blocked kept
ngMarkScanFreshness(devices,[],new Date(now+360000).toISOString());
ok(iphone.ssid===''&&iphone.lastKnownSsid==='Zain-5G'&&iphone.status==='blocked','absent: current unknown, last known + block kept');
ok(ngDeviceCurrentSsid(iphone,'dormant')==='غير معروفة','dormant current SSID unknown');

// every inline script parses
let pos=0,blocks=0;
while(true){
  const m=/<script(?![^>]*\bsrc=)[^>]*>/.exec(idx.slice(pos));if(!m)break;
  const start=pos+m.index+m[0].length,end=idx.indexOf('</script>',start);
  assert(end>start);new vm.Script(idx.slice(start,end));blocks++;pos=end+9;
}
ok(blocks>=29,'script blocks parse: '+blocks);
console.log('2.1.40 dual-SSID + extender + MAC-only fixture OK ('+n+' checks)');
