const fs=require('fs'),assert=require('assert'),vm=require('vm');
const s=fs.readFileSync(__dirname+'/../index.html','utf8');

// version + one simplified page
assert(s.includes("window.APP_VERSION='2.1.27'"));
assert.strictEqual((s.match(/id="ngHomeNextBtn"/g)||[]).length,1,'exactly one next button');
assert(s.includes('id="tab-home"')&&s.includes('🏠 شبكتي وأجهزتي'));
['1 — اضغط الزر الأخضر','2 — افتح الملف المنزّل بنقرتين','على كمبيوتر ويندوز متصل بشبكة البيت',
 '3 — أجهزتك تظهر هنا','واعتمد ما تعرفه'].forEach(t=>assert(s.includes(t),t));
['ngHomeDiscoveredSlot','ngHomeSummarySlot','ngHomeEventsSlot','ngHomeDevicesSlot','ngHomeAgentSlot']
  .forEach(id=>assert(s.includes('id="'+id+'"'),id));

// vertical nav: simple Arabic groups, logical top-down order, confusing tabs folded
const order=['ابدأ هنا','data-tab="dashboard"','data-tab="home"','data-tab="guide"',
  'أسرتي وشبكتي','data-tab="parental"','data-tab="guests"','data-tab="filtering"',
  'data-tab="speedtest"','data-tab="datausage"','data-tab="expert"',
  'خيارات إضافية (لمن يحتاجها)','data-tab="modems"','data-tab="supported"',
  'data-tab="gateway"','data-tab="devices"','حسابي','data-tab="pricing"',
  'data-tab="notifications"','data-tab="mail"','data-tab="appearance"','إدارة المنصة 👑</div>'];
let last=-1;
order.forEach(t=>{const i=s.indexOf(t);assert(i>last,'nav order: '+t);last=i;});
assert(s.includes('<details id="ngExtraNav"'),'extra nav folded');
assert(!s.includes('<details id="ngExtraNav" open'),'extra nav starts closed');
assert(s.includes("CHILD_HIDDEN_TABS=['home',"),'child mode hides home page');

// daemon is a real script before </body>, not trapped in the docs string; stop preserved
assert(s.includes("+'</body></html>';"),'docHtml restored');
assert(s.indexOf('HOME_AGENT_DAEMON_START')>s.indexOf("+'</body></html>';"));
assert(s.indexOf('HOME_AGENT_DAEMON_START')<s.lastIndexOf('</body>'));
assert(s.includes('إيقاف المساعد')&&s.includes("getElementById('ngHomeAgentSlot')"));

// every inline script block parses
let pos=0,blocks=0;
while(true){
  const m=/<script(?![^>]*\bsrc=)[^>]*>/.exec(s.slice(pos));if(!m)break;
  const start=pos+m.index+m[0].length,end=s.indexOf('</script>',start);
  assert(end>start);new vm.Script(s.slice(start,end));blocks++;pos=end+9;
}
assert(blocks>=29,'script blocks '+blocks);

// ---- click/logic test with a minimal fake DOM ----
class El{
  constructor(id){this.id=id;this.dataset={};this.textContent='';this.innerHTML='';
    this.parentNode=null;this.nextSibling=null;this.children=[];this.listeners={};
    this._cls=new Set(id==='tab-home'?[]:['hidden']);
    const self=this;
    this.classList={add:c=>self._cls.add(c),remove:c=>self._cls.delete(c),
      contains:c=>self._cls.has(c),
      toggle:(c,f)=>{if(f===undefined)f=!self._cls.has(c);f?self._cls.add(c):self._cls.delete(c);return f;}};}
  addEventListener(t,f){(this.listeners[t]=this.listeners[t]||[]).push(f);}
  click(){(this.listeners.click||[]).forEach(f=>f());}
  appendChild(el){el.parentNode=this;this.children.push(el);return el;}
  insertBefore(el){el.parentNode=this;this.children.push(el);return el;}
  scrollIntoView(){this.scrolled=true;}
}
const ids=['ngHomeStatus','ngHomeStatusSub','ngHomeNextBtn','ngHomeStatusBadge','navHomeBadge',
  'ngHomeAgentNote','ngAssistantLinkStatus','ngHomeLinkStatus','tab-home','ngAssistantLinkBtn',
  'ngHomeDevicesSlot','discoveredDevicesPanel','deviceConnectionSummary','deviceEventsPanel',
  'devicesList','ngHomeDiscoveredSlot','ngHomeSummarySlot','ngHomeEventsSlot'];
