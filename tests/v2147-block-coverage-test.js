// v2.1.47 / home-agent-15: listed-but-working on SSID5 is explicit
// coverage failure, never unknown, never raw marker to the client.
// Live 2026-12-17 22:34, LG8245X6-10 V500R022C10SPC200: event
// «حظر جهاز — لم يُنفَّذ» 10:32:54م said «انتهى دون تنفيذ على
// المودم. شغّل مساعد المنزل... الدليل: blockProof=v1;list=readable;
// inList=1;filterEnabled=1;checkedAt=2026-12-17T19:33:39Z;
// clientAbsent=unknown;noReply=unknown» while Hussein confirmed:
// internet works, iPhone Online in the modem panel on SSID5,
// IP 192.168.1.19, Add to Blacklist was shown before listing.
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
// Agent: positional USERDevice, MAC-bound reply, precise legs.
ok(bat.includes('Get-UserDeviceFields')&&bat.includes("$parts[3]")&&bat.includes("$parts[6]"),
  'USERDevice PortID/Status read positionally');
ok(bat.includes("new\\s+USERDevice\\("),'USERDevice records split on constructor');
ok(bat.includes('Test-DeviceReplyMac')&&bat.includes('Get-NeighborMacForIp')
  &&bat.includes('ip-now-other-mac')&&bat.includes('reply-unbound-to-mac'),
  'reply test bound to MAC via neighbor table');
ok(bat.includes('clientsReadable=')&&bat.includes("'ssid'+$num+'Absent='")
  &&bat.includes("'ssid'+$num+'Online='")&&bat.includes('listed-but-working-or-unproven'),
  'marker carries per-SSID legs + reason code');
ok(!/throw \([^)]*clientAbsent=unknown;noReply=unknown/.test(bat),
  'OptiXstar verdict never hardcodes unknown/unknown');
ok(bat.includes('no-userdevice-records')&&bat.includes('panel clients read readable='),
  'client-list readability diagnosed per page');
// Portal: no raw marker surface, no futile same-path retry.
ok(idx.includes('ngEvidenceTextAr')&&idx.includes('ngStripProofRaw'),
  'proof translated, raw stripped');
ok(!idx.includes("c.evidence?' الدليل: '+ngEsc(c.evidence)"),'events never show raw evidence');
ok(!idx.includes('↻ إعادة تنفيذ الحظر</button>\n                   <button type="button" data-toggle-dev="${esc(d.id)}" data-force-unblock="1"'),
  'coverage state has no same-path re-block button');
ok(idx.includes('حظر لكل SSID')&&idx.includes('الفلتر العام'),
  'coverage now offers per-SSID path, global filter rejected');
ok(!/Log[^\n]*\$cred\.pass/.test(bat),'no password in agent log lines');

const fresh=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),
  idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const dual=idx.slice(idx.indexOf('/*DUAL_SSID_START'),
  idx.indexOf('/*DUAL_SSID_END*/'));
const block=idx.slice(idx.indexOf('/*BLOCK_STATE_START'),
  idx.indexOf('/*BLOCK_STATE_END*/'));
const events=idx.slice(idx.indexOf('function ngCmdState(c){'),
  idx.indexOf('function ngPendingCmdForDevice'));
const ctx={};vm.createContext(ctx);
vm.runInContext(fresh+'\n'+dual+'\n'+block+'\n'+events,ctx);
const {ngBlockView,ngApplyBlockResult,ngReconcileMacFilter,ngParseBlockProof,
  ngProofTextAr,ngEvidenceTextAr,ngStripProofRaw,ngCmdState}=ctx;

const SCAN='2026-12-17T22:33:39+03:00';
const NOW=Date.parse('2026-12-17T22:34:00+03:00');
const MAC='CE:1A:88:D6:B3:52';
// Literal screenshot evidence.
const SHOT_EV='blockProof=v1;list=readable;inList=1;filterEnabled=1;checkedAt=2026-12-17T19:33:39Z;clientAbsent=unknown;noReply=unknown';
let proof=ngParseBlockProof(SHOT_EV);
ok(proof.inList&&proof.filterEnabled&&proof.clientAbsentUnknown&&proof.noReplyUnknown,
  'screenshot marker parses tri-state');
