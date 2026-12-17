// v2.1.46 / home-agent-14: no false block proof, ever.
// Live false proof 2026-12-17 22:15, LG8245X6-10 V500R022C10SPC200
// (Zain): modem panel index.asp shows the iPhone Online on SSID5 for
// 1h27 with an «Add to Blacklist» button (not listed); the portal
// said the modem list was unreadable in the last scan, yet the card
// said «يعمل الآن» AND «محظور مثبت بقائمة المودم — 10:12:23 م» and
// «اكتشفه المساعد • محظور مثبت بقائمة المودم». Hussein: «لم يحظر الجهاز».
// Fixture MAC/IP are the reported device's, test-only, never seeded.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
const bat=fs.readFileSync(__dirname+'/../assistant/home-agent.bat','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

ok(idx.includes("APP_VERSION='2.1.48'"),'portal 2.1.47');
ok(bat.includes("agentVersion=(FsStr 'home-agent-16')"),'agent home-agent-16');
ok(idx.includes('assistant/home-agent.bat?v=2.1.48'),'agent download v2.1.47');
ok(idx.includes('MIN_AGENT=16'),'block acceptance requires home-agent-15');
ok(!bat.includes('CE:1A:88:D6:B3:52'),'phone MAC not seeded in agent');
ok(!bat.includes('Zain-5G')&&!bat.includes('Zain-4G'),'SSIDs not seeded in agent');
// Root-cause guards:
ok(!idx.includes('confMs>provenMs+60000'),'60s grace that never expired is gone');
ok(idx.includes('ngBlockProofTriple'),'triple proof gate exists');
ok(bat.includes('GetLanUserDevInfo.asp')&&bat.includes('getuserdevinfo.asp'),
  'POST user-device endpoints behind index.asp are read');
ok(bat.includes('WlanBasic5G.asp'),'WLAN basic 5G page read for SSID pairing');
ok(bat.includes('Get-SsidIndexMapFromModemPage')&&bat.includes('WLANConfiguration'),
  'SSID index->name only from explicit WLAN pairing');
ok(bat.includes('Add\\s+to\\s+Blacklist')||bat.includes('Add to Blacklist'),
  'panel blacklist button state parsed');
ok(bat.includes('blockProof=v1')&&bat.includes("'ssid'+$num+'List='")
  &&bat.includes("'ssid'+$num+'NoReply='")&&bat.includes('comprehensive=1'),
  'agent emits per-SSID triple proof legs (v2.1.48)');
ok(bat.includes("panelDiag.error -ne 'panel-backoff'"),
  'stale backoff panel data is unreadable, never proof');

const fresh=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),
  idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const dual=idx.slice(idx.indexOf('/*DUAL_SSID_START'),
  idx.indexOf('/*DUAL_SSID_END*/'));
const block=idx.slice(idx.indexOf('/*BLOCK_STATE_START'),
  idx.indexOf('/*BLOCK_STATE_END*/'));
const ctx={};vm.createContext(ctx);
vm.runInContext(fresh+'\n'+dual+'\n'+block,ctx);
const {ngDeviceSection,ngBlockView,ngApplyBlockResult,ngReconcileMacFilter,
  ngSweepBlockStates,ngParseBlockProof,ngBlockProofTriple,ngDeviceSsidText}=ctx;

const SCAN='2026-12-17T22:14:00+03:00';
const NOW=Date.parse('2026-12-17T22:15:00+03:00');
const TRIPLE={listReadable:true,inList:true,filterEnabled:true,
  clientAbsent:true,noReply:true,checkedAt:SCAN};
const FILTER_OK={readable:true,enabled:true,mode:'0',
  scope:'global-page-no-ssid-field',checkedAt:SCAN,
  entries:[{mac:'CE:1A:88:D6:B3:52'}]};
const CLIENTS_ONLINE={readable:true,clients:[{mac:'CE:1A:88:D6:B3:52',
  ip:'192.168.1.19',ssidIndex:'SSID5',online:true,duration:'1h 27m',
  blacklist:'not-listed'}]};