const els={};ids.forEach(id=>els[id]=new El(id));
els['tab-home']._cls.delete('hidden');
const devicesTab=new El('tab-devices');
['discoveredDevicesPanel','deviceConnectionSummary','deviceEventsPanel','devicesList']
  .forEach(id=>devicesTab.appendChild(els[id]));
let greenClicks=0,toasts=[];
els['ngAssistantLinkBtn'].addEventListener('click',()=>greenClicks++);
const store={};
const sandbox={
  console,setInterval:()=>0,setTimeout:(f)=>0,
  localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},
  state:{devices:[],modems:[],gateway:{connected:false,commands:[]}},
  document:{readyState:'complete',getElementById:id=>els[id]||null,querySelectorAll:()=>[]},
};
sandbox.window={firebase:{auth:()=>({currentUser:{uid:'u1',email:'a@b.c'}})},
  showToast:(m,t)=>toasts.push(t),switchTab:()=>{},renderDevices:()=>{}};
sandbox.window.window=sandbox.window;sandbox.firebase=sandbox.window.firebase;
const code=s.slice(s.indexOf('/* NG_HOME_SIMPLE_START'),s.indexOf('/* NG_HOME_SIMPLE_END */'));
vm.createContext(sandbox);vm.runInContext(code,sandbox);
const home=sandbox.window.ngHomeSimple;
assert(home,'ngHomeSimple exposed');
// pure state logic
assert.strictEqual(home.state({}),'unlinked');
assert.strictEqual(home.state({linkPending:true}),'linking');
assert.strictEqual(home.state({devices:2,linkPending:true}),'linked');
assert.strictEqual(home.state({agentOnline:true}),'linked');
// unlinked: one clear status + green button click starts linking flow
assert.strictEqual(els['ngHomeStatus'].textContent,'غير مربوطة بعد');
assert.strictEqual(els['ngHomeNextBtn'].dataset.state,'unlinked');
els['ngHomeNextBtn'].click();assert.strictEqual(greenClicks,1);
// linking: pending unexpired link for this user
store['ngAssistantLink']=JSON.stringify({code:'ABC',uid:'u1',expiresMs:Date.now()+60000});
home.render();
assert.strictEqual(els['ngHomeStatus'].textContent,'جارٍ الربط…');
els['ngHomeNextBtn'].click();assert(toasts.includes('جارٍ الربط…'));
// linked with a pending device: approval guidance + scroll to devices
sandbox.state.devices=[{approvalStatus:'pending'},{approvalStatus:'approved'}];
home.render();
assert.strictEqual(els['ngHomeStatus'].textContent,'✅ مربوطة');
assert(els['ngHomeStatusSub'].textContent.includes('بانتظار اعتمادك'));
assert(els['ngHomeNextBtn'].textContent.includes('اعتمد ما تعرفه'));
els['ngHomeNextBtn'].click();assert(els['ngHomeDevicesSlot'].scrolled);
// relocation: nodes move into home slots and back, never duplicated
home.placeNodes(true);
assert.strictEqual(els['devicesList'].parentNode,els['ngHomeDevicesSlot']);
assert.strictEqual(els['deviceEventsPanel'].parentNode,els['ngHomeEventsSlot']);
home.placeNodes(false);
assert.strictEqual(els['devicesList'].parentNode,devicesTab);
console.log('v2124 home simple ok ('+blocks+' script blocks parse)');
