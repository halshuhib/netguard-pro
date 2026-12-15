const fs=require('fs');const {JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=192',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:10}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  const coll=()=>({doc:()=>({get:async()=>({exists:false,data:()=>({})}),set:async()=>{},update:async()=>{}}),
    where:()=>({get:async()=>({docs:[],forEach(){}})}),orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),
    get:async()=>({docs:[],forEach(){}}),add:async d=>d});
  w.firebase={initializeApp(){},auth:()=>({currentUser:null,onAuthStateChanged:fn=>setTimeout(()=>fn(null),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.localStorage.setItem('netguard_pro_state_v1',JSON.stringify({speedHistory:[{label:'05:48 م',down:7.1,downMax:7.5,up:1.2,server:{colo:{iata:'DMM'},city:'Dammam',country:'SA'}}]}));
  let downStreams=0,maxDownStreams=0;
  w.__maxDownStreams=()=>maxDownStreams;
  w.fetch=async(url)=>{
    url=String(url);
    if(url.includes('/meta'))return{ok:true,json:async()=>({colo:{iata:'DMM'},city:'Dammam',country:'SA'}),headers:{get:()=>null}};
    if(url.includes('bytes=25000000')){
      downStreams++;maxDownStreams=Math.max(maxDownStreams,downStreams);
      let reads=0;
      return{ok:true,headers:{get:()=>null},body:{getReader:()=>({read:async()=>{
        await new Promise(r=>setTimeout(r,20));reads++;
        if(reads>400){downStreams--;return{done:true};}
        return{done:false,value:new Uint8Array(200000)};
      }})}};
    }
    if(url.includes('speed.cloudflare.com'))return{ok:true,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(1000000),json:async()=>({})};
    return{ok:true,status:200,text:async()=>"APP_VERSION='1.9.2'",json:async()=>({})};
  };
  w.XMLHttpRequest=class{
    constructor(){this.upload={};}
    open(){} abort(){if(this.onabort)this.onabort();}
    send(){let loaded=0;const iv=setInterval(()=>{loaded+=200000;
      if(this.upload&&this.upload.onprogress)this.upload.onprogress({loaded});
      if(loaded>=2000000){clearInterval(iv);if(this.onload)this.onload();}},20);}
  };
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(200);
  const hist=w.document.getElementById('speedHistoryList').textContent;
  assert(hist.includes('DMM')&&!hist.includes('[object Object]'),'history server normalized: '+hist);
  const btn=w.document.getElementById('pubRunSpeedBtn');
  assert(btn,'speed button exists');
  btn.click();
  for(let i=0;i<100;i++){await tick(250);if(btn.textContent.includes('إعادة'))break;}
  assert(btn.textContent.includes('إعادة'),'speed finished, btn='+btn.textContent);
  const down=parseFloat(w.document.getElementById('pubSpeedDown').textContent);
  const up=parseFloat(w.document.getElementById('pubSpeedUp').textContent);
  assert(down>100,'parallel download rate '+down);
  assert(up>100,'parallel upload rate '+up);
  assert(w.__maxDownStreams()>=4,'4 parallel streams '+w.__maxDownStreams());
  assert(!w.document.body.textContent.includes('[object Object]'),'no object Object anywhere');
  assert(w.document.body.textContent.includes('DMM'),'server text shown');
  console.log('SPEED CLICK TEST PASS: down='+down+' up='+up+' streams='+w.__maxDownStreams()+' server=DMM no [object Object]');
  w.close();
})().catch(e=>{console.error(e);process.exit(1)});
