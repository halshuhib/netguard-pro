// v2.1.45 / home-agent-13: no ambiguous block state, ever.
// Live failure: iPhone working now on the second SSID (reply a minute
// ago, MAC CE:1A:88:D6:B3:52, IP 192.168.1.19) yet card showed red
// «مطلوب حظره — غير مؤكد التنفيذ» and «الشبكة تعمل رغم الحظر».
// Fixture values are test-only, never seeded in the portal/agent.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
const bat=fs.readFileSync(__dirname+'/../assistant/home-agent.bat','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

ok(idx.includes("APP_VERSION='2.1.46'"),'portal 2.1.45');
ok(bat.includes("agentVersion=(FsStr 'home-agent-14')"),'agent home-agent-13');
ok(idx.includes('assistant/home-agent.bat?v=2.1.46'),'agent download v2.1.45');
ok(idx.includes('MIN_AGENT=14'),'block acceptance requires home-agent-13');
ok(!idx.includes('🚫 مطلوب حظره'),'red limbo badge gone');
ok(!idx.includes('إن لم يظهر طلب معلق في سجل الأحداث فالحظر غير مؤكد'),
  'ambiguous banner gone');
ok(!bat.includes('CE:1A:88:D6:B3:52'),'phone MAC not seeded in agent');
ok(!bat.includes('Zain-5G')&&!bat.includes('Zain-4G'),'SSIDs not seeded in agent');
// Root-cause guards in code:
ok(!idx.includes('commands.length>15')&&!idx.includes('commands.length > 15'),
  'pending commands never popped at 15');
ok(idx.includes('ngPruneCommands(state.gateway.commands,50)'),'prune keeps pending');
ok(!idx.includes("dev.status=blocking?'blocked':'online'"),
  'no optimistic blocked status before dispatch');
ok(bat.includes('NEVER execute after the portal deadline'),
  'agent deadline cutoff documented');
ok(!bat.includes('ageMin -gt 15'),'agent 15-minute late execution gone');
ok(bat.includes('per-ssid-detected')&&bat.includes('لا ندّعي حظراً شاملاً'),
  'per-SSID scope explicit failure');
ok(bat.includes('macFilter=$macFilter')||bat.includes('macFilter=$(if($panel'),
  'scan carries modem MAC-filter list');
ok(bat.includes('Get-OptiXstarMacFilterState $sess'),
  'filter list read in panel session');

const fresh=idx.slice(idx.indexOf('/*DEVICE_FRESHNESS_START'),
  idx.indexOf('/*DEVICE_FRESHNESS_END*/'));
const dual=idx.slice(idx.indexOf('/*DUAL_SSID_START'),
  idx.indexOf('/*DUAL_SSID_END*/'));
const block=idx.slice(idx.indexOf('/*BLOCK_STATE_START'),
  idx.indexOf('/*BLOCK_STATE_END*/'));
const ctx={};vm.createContext(ctx);
vm.runInContext(fresh+'\n'+dual+'\n'+block,ctx);
const {ngDeviceSection,ngBlockView,ngApplyBlockResult,ngReconcileMacFilter,
  ngPruneCommands,ngSweepBlockStates,ngIsPrivateMac,NG_BLOCK_TIMEOUT_MS}=ctx;
ok(NG_BLOCK_TIMEOUT_MS===180000,'one 180s block deadline');

const SCAN='2026-12-17T21:59:00+03:00';
const NOW=Date.parse('2026-12-17T22:00:00+03:00');
const secOf=d=>ngDeviceSection(d,SCAN,NOW);

// --- Literal screenshot: working on second SSID, legacy blocked, no pending ---
const iphone={id:'iphone',name:'iPhone',mac:'CE:1A:88:D6:B3:52',
  ip:'192.168.1.19',presence:'confirmed',seenInLastScan:true,
  scanSources:['ping','arp','neighbor'],scanCount:20,
  approvalStatus:'approved',status:'blocked', /* legacy optimistic */
  lastSeenAt:SCAN,lastConfirmedAt:SCAN,ssid:'SecondNet',accessPoint:''};
ok(secOf(iphone)==='working','screenshot iPhone working now');
let view=ngBlockView(iphone,[],NOW,'working');
ok(view.state==='failed','legacy orphan + working = failed, not limbo');
ok(view.label.includes('أُغلق لأن الجهاز يعمل'),'label says closed: '+view.label);
ok(view.reason.includes('الشبكة تعمل رغم'),'reason names live failure');
ok(ngIsPrivateMac(iphone.mac)===true,'CE:.. is a private MAC');
ok(ngIsPrivateMac('00:1A:2B:3C:4D:5E')===false,'global MAC not private');

let cmds=[];
let sw=ngSweepBlockStates([iphone],cmds,NOW,secOf);
ok(sw.changed&&iphone.status==='online','sweep reverts device to online');
ok(iphone.blockState.state==='failed'&&iphone.blockState.legacyClosed,
  'legacy closed as failed');
ok(sw.audit.length===1&&sw.audit[0].status==='failed'&&
  sw.audit[0].result.includes('بقي هذا السجل للتدقيق'),
  'audit entry kept, never deleted');
cmds=sw.audit.concat(cmds);
sw=ngSweepBlockStates([iphone],cmds,NOW+60000,secOf);
ok(sw.audit.length===0,'no audit spam on re-sweep');
view=ngBlockView(iphone,cmds,NOW,'working');
ok(view.state==='failed','one clear failed state with retry/close path');

// --- Dormant legacy orphan: named unproven, verify/close, not closed blindly ---
const dormant={id:'old',name:'OldPhone',mac:'AA:BB:CC:00:00:09',
  ip:'192.168.1.40',presence:'absent',seenInLastScan:false,
  status:'blocked',lastSeenAt:'2026-12-16T10:00:00+03:00'};
view=ngBlockView(dormant,[],NOW,'dormant');
ok(view.state==='legacy-unproven','dormant legacy = unproven, explicit');
ok(view.reason.includes('التحقق من قائمة المودم'),'verify next step named');
sw=ngSweepBlockStates([dormant],[],NOW,()=> 'dormant');
ok(dormant.blockState.state==='legacy-unproven'&&dormant.status==='blocked',
  'dormant legacy not falsely closed');
// Modem list readable and MAC absent -> closed with audit path.
let outcome=ngReconcileMacFilter(dormant,
  {readable:true,enabled:true,mode:'0',scope:'global-page-no-ssid-field',checkedAt:SCAN,
   entries:[{mac:'AA:BB:CC:00:00:99'}]},SCAN,'dormant',[],{readable:true,clients:[]});
ok(outcome==='closed'&&dormant.blockState.state==='failed'&&
  dormant.status==='stale','filter-list absence closes legacy');
ok(dormant.blockState.reason.includes('لم يجد هذا الجهاز مدرجاً'),
  'closure reason from modem list');
// v2.1.46: list contains MAC + absent from clients + no reply -> proven.
const inList={id:'x',name:'X',mac:'AA:BB:CC:00:00:10',status:'stale',
  presence:'absent',seenInLastScan:false,blockState:{state:'legacy-unproven'}};
outcome=ngReconcileMacFilter(inList,
  {readable:true,enabled:true,mode:'0',scope:'global-page-no-ssid-field',checkedAt:SCAN,
   entries:[{mac:'aa:bb:cc:00:00:10'}]},SCAN,'dormant',[],{readable:true,clients:[]});
ok(outcome==='proven'&&inList.status==='blocked'&&
  inList.blockState.state==='proven','triple proof proves block');
// Filter disabled -> not proven even if listed.
const disabled={id:'y',name:'Y',mac:'AA:BB:CC:00:00:11',status:'blocked',
  seenInLastScan:true,blockState:{state:'proven',provenAt:SCAN}};
outcome=ngReconcileMacFilter(disabled,
  {readable:true,enabled:false,mode:'0',checkedAt:SCAN,entries:[{mac:disabled.mac}]},
  SCAN,'working',[],{readable:true,clients:[]});
ok(outcome==='closed'&&disabled.blockState.state==='failed',
  'disabled filter is not a block');
// v2.1.46: unreadable list invalidates a claimed proof, never keeps it.
const unread={id:'z',name:'Z',mac:'AA:BB:CC:00:00:12',status:'blocked',
  presence:'absent',seenInLastScan:false,
  blockState:{state:'proven',provenAt:SCAN}};
ok(ngReconcileMacFilter(unread,{readable:false,entries:[],checkedAt:SCAN},SCAN,'dormant',[],{readable:false,clients:[]})
  ==='invalidated'&&unread.blockState.state==='unproven'&&unread.status!=='blocked',
  'unreadable filter invalidates proof');

// --- Pending: start + deadline + countdown, one state ---
const dev2={id:'d2',name:'Phone2',mac:'AA:BB:CC:00:00:20',status:'online',
  seenInLastScan:true,presence:'confirmed',lastSeenAt:SCAN,
  lastConfirmedAt:SCAN,ssid:'SecondNet',
  blockState:{state:'pending',action:'block',cmdId:'c1',
    startedAt:new Date(NOW-30000).toISOString(),
    deadlineAt:new Date(NOW+150000).toISOString()}};
const pendCmd={id:'c1',type:'block_device',status:'pending',
  payload:{mac:dev2.mac,name:'Phone2'},createdAt:NOW-30000,
  deadlineAt:NOW+150000};
view=ngBlockView(dev2,[pendCmd],NOW,'working');
ok(view.state==='pending'&&view.remainingSec===150,'pending countdown 150s');
ok(dev2.status==='online','no optimistic blocked while pending');

// --- Timeout: explicit failure + automatic revert ---
const dev3={...dev2,id:'d3',mac:'AA:BB:CC:00:00:21',
  blockState:{state:'pending',action:'block',cmdId:'c2',
    startedAt:new Date(NOW-200000).toISOString(),
    deadlineAt:new Date(NOW-20000).toISOString()}};
const lateCmd={id:'c2',type:'block_device',status:'pending',
  payload:{mac:dev3.mac,name:'Phone3'},createdAt:NOW-200000,
  deadlineAt:NOW-20000};
const cmds3=[lateCmd];
sw=ngSweepBlockStates([dev3],cmds3,NOW,()=>'working');
ok(lateCmd.status==='failed','expired pending fails explicitly');
ok(lateCmd.result.includes('انتهت مهلة التنفيذ'),'timeout reason Arabic');
ok(lateCmd.result.includes('لن ينفّذه المساعد بعد المهلة'),
  'no late execution promise');
ok(dev3.blockState.state==='failed'&&dev3.status==='online',
  'automatic revert to prior state');
ok(dev3.blockState.reason.includes('إعادة التنفيذ'),'retry next step');

// --- Success proof: modem-list evidence + time + scope ---
const dev4={id:'d4',name:'BehindExtender',mac:'AA:BB:CC:00:00:30',
  status:'online',seenInLastScan:true,presence:'confirmed',
  lastSeenAt:SCAN,lastConfirmedAt:SCAN,accessPoint:'extender',
  accessPointMac:'AA:BB:CC:00:00:EE',
  blockState:{state:'pending',action:'block',cmdId:'c3'}};
const okCmd={id:'c3',type:'block_device',status:'succeeded',
  payload:{mac:dev4.mac},finishedAt:'2026-12-17T22:01:00+03:00',
  evidence:'إثبات مكتمل. macFilterScope=global-page-no-ssid-field; '+
    'blockProof=v1;list=readable;inList=1;filterEnabled=1;clientAbsent=1;noReply=1;checkedAt='+SCAN};
dev4.presence='absent';dev4.seenInLastScan=false;
ok(ngApplyBlockResult(dev4,okCmd,NOW,'dormant')===true,'apply success');
ok(dev4.blockState.state==='proven'&&dev4.status==='blocked',
  'proven only after modem-list proof');
ok(dev4.blockState.provenAt==='2026-12-17T22:01:00+03:00','proof time kept');
ok(dev4.blockState.scope==='global-page-no-ssid-field','scope kept');
view=ngBlockView(dev4,[okCmd],NOW,'dormant');
ok(view.state==='proven'&&view.label.includes('مثبت بقائمة المودم'),
  'proven label');
ok(view.detail.includes('غائب من عملاء المودم'),'triple detail named');

// --- Proven but working again (second SSID / extender leak) ---
const dev5={...dev4,id:'d5',mac:'AA:BB:CC:00:00:31',status:'blocked',
  lastConfirmedAt:'2026-12-17T22:05:00+03:00',ssid:'SecondNet',
  blockState:{state:'proven',action:'block',cmdId:'c4',
    provenAt:'2026-12-17T22:01:00+03:00',evidence:okCmd.evidence,
    proof:{listReadable:true,inList:true,filterEnabled:true,clientAbsent:true,noReply:true},
    scope:'global-page-no-ssid-field'}};
view=ngBlockView(dev5,[],Date.parse('2026-12-17T22:06:00+03:00'),'working');
ok(view.state==='coverage-failed','proven+working = coverage failure');
ok(view.reason.includes('لا ندّعي حظراً شاملاً'),'no blanket claim');
ok(view.reason.includes('الشبكة الثانية')&&view.reason.includes('موسع'),
  'second SSID + extender named');
const cmds5=[];
sw=ngSweepBlockStates([dev5],cmds5,Date.parse('2026-12-17T22:06:00+03:00'),
  ()=>'working');
ok(dev5.blockState.state==='coverage-failed'&&dev5.status==='online',
  'coverage failure reverts status, keeps proof evidence');
ok(sw.audit.length===1&&sw.audit[0].coverageFailed,'coverage audit kept');
// v2.1.46: NO grace — working within 60s of proof is coverage failure
// (the old grace was the 22:15 false proof).
const dev5b={...dev5,id:'d5b',mac:'AA:BB:CC:00:00:32',
  lastConfirmedAt:'2026-12-17T22:01:30+03:00',
  blockState:{state:'proven',action:'block',cmdId:'c4',provenAt:'2026-12-17T22:01:00+03:00',evidence:okCmd.evidence,proof:{listReadable:true,inList:true,filterEnabled:true,clientAbsent:true,noReply:true},scope:'global-page-no-ssid-field'}};
ok(ngBlockView(dev5b,[],NOW,'working').state==='coverage-failed',
  'no grace: working defeats proof immediately');

// --- Failed unblock keeps proven; succeeded unblock clears ---
const dev6={id:'d6',name:'P6',mac:'AA:BB:CC:00:00:40',status:'blocked',
  seenInLastScan:false,
  blockState:{state:'pending',action:'unblock',cmdId:'c5'}};
const failUnblock={id:'c5',type:'unblock_device',status:'failed',
  payload:{mac:dev6.mac,prevBlockState:{state:'proven',action:'block',
    provenAt:SCAN,evidence:'triple proof',
    proof:{listReadable:true,inList:true,filterEnabled:true,clientAbsent:true,noReply:true}}},
  result:'تعذر الوصول إلى المودم'};
ngApplyBlockResult(dev6,failUnblock,NOW,'dormant');
ok(dev6.blockState.state==='proven'&&dev6.status==='blocked',
  'failed unblock keeps proven block');
const okUnblock={id:'c6',type:'unblock_device',status:'succeeded',
  payload:{mac:dev6.mac},finishedAt:SCAN,
  evidence:'أعدنا قراءة القائمة فلم نجد الجهاز مدرجاً. macFilterScope=global-page-no-ssid-field; unblockProof=v1;list=readable;inList=0;checkedAt='+SCAN};
ngApplyBlockResult(dev6,okUnblock,NOW,'working');
ok(dev6.blockState.state==='none'&&dev6.status==='online',
  'succeeded unblock clears to not-blocked');

// --- Prune never drops pending (the 15-pop orphan) ---
const many=[];
for(let i=0;i<60;i++)many.push({id:'f'+i,type:'discover_router',
  status:'succeeded',createdAt:NOW-i*1000});
many.push({id:'pend-block',type:'block_device',status:'pending',
  payload:{mac:'AA:BB:CC:00:00:50'},createdAt:NOW-60000,
  deadlineAt:NOW+120000});
const pruned=ngPruneCommands(many,50);
ok(pruned.some(c=>c.id==='pend-block'),'pending block survives pruning');
ok(pruned.length<=50,'cap respected');
ok(pruned[0].id==='f0','newest history kept first');

// --- Agent fixture: deadline + scope + filter-read strings ---
ok(bat.includes('deadlineAt'),'agent reads deadlineAt');
ok(bat.includes('WLANConfiguration'),'per-SSID domain detection');
ok(bat.includes('mac filter list read'),'filter read logged safely');
ok(!/Log[^\n]*\$cred\.pass/.test(bat),'no password in agent log lines');

console.log('v2.1.45 block-state fixture OK ('+n+' checks)');