let txt=ngProofTextAr(proof);
ok(txt.includes('أُدرج في قائمة الحظر والفلترة مفعلة، لكن لم نتحقق من غيابه من عملاء المودم')
  &&txt.includes('عدم رده'),'screenshot translated precisely: '+txt);
ok(!txt.includes('blockProof')&&!ngEvidenceTextAr(SHOT_EV).includes('blockProof'),
  'no raw marker in translated evidence');
let st=ngCmdState({type:'block_device',status:'failed',evidence:SHOT_EV,
  result:'وصل الأمر إلى مساعد المنزل وهو يعمل، لكن الحظر لم يُثبت على المودم.'});
ok(st.label.includes('غير مؤكد'),'screenshot event = unproven, not generic failed');
ok(!st.explain.includes('شغّل مساعد المنزل'),'agent ran: no start-agent text');
ok(!st.explain.includes('blockProof')&&!st.explain.includes('unknown'),
  'event explain has no raw marker');
ok(st.explain.includes('إعادة التحقق')&&st.explain.includes('إلغاء الحظر'),
  'event names re-verify + unblock buttons');
// Applied to device: unproven, inList kept for reverse button.
const dev={id:'iphone',name:'iPhone',mac:MAC,ip:'192.168.1.19',status:'online',
  presence:'confirmed',seenInLastScan:true,ssidIndex:'SSID5',panelOnline:'online',
  blockState:{state:'pending',action:'block',cmdId:'c-shot'}};
ngApplyBlockResult(dev,{id:'c-shot',type:'block_device',status:'failed',
  payload:{mac:MAC},finishedAt:SCAN,evidence:SHOT_EV,
  result:'أُدرج الجهاز في قائمة فلترة MAC في المودم، لكن إثبات الحظر ناقص.'},
  NOW,'working');
ok(dev.blockState.state==='coverage-failed',
  'working device + listed = coverage, not unknown: '+dev.blockState.state);
let view=ngBlockView(dev,[],NOW,'working');
ok(view.label.includes('مدرج في قائمة حظر المودم لكنه يعمل الآن'),
  'coverage label: '+view.label);
ok(view.reason.includes('معروف غير مدعوم للفصل')&&view.reason.includes('غير مثبت شاملاً')&&view.reason.includes('إلغاء الحظر')
  &&view.reason.includes('إعادة التحقق'),'coverage reason honest + buttons');
ok(!view.reason.includes('blockProof'),'coverage reason no raw marker');

// Hussein update: inList + filter + Online SSID5 + internet works.
const ONLINE_EV='blockProof=v1;list=readable;inList=1;filterEnabled=1;checkedAt=2026-12-17T19:33:39Z;clientsReadable=1;clientPresent=1;clientOnline=1;clientAbsent=0;replies=unknown;noReply=unknown;ssidIndex=SSID5;reason=listed-but-working';
proof=ngParseBlockProof(ONLINE_EV);
ok(proof.clientOnline&&proof.ssidIndex==='SSID5'&&proof.clientsReadable,
  'online SSID5 legs parse');
txt=ngProofTextAr(proof);
ok(txt.includes('يعمل الآن على SSID5')&&txt.includes('Online'),'online translated: '+txt);
st=ngCmdState({type:'block_device',status:'failed',evidence:ONLINE_EV,result:''});
ok(st.label.includes('مدرج لكنه يعمل')&&st.explain.includes('SSID5')
  &&(st.explain.includes('غير مدعوم')||st.explain.includes('غير مثبت')),'event = listed-but-working SSID5');
ok(!st.explain.includes('blockProof')&&!st.explain.includes('شغّل مساعد المنزل'),
  'online event clean');