// --- Literal screenshot: Online + Add to Blacklist + list unreadable ---
const iphone={id:'iphone',name:'iPhone',mac:'CE:1A:88:D6:B3:52',
  ip:'192.168.1.19',presence:'arp-only',seenInLastScan:true,
  scanSources:['arp','neighbor'],scanCount:20,approvalStatus:'approved',
  status:'blocked',ssidIndex:'SSID5',panelOnline:'online',
  panelBlacklist:'not-listed',
  lastSeenAt:SCAN,lastConfirmedAt:'2026-12-17T22:05:00+03:00',
  blockState:{state:'proven',action:'block',cmdId:'c-old',
    provenAt:'2026-12-17T22:12:23+03:00',
    evidence:'أعدنا قراءة قائمة فلترة MAC فوجدنا الجهاز مدرجاً',
    scope:'global-page-no-ssid-field'}};
ok(ngDeviceSection(iphone,SCAN,NOW)==='working',
  'screenshot iPhone working now (cache-repeated)');
let view=ngBlockView(iphone,[],NOW,'working');
ok(view.state==='coverage-failed','working defeats stored proof immediately');
ok(view.label.includes('مدرج في قائمة حظر المودم لكنه يعمل الآن'),
  'label listed-but-working: '+view.label);
ok(!view.label.includes('محظور مثبت'),'never proven while working');
// Unreadable list invalidates, never leaves proven standing.
let outcome=ngReconcileMacFilter(iphone,
  {readable:false,enabled:false,mode:'',entries:[],checkedAt:SCAN,error:'panel-backoff'},
  SCAN,'working',[],{readable:false,clients:[]});
ok(outcome==='coverage'&&iphone.blockState.state==='coverage-failed'
  &&iphone.status!=='blocked','unreadable list + working = coverage, not proven');
ok(iphone.blockState.reason.includes('غير مقروءة'),'reason names unreadable list');
ok(iphone.blockState.reason.includes('إلغاء الحظر'),'reverse path named');
// Readable list, MAC in it, but client Online + Add to Blacklist.
const iphone2={...iphone,status:'blocked',
  blockState:{state:'proven',provenAt:'2026-12-17T22:12:23+03:00',proof:TRIPLE}};
outcome=ngReconcileMacFilter(iphone2,FILTER_OK,SCAN,'working',[],CLIENTS_ONLINE);
ok(outcome==='coverage'&&iphone2.blockState.state==='coverage-failed',
  'listed but Online in modem clients = coverage failure');
ok(iphone2.blockState.reason.includes('Add to Blacklist'),
  'panel blacklist contradiction named');
// SSID5 shown as-is with reason, name never guessed.
ok(ngDeviceSsidText(iphone,'working',null).startsWith('SSID5'),
  'SSID5 shown as-is when name unread');
ok(ngDeviceSsidText(iphone,'working',null).includes('لا نخمّنه'),
  'no-guess reason shown');

// --- True proof: list has MAC + absent from clients + no reply ---
const gone={id:'g',name:'Gone',mac:'CE:1A:88:D6:B3:52',status:'stale',
  presence:'absent',seenInLastScan:false,
  blockState:{state:'unproven',inList:true}};
outcome=ngReconcileMacFilter(gone,FILTER_OK,SCAN,'dormant',[],
  {readable:true,clients:[{mac:'AA:BB:CC:00:00:01',online:true}]});
ok(outcome==='proven'&&gone.blockState.state==='proven'
  &&gone.status==='blocked','triple proof proves');
ok(ngBlockProofTriple(gone.blockState.proof),'stored proof is triple');
view=ngBlockView(gone,[],NOW,'dormant');
ok(view.state==='proven'&&view.label.includes('محظور مثبت')&&view.label.includes('الشمول غير مثبت'),
  'proven label only with triple + dormant');
