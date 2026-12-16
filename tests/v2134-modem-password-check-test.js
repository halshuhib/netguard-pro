// v2.1.34: modem password is verified by a real login attempt BEFORE saving.
// Wrong password: never saved, previous saved one untouched, dialog stays
// open with the result. Success: saved DPAPI-encrypted locally + ✅ message.
// Unreachable/unknown model: distinct message, never claims password wrong.
const fs=require('fs'),assert=require('assert');
const h=fs.readFileSync(__dirname+'/../index.html','utf8');
const batBuf=fs.readFileSync(__dirname+'/../assistant/home-agent.bat');
const bat=batBuf.toString('utf8');
assert(h.includes("APP_VERSION='2.1.34'"),'version 2.1.34');
assert(h.includes('assistant/home-agent.bat?v=2.1.34'),'fresh bat download url');
assert(h.includes('MIN_AGENT=6'),'preflight requires verified-password agent');
assert(bat.includes("agentVersion=(FsStr 'home-agent-6')"),'agent version 6');
assert(bat.includes('HomeAgent-v6'),'new mutex so old copy cannot block');
assert(!batBuf.includes(Buffer.from('\n'))||batBuf.toString('binary').split('\n').every((l,i,a)=>i===a.length-1||l.endsWith('\r')),'CRLF preserved');

// Prompt: check runs before any save, save only inside the ok branch.
const prompt=bat.slice(bat.indexOf('function Prompt-ModemCred'),bat.indexOf('function Sha256Hex'));
assert(prompt.includes('جارٍ فحص الدخول إلى المودم الآن'),'busy state while checking');
const iCheck=prompt.indexOf('Test-ModemLogin $cred');
const iSave=prompt.indexOf('Save-ModemCred $cred.user $cred.pass');
assert(iCheck>-1&&iSave>iCheck,'login check before save');
assert(prompt.indexOf('if($check.ok)')<iSave,'save only on verified login');
assert(!prompt.includes("$ok.DialogResult='OK'"),'save button does not close dialog blindly');
assert(prompt.includes('✅ نجح الدخول إلى المودم، كلمة المرور صحيحة وحُفظت مشفرة على هذا الكمبيوتر فقط'),'success message');
assert(prompt.includes("elseif($check.kind -eq 'rejected')"),'rejected branch');
assert(prompt.includes('❌ كلمة مرور المودم غير صحيحة أو اسم المستخدم غير صحيح'),'wrong password message');
assert(prompt.includes('لم تُحفظ الكلمة الخاطئة ولم تتغير المحفوظة الحالية'),'wrong password not saved, previous kept');
const rejected=prompt.slice(prompt.indexOf("elseif($check.kind -eq 'rejected')"));
assert(rejected.includes('$ok.Enabled=$true')&&!rejected.slice(0,rejected.indexOf('}else{')).includes('$f.Close()'),'dialog stays open on rejection');
assert(prompt.includes("$skip.DialogResult='Cancel'"),'skip stays separate, saves nothing');
assert(prompt.includes('UseSystemPasswordChar'),'password eye kept');

// Login testers: real attempts, rejected only when endpoint recognised.
for(const fn of ['function Test-HuaweiLogin','function Test-ZteLogin','function Test-ModemLogin'])
  assert(bat.includes(fn),fn);
const hw=bat.slice(bat.indexOf('function Test-HuaweiLogin'),bat.indexOf('function Test-ZteLogin'));
assert(hw.includes('/api/webserver/SesTokInfo')&&hw.includes('/api/user/login'),'Huawei real login attempt');
assert(hw.includes("kind='rejected'")&&hw.includes("kind='unknown'"),'Huawei rejected vs unknown');
assert(!hw.includes('mac-filter'),'login check changes no modem setting');
const zte=bat.slice(bat.indexOf('function Test-ZteLogin'),bat.indexOf('function Test-ModemLogin'));
assert(zte.includes("goformId='LOGIN'"),'ZTE real login attempt');
assert(zte.includes("kind='rejected'")&&zte.includes("kind='unknown'"),'ZTE rejected vs unknown');
const both=bat.slice(bat.indexOf('function Test-ModemLogin'),bat.indexOf('function Invoke-HuaweiMacFilter'));
assert(both.includes("kind='unreachable'"),'unreachable distinct');
assert(both.includes('فلا نقول إن كلمة المرور خاطئة ولم تُحفظ'),'unknown never claims password wrong');
assert(both.indexOf('Test-HuaweiLogin')<both.indexOf('Test-ZteLogin'),'both adapters tried');
console.log('v2134 modem password check OK');
