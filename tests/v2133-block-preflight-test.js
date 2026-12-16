// v2.1.33: block/unblock must be refused immediately (no pending command)
// when the home agent has no fresh heartbeat (home PC off) or is outdated.
const fs=require('fs'),assert=require('assert');
const h=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(h.includes("APP_VERSION='2.1.33'"),'version 2.1.33');
assert(h.includes('assistant/home-agent.bat?v=2.1.33'),'fresh bat download url');

// Extract and run the real preflight function from the page.
const m=h.match(/\/\*BLOCK_PREFLIGHT_START[\s\S]*?\/\*BLOCK_PREFLIGHT_END\*\//);
assert(m,'preflight block present');
const window={};
eval(m[0].replace('window.ngBlockPreflight','window.ngBlockPreflight'));
const pre=window.ngBlockPreflight;
assert.strictEqual(typeof pre,'function');
const now=Date.parse('2026-12-16T22:50:00+03:00');
const agent=(ageMs,ver,extra)=>Object.assign(
  {agentStatus:'running',desiredState:'running',agentVersion:ver,
   lastSeenAt:new Date(now-ageMs).toISOString()},extra||{});

// PC off: last heartbeat 43 minutes ago (off at 22:07, pressed 22:50)
let r=pre(agent(43*60000,'home-agent-5'),now);
assert.strictEqual(r.ok,false); assert.strictEqual(r.reason,'agent_offline');
assert(r.message.includes('غير متصل الآن')&&r.message.includes('كمبيوتر البيت مشغّلاً'));
assert(r.message.includes('لم ننشئ طلباً معلقاً')&&r.message.includes('رجع الجهاز إلى حالته السابقة'));
// No agent at all / stopped / stale beyond 60s
assert.strictEqual(pre(null,now).reason,'agent_offline');
assert.strictEqual(pre(agent(61000,'home-agent-5'),now).reason,'agent_offline');
assert.strictEqual(pre(agent(5000,'home-agent-5',{desiredState:'stopped'}),now).reason,'agent_offline');
assert.strictEqual(pre(agent(5000,'home-agent-5',{agentStatus:'stopped'}),now).reason,'agent_offline');
// Fresh but outdated (incl. missing version)
r=pre(agent(5000,'home-agent-4'),now);
assert.strictEqual(r.ok,false); assert.strictEqual(r.reason,'agent_outdated');
assert(r.message.includes('الزر الأخضر')&&r.message.includes('مرة واحدة'));
assert.strictEqual(pre(agent(5000,''),now).reason,'agent_outdated');
// Fresh + current (and newer) passes; Firestore Timestamp shape works
assert.strictEqual(pre(agent(5000,'home-agent-5'),now).ok,true);
assert.strictEqual(pre(agent(59000,'home-agent-6'),now).ok,true);
assert.strictEqual(pre({agentStatus:'running',agentVersion:'home-agent-5',
  lastSeenAt:{toDate:()=>new Date(now-5000)}},now).ok,true);

// Dispatch wiring: preflight runs before any pending command is created or
// forwarded, rejection is logged as failed (never pending), device reverts,
// popup shown, and the click handler shows no "pending" toast on rejection.
const dispatch=h.slice(h.indexOf('function dispatchGatewayCommand'));
const iPre=dispatch.indexOf('ngBlockPreflight(agentNow)');
assert(iPre>-1&&iPre<dispatch.indexOf("status: 'pending'"),'preflight before pending creation');
assert(iPre<dispatch.indexOf('sendCommand'),'preflight before bridge forward');
assert(dispatch.includes("status:'failed',result:pre.message"),'rejection logged failed with reason');
assert(dispatch.includes('preflight:pre.reason'),'event records clear reason');
assert(dispatch.includes('ngRevertFailedBlockCommand(rejected)'),'device reverts on rejection');
assert(dispatch.includes('showToast(pre.message'),'kind Arabic popup on rejection');
assert(h.includes("if (blockCmd && blockCmd.status === 'failed') return;"),'no pending toast after rejection');
console.log('v2133 block preflight OK');
