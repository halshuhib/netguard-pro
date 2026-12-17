// v2.1.48 / home-agent-16: Saudi/Gulf phase 1 + shared services.
// Three support states only, P0 matrix, per-SSID LG adapter, no full.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const root=__dirname+'/..';
const idx=fs.readFileSync(root+'/index.html','utf8');
const bat=fs.readFileSync(root+'/assistant/home-agent.bat','utf8');
const checkBuf=fs.readFileSync(root+'/assistant/modem-check.bat');
const check=checkBuf.toString('utf8');
const rules=fs.readFileSync(root+'/firestore.rules','utf8');
const matrix=fs.readFileSync(root+'/SUPPORT-MATRIX.md','utf8');
const handover=fs.readFileSync(root+'/DEVELOPER-HANDOVER.md','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

ok(idx.includes("APP_VERSION='2.1.48'"),'portal 2.1.48');
ok(idx.includes('assistant/home-agent.bat?v=2.1.48'),'agent download v2.1.48');
ok(idx.includes('assistant/modem-check.bat?v=2.1.48'),'check download v2.1.48');
ok(idx.includes('MIN_AGENT=16'),'block acceptance home-agent-16');
ok(bat.includes("agentVersion=(FsStr 'home-agent-16')"),'agent heartbeat 16');
ok(!bat.includes("assistantVersion='home-agent-15'"),'no stale agent version');

// Contract + matrix behaviour from the shipped code itself.
const contract=idx.slice(idx.indexOf('/*ADAPTER_CAPABILITY_START'),
  idx.indexOf('/*ADAPTER_CAPABILITY_END*/'));
const ctx={console};ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(contract,ctx);
const {NG_SUPPORT_STATES,NG_P0_SAUDI_GULF_MATRIX,NG_SHARED_SERVICES,
  ngFindAdapterCapability,ngCapabilitySummaryAr}=ctx;
assert.deepStrictEqual([...NG_SUPPORT_STATES],
  ['supported-proven','known-unsupported','unknown']);n++;
ok(NG_P0_SAUDI_GULF_MATRIX.length===14,'P0 matrix 14 rows');
for(const m of ['LG8245X6','DG8245W2','DG8245V','HG8245Q','HG8245T',
  'HG8245W5','G-240W-B','I-240W-A','H155-381','H155-382','H155-383']){
  const row=NG_P0_SAUDI_GULF_MATRIX.find(r=>r.model===m);
  ok(row&&row.supportState==='known-unsupported','P0 known-unsupported '+m);
}
const lg=ngFindAdapterCapability({model:'LG8245X6-10',
  firmware:'V500R022C10SPC200'});
ok(lg.supportState==='supported-proven'&&lg.scope==='per-ssid'
  &&lg.effect==='association-denied'&&lg.coverage['5']==='proven'
  &&lg.coverage['2.4']==='unproven'&&lg.coverage['mesh-extender']==='unproven'
  &&lg.comprehensiveProven===false&&/SSID5/.test(lg.provenScope),
  'LG proven only SSID5 association, not comprehensive');
ok(ngFindAdapterCapability({model:'LG8245X6-10',firmware:'OTHER'})
  .supportState==='unknown','LG other firmware unknown');
ok(ngFindAdapterCapability({model:'LG8245X6-10'}).supportState==='unknown',
  'LG unread firmware unknown');
ok(ngFindAdapterCapability({model:'H155-381'}).supportState
  ==='known-unsupported','H155-381 never full');
ok(ngFindAdapterCapability({model:'ZZZ-999'}).supportState
  ==='known-unsupported','recognised other model known-unsupported');
ok(ngFindAdapterCapability({}).supportState==='unknown','no model unknown');
ok(NG_P0_SAUDI_GULF_MATRIX.every(r=>r.comprehensiveProven===false
  &&NG_SUPPORT_STATES.includes(r.supportState)),'no comprehensive claim');
ok(/--/.test(ngCapabilitySummaryAr(ngFindAdapterCapability({model:'HG8245Q'}))),
  'unread fingerprint shows --');
ok(NG_SHARED_SERVICES.length===9
  &&NG_SHARED_SERVICES.filter(s=>s.adapter).length===1
  &&NG_SHARED_SERVICES.find(s=>s.adapter).id==='block-control',
  '9 shared services, only block/control needs adapter');
ok(idx.indexOf('id="pub-shared-services"')>-1
  &&idx.indexOf('id="pub-shared-services"')<idx.indexOf('id="pricingCardsGrid"'),
  'shared services + P0 before plans');
ok(idx.includes('data-shared-services')&&idx.includes('data-p0-matrix'),
  'shared/matrix containers wired');
ok(!idx.includes('FULL_MODELS'),'no FULL_MODELS claim list');

// Support-check classification from shipped MODEM_SUPPORT code.
const shared=idx.slice(idx.indexOf('/* MODEM_SUPPORT_START'),
  idx.indexOf('/* MODEM_SUPPORT_END */'));
const store={};const writes=[];
const fakeDb={collection(){return{doc(id){return{
  async get(){return{exists:!!store[id],data:()=>store[id]};},
  async set(d){store[id]={...d};writes.push(d);},
  async update(d){store[id]={...store[id],...d};}};},
  async add(d){writes.push(d);return{id:'x'};},
  where(){return{async get(){return{forEach(){}};}};}};}};
const sb={console,localStorage:{_:{},getItem(k){return this._[k]||null;},
  setItem(k,v){this._[k]=v;}},
  document:{readyState:'complete',addEventListener(){},querySelectorAll(){return[];},querySelector(){return null;},getElementById(){return null;},
    createElement(){return{style:{},setAttribute(){},querySelector(){return{};}};},
    body:{appendChild(){}}},
  location:{hash:'',pathname:'/',search:''},history:{replaceState(){}},
  firebase:{auth:()=>({currentUser:null,onAuthStateChanged(){}}),
    firestore:Object.assign(()=>fakeDb,{FieldValue:{serverTimestamp:()=>'TS'}})}};
sb.window=sb;vm.createContext(sb);
vm.runInContext(contract+'\n'+shared,sb);
const ms=sb.window.ModemSupport;
ok(ms&&ms.classify,'MODEM_SUPPORT classify exported');
const vLg=ms.classify({brand:'Huawei',model:'LG8245X6-10',
  firmware:'V500R022C10SPC200',provider:'Zain',accountRole:'user',
  layers:[{role:'ont-router'}]});
ok(vLg.supportState==='supported-proven'&&vLg.category!=='full'
  &&/محدود/.test(vLg.title),'classify LG scoped proven, never full');
const vP0=ms.classify({brand:'Nokia',model:'G-240W-B',layers:[{role:'ont-router'}]});
ok(vP0.supportState==='known-unsupported','classify P0 known-unsupported');
const vRef=ms.classify({brand:'',model:'طراز غير مؤكد',supportLevel:'refused'});
ok(vRef.supportState==='unknown','classify refused unknown');
const vUn=ms.classify({brand:'',model:'',supportLevel:'unreachable',reachable:false});
ok(vUn.supportState==='unknown','classify unreachable unknown');
const payload=ms.buildPayload(vLg,null,'visitor');
ok(payload.supportState==='supported-proven'&&payload.firmware
  &&payload.accountRole==='user'&&payload.operatingMode!==undefined,
  'support payload carries fingerprint fields');
ok(!('password' in payload)&&!('username' in payload)
  &&!('ssid' in payload)&&!('mac' in payload),
  'support payload has no password/username/ssid/mac');

// Per-SSID proof parsing from shipped block code.
const block=idx.slice(idx.indexOf('/*BLOCK_STATE_START'),
  idx.indexOf('/*BLOCK_STATE_END*/'));
const bctx={console};bctx.window=bctx;vm.createContext(bctx);
vm.runInContext(contract+'\n'+block,bctx);
const both=bctx.ngParseBlockProof('blockProof=v1;adapterScope=per-ssid;'
  +'comprehensive=1;inList=1;list=readable;filterEnabled=1;clientsReadable=1;clientAbsent=1;noReply=1;ssid1List=1;ssid1Absent=1;ssid1NoReply=1;'
  +'ssid5List=1;ssid5Absent=1;ssid5NoReply=1;rollback=not-needed');
ok(bctx.ngBlockProofTriple(both)===true,'SSID1+SSID5 triple proof');
const one=bctx.ngParseBlockProof('blockProof=v1;adapterScope=per-ssid;'
  +'comprehensive=0;singleSsid=SSID5;inList=1;list=readable;filterEnabled=1;clientsReadable=1;clientAbsent=1;noReply=1;ssid5List=1;ssid5Absent=1;ssid5NoReply=1');
ok(bctx.ngBlockProofTriple(one)===false
  &&bctx.ngSingleSsidProof(one)===true&&one.singleSsid==='SSID5','single-ssid is not comprehensive');
ok(/SSID واحدة|SSID5 فقط/.test(bctx.ngProofTextAr(one)),
  'single-ssid Arabic text explicit');
ok(idx.includes('macsBySsid')&&idx.includes('حظر لكل SSID'),
  'portal learns per-SSID MACs and offers per-SSID block');

// Agent: discovery, exact tuple, both rules, proof, rollback, reverse.
for(const needle of ['function New-AdapterCapability','function Get-P0SupportMatrix',
  'function Discover-WifiFilteringPage','function Get-WifiFilterFormModel',
  'function Invoke-OptiXstarWifiFiltering','function Invoke-WifiFilterRollback',
  'wifi-filtering-page-unproven','singleSsid=','comprehensive=1',
  'rollback=','macsBySsid','V500R022C10SPC200','known-unsupported']){
  ok(bat.includes(needle),'agent has '+needle);
}
ok(!bat.includes('/html/bbsp/macfilter/macfilter.asp'),
  'agent never uses global macfilter page');
ok(!bat.includes('X_HW_Security.MacFilter&RequestFile'),
  'agent never writes global MacFilter');
ok(!bat.includes('Invoke-HuaweiMacFilter')&&!bat.includes('Invoke-ZteMacFilter'),
  'unproven adapters not dispatched');
ok(bat.includes('Get-ModemMenuLinks')&&bat.includes('logout|delete|reboot'),
  'discovery from session links, dangerous excluded');
ok(!/Log[^\n]*\$cred\.pass/.test(bat),'no password in agent log lines');

// modem-check: CRLF, no password prompt, three states, layers, P0.
ok(!/(?<!\r)\n/.test(check)&&check.endsWith('\r\n'),'check CRLF');
ok(!/Read-Host|Get-Credential/i.test(check),'check asks no password');
ok(check.includes('supportState')&&check.includes('layers')
  &&check.includes('H155-383')&&check.includes('G-240W-B'),
  'check three-state layers P0');
ok(!check.includes("level='full'")&&!check.includes('supportLevel=\'full\''),
  'check never full');

// Rules + docs.
for(const f of ['supportState','accountRole','operatingMode']){
  ok(rules.includes("'"+f+"'")||rules.includes(f),'rules field '+f);
}
ok(rules.includes("['supported-proven','known-unsupported','unknown']"),
  'rules three states only');
ok(matrix.includes('LG8245X6-10')&&matrix.includes('H155-383')
  &&matrix.includes('غير مثبت'),'SUPPORT-MATRIX present with limits');
ok(handover.includes('v2.1.48 / home-agent-16'),'handover v2.1.48 section');

console.log('v2148 saudi-gulf adapter test OK ('+n+' checks)');