// Same but client list unreadable -> unproven, never proven.
const gone2={...gone,status:'stale',blockState:{state:'unproven',inList:true}};
outcome=ngReconcileMacFilter(gone2,FILTER_OK,SCAN,'dormant',[],
  {readable:false,clients:[]});
ok(outcome==='unproven'&&gone2.blockState.state==='unproven'
  &&gone2.status!=='blocked','client list unreadable = unproven');
ok(gone2.blockState.reason.includes('قائمة عملاء المودم غير مقروءة'),
  'missing leg named');
// Same but device unconfirmed (cache sighting) -> unproven.
const gone3={...gone,status:'unconfirmed',presence:'arp-only',
  seenInLastScan:true,blockState:{state:'unproven',inList:true}};
outcome=ngReconcileMacFilter(gone3,FILTER_OK,SCAN,'unconfirmed',[],
  {readable:true,clients:[]});
ok(outcome==='unproven','cache sighting defeats no-reply leg');
// Stale list read invalidates old proof.
const stale={...gone,status:'blocked',
  blockState:{state:'proven',provenAt:SCAN,proof:TRIPLE}};
outcome=ngReconcileMacFilter(stale,
  {...FILTER_OK,checkedAt:'2026-12-17T21:50:00+03:00'},SCAN,'dormant',[],
  {readable:true,clients:[]});
ok(outcome==='invalidated'&&stale.blockState.state==='unproven'
  &&stale.status!=='blocked','stale proof invalidated on failed re-read');
// Old proof without triple, dormant: unproven on view + sweep persists.
const old={id:'o',name:'Old',mac:'AA:BB:CC:00:00:77',status:'blocked',
  presence:'absent',seenInLastScan:false,
  blockState:{state:'proven',provenAt:'2026-12-17T22:12:23+03:00',
    evidence:'write succeeded'}};
view=ngBlockView(old,[],NOW,'dormant');
ok(view.state==='unproven','incomplete old proof is unproven');
let sw=ngSweepBlockStates([old],[],NOW,()=>'dormant');
ok(old.blockState.state==='unproven'&&old.status!=='blocked'
  &&sw.audit.length===1&&sw.audit[0].proofInvalidated,
  'sweep invalidates old proof with audit kept');
// Proven then appears working: sweep flips to coverage with audit.
const back={id:'b',name:'Back',mac:'AA:BB:CC:00:00:78',status:'blocked',
  presence:'confirmed',seenInLastScan:true,lastSeenAt:SCAN,
  lastConfirmedAt:SCAN,scanSources:['ping'],scanCount:3,
  blockState:{state:'proven',provenAt:SCAN,proof:TRIPLE}};
sw=ngSweepBlockStates([back],[],NOW,d=>ngDeviceSection(d,SCAN,NOW));
ok(back.blockState.state==='coverage-failed'&&back.status==='online'
  &&sw.audit.length===1&&sw.audit[0].coverageFailed,
  'proven-then-working flips to coverage, audit kept');

// --- Command results: write success alone never proves ---
const dev={id:'d',name:'D',mac:'AA:BB:CC:00:00:80',status:'online',
  presence:'confirmed',seenInLastScan:true,lastSeenAt:SCAN,
  lastConfirmedAt:SCAN,blockState:{state:'pending',action:'block',cmdId:'c1'}};
const writeOnly={id:'c1',type:'block_device',status:'succeeded',
  payload:{mac:dev.mac},finishedAt:SCAN,
  evidence:'أعدنا قراءة قائمة فلترة MAC فوجدنا الجهاز مدرجاً. macFilterScope=global-page-no-ssid-field'};
ngApplyBlockResult(dev,writeOnly,NOW,'working');
ok(dev.blockState.state==='coverage-failed'&&dev.status!=='blocked',
  'write success + working = coverage, not proven');
const dev2={...dev,id:'d2',mac:'AA:BB:CC:00:00:81',status:'stale',
  presence:'absent',seenInLastScan:false,
  blockState:{state:'pending',action:'block',cmdId:'c2'}};