const dev2={...dev,id:'iphone2',blockState:{state:'pending',action:'block',cmdId:'c2'}};
ngApplyBlockResult(dev2,{id:'c2',type:'block_device',status:'failed',
  payload:{mac:MAC},finishedAt:SCAN,evidence:ONLINE_EV,result:'مدرج لكنه يعمل'},
  NOW,'working');
ok(dev2.blockState.state==='coverage-failed'&&dev2.blockState.ssidIndex==='SSID5'
  &&dev2.blockState.inList===true,'coverage stored with SSID5 + entry kept');
view=ngBlockView(dev2,[],NOW,'working');
ok(view.label.includes('على SSID5'),'view label names SSID5: '+view.label);

// Branches: absent+no-reply=proven; replies=coverage;
// clients unreadable / present-status-unknown = precise unproven.
const FILTER_OK={readable:true,enabled:true,mode:'0',
  scope:'global-page-no-ssid-field',checkedAt:SCAN,entries:[{mac:MAC}]};
const gone={id:'g',name:'Gone',mac:MAC,status:'stale',presence:'absent',
  seenInLastScan:false,blockState:{state:'unproven',inList:true}};
let outcome=ngReconcileMacFilter(gone,FILTER_OK,SCAN,'dormant',[],
  {readable:true,clients:[{mac:'AA:BB:CC:00:00:01',online:true,ssidIndex:'SSID1'}]});
ok(outcome==='proven'&&gone.blockState.state==='proven','absent+no-reply = proven');
const presentUnknown={id:'pu',name:'PU',mac:MAC,status:'stale',presence:'absent',
  seenInLastScan:false,blockState:{state:'unproven',inList:true}};
outcome=ngReconcileMacFilter(presentUnknown,FILTER_OK,SCAN,'dormant',[],
  {readable:true,clients:[{mac:MAC,ip:'192.168.1.19',online:null,ssidIndex:'SSID5'}]});
ok(outcome==='unproven'&&presentUnknown.blockState.reason.includes('Online/Offline لم تُقرأ')
  &&presentUnknown.blockState.reason.includes('SSID5'),
  'present status-unknown precise: '+presentUnknown.blockState.reason);
const unread={id:'u',name:'U',mac:MAC,status:'stale',presence:'absent',
  seenInLastScan:false,blockState:{state:'unproven',inList:true}};
outcome=ngReconcileMacFilter(unread,FILTER_OK,SCAN,'dormant',[],
  {readable:false,clients:[]});
ok(outcome==='unproven'&&unread.blockState.reason.includes('قائمة عملاء المودم غير مقروءة'),
  'clients unreadable precise');
const repliesDev={id:'r',name:'R',mac:MAC,status:'online',presence:'confirmed',
  seenInLastScan:true,blockState:{state:'pending',action:'block',cmdId:'c3'}};
ngApplyBlockResult(repliesDev,{id:'c3',type:'block_device',status:'failed',
  payload:{mac:MAC},finishedAt:SCAN,result:'',
  evidence:'blockProof=v1;list=readable;inList=1;filterEnabled=1;clientsReadable=1;clientPresent=1;clientOnline=unknown;clientAbsent=unknown;replies=1;noReply=0;ssidIndex=SSID5;reason=listed-but-working'},
  NOW,'working');
ok(repliesDev.blockState.state==='coverage-failed','replies by MAC = coverage');
// Agent-offline text only when agent truly did not run.
st=ngCmdState({type:'block_device',status:'failed',preflight:'agent_offline',
  result:'مساعد المنزل غير متصل الآن 🌿 شغّل كمبيوتر البيت ثم أعد المحاولة.',evidence:''});
ok(st.explain.includes('غير متصل'),'offline preflight keeps its own text');
ok(ngStripProofRaw('نص '+SHOT_EV+' آخر')==='نص آخر','strip raw marker');

console.log('v2.1.47 block-coverage fixture OK ('+n+' checks)');