ngApplyBlockResult(dev2,{...writeOnly,id:'c2'},NOW,'dormant');
ok(dev2.blockState.state==='unproven','write success alone = unproven');
const dev3={...dev2,id:'d3',mac:'AA:BB:CC:00:00:82',
  blockState:{state:'pending',action:'block',cmdId:'c3'}};
const tripleCmd={id:'c3',type:'block_device',status:'succeeded',
  payload:{mac:dev3.mac},finishedAt:SCAN,
  evidence:'إثبات مكتمل. blockProof=v1;list=readable;inList=1;filterEnabled=1;clientAbsent=1;noReply=1;checkedAt='+SCAN};
ngApplyBlockResult(dev3,tripleCmd,NOW,'dormant');
ok(dev3.blockState.state==='proven'&&dev3.status==='blocked',
  'triple marker + dormant = proven');
ok(ngBlockProofTriple(ngParseBlockProof(tripleCmd.evidence)),
  'marker parses to triple');
// Failed command with listed-but-online marker = coverage + reverse.
const dev4={...dev,id:'d4',mac:'AA:BB:CC:00:00:83',
  blockState:{state:'pending',action:'block',cmdId:'c4'}};
ngApplyBlockResult(dev4,{id:'c4',type:'block_device',status:'failed',
  payload:{mac:dev4.mac},finishedAt:SCAN,
  result:'الجهاز مدرج لكنه ما زال يعمل الآن على SSID5',
  evidence:'blockProof=v1;list=readable;inList=1;filterEnabled=1;clientOnline=1;replies=1;blacklist=not-listed;checkedAt='+SCAN},
  NOW,'working');
ok(dev4.blockState.state==='coverage-failed'&&dev4.blockState.inList===true,
  'listed-but-online failure = coverage with entry kept for reverse');
// Unblock needs re-read absence marker.
const dev5={...dev3,id:'d5',mac:'AA:BB:CC:00:00:84',
  blockState:{state:'pending',action:'unblock',cmdId:'c5'}};
ngApplyBlockResult(dev5,{id:'c5',type:'unblock_device',status:'succeeded',
  payload:{mac:dev5.mac},finishedAt:SCAN,evidence:'done'},NOW,'dormant');
ok(dev5.blockState.state==='unproven','unblock write success alone unproven');
ngApplyBlockResult(dev5,{id:'c6',type:'unblock_device',status:'succeeded',
  payload:{mac:dev5.mac},finishedAt:SCAN,
  evidence:'unblockProof=v1;list=readable;inList=0;checkedAt='+SCAN},NOW,'working');
ok(dev5.blockState.state==='none'&&dev5.status==='online',
  'unblock re-read absence clears');
// Not in list at all closes with blacklist evidence.
const notListed={id:'nl',name:'NL',mac:'CE:1A:88:D6:B3:52',status:'blocked',
  presence:'confirmed',seenInLastScan:true,
  blockState:{state:'coverage-failed',inList:true}};
outcome=ngReconcileMacFilter(notListed,
  {...FILTER_OK,entries:[]},SCAN,'working',[],CLIENTS_ONLINE);
ok(outcome==='closed'&&notListed.blockState.state==='failed'
  &&notListed.blockState.reason.includes('Add to Blacklist'),
  'absent from filter + Add to Blacklist closes honestly');

// Agent fixture strings: polling, no rollback on verdict, reverse kept.
ok(bat.includes('Get-OptiXstarPanelClients'),'agent reads panel clients');
ok(bat.includes('Test-DeviceReply'),'agent tests real reply');
ok(bat.includes('Invoke-WifiFilterRollback')&&bat.includes('rollback='),
  'rollback before proof, explicit marker (v2.1.48)');
ok(bat.includes('panelClientsReadable'),'scan carries client-list readability');
ok(!/Log[^\n]*\$cred\.pass/.test(bat),'no password in agent log lines');

console.log('v2.1.46 block-proof fixture OK ('+n+' checks)');
