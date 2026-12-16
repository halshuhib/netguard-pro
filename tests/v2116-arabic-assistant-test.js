// v2.1.16 مساعد ويندوز عربي مبسط: 4 خطوات مرقمة، بلا سؤال حفظ بيانات
// دخول المودم، سؤال Enter واحد عند الحاجة، نتيجة نهائية عربية، نافذة
// تبقى مفتوحة، CRLF، وHuawei OptiXstar LG8245X6-10 دعم جزئي صريح.
const fs=require('fs');
const root=process.env.HOME+'/workspace/projects/netguard-pro/';
const idx=fs.readFileSync(root+'index.html','utf8');
const batBuf=fs.readFileSync(root+'assistant/hisn-assistant.bat');
const bat=batBuf.toString('utf8');
const a=(x,m)=>{if(!x)throw new Error(m)};
// Version + fresh assistant fetch.
a(idx.includes("APP_VERSION='2.1.16'"),'version 2.1.16');
a(idx.includes("hisn-assistant.bat?v=2116"),'fresh assistant fetch v2116');
a(bat.includes('الإصدار 2.1.16'),'assistant shows 2.1.16');
a(bat.includes('assistantVersion="2.1.16"'),'payload assistantVersion');
// CRLF: repo file itself and download normalization.
const lf=(batBuf.toString('binary').match(/\n/g)||[]).length;
const crlf=(batBuf.toString('binary').match(/\r\n/g)||[]).length;
a(lf>0&&lf===crlf,'bat file is CRLF on every line ('+crlf+'/'+lf+')');
a(idx.includes(".replace(/\\r\\n/g,'\\n').replace(/\\n/g,'\\r\\n')"),'CRLF normalization on download');
// Four numbered Arabic steps, in order.
const steps=['الخطوة 1 من 4: التأكد أن الكمبيوتر متصل بشبكة البيت',
 'الخطوة 2 من 4: البحث عن الأجهزة المتصلة',
 'الخطوة 3 من 4: التعرف على المودم',
 'الخطوة 4 من 4: إرسال النتيجة إلى حسابك'];
let pos=-1;
steps.forEach(s=>{const i=bat.indexOf(s);a(i>pos,'step in order: '+s);pos=i;});
// No modem-credential question in the main path.
a(!bat.includes('Save your modem login'),'no credential save question (EN)');
a(!bat.includes('Modem password')&&!bat.includes('Modem username'),'no credential fields');
a(!bat.includes('ConvertFrom-SecureString'),'no credential storage code');
a(bat.includes('لن نطلب كلمة مرور المودم أبداً'),'explicit no modem password');
a(bat.includes('"forget"'),'forget path kept for previously saved credential');
// Exactly one simple question, Enter to continue, only when needed.
a((bat.match(/Read-Host/g)||[]).length===1,'exactly one Read-Host question');
a(bat.includes('اضغط Enter للمتابعة'),'Enter to continue wording');
a(bat.indexOf('Read-Host')>bat.indexOf('if (-not $net.gateway'),'question only when no home connection');
// Arabic final result: success / incomplete + reason + next step, window stays.
a(bat.includes('النتيجة: نجاح'),'arabic success result');
a(bat.includes('النتيجة: لم يكتمل'),'arabic incomplete result');
a(bat.includes('السبب:')&&bat.includes('الخطوة التالية:'),'reason and next step');
a(bat.includes('هذه النافذة تبقى مفتوحة ولن تغلق وحدها'),'window stays open wording');
a((bat.match(/pause >nul/g)||[]).length>=2,'unconditional pause in wrapper');
a(bat.includes('trap {')&&bat.includes('exit 1')&&bat.includes('exit 2')&&bat.includes('exit 0'),'exit codes 0/1/2 kept');
a(!bat.includes('RESULT:')&&!bat.includes('Welcome to')&&!bat.includes('Step 1 of 4'),'no English user banners left');
// Huawei OptiXstar LG8245X6-10: explicit partial, read/link, no control promise.
a(bat.includes("LG8245X6-10"),'assistant recognises LG8245X6-10');
a(bat.includes('دعم جزئي: قراءة وربط الشبكة والأجهزة فقط، دون وعد بالتحكم بالمودم'),'assistant partial note');
a(bat.includes('modemSupport')&&bat.includes('modemSupportNote'),'payload support fields');
a(idx.includes("'OptiXstar LG8245X6-10','fiber','partial'"),'supported list partial entry');
a(idx.includes('دعم جزئي صريح: قراءة وربط'),'supported list partial note');
a(idx.includes('OptiXstar LG8245X6-10 (دعم جزئي: قراءة وربط)'),'wizard option partial');
a(!idx.includes("'OptiXstar LG8245X6-10','fiber','full'"),'never claimed full support');
// Improved identification: specific patterns before generic, title/server/dns hints.
a(bat.indexOf("LG8245X6-10")<bat.indexOf("H1[0-9]{2}"),'specific model pattern before generic');
a(bat.includes("Headers['Server']")&&bat.includes('<title>'),'title/server hints');
a(bat.includes('Find-ModemModel ([string]$gwDevice.name)'),'gateway DNS name hint');
// Link-code handoff untouched.
a(bat.includes('__HISN_LINK_CODE__'),'link code placeholder kept');
a(bat.includes('assistantLinks/$linkCode'),'firestore link send kept');
console.log('v2116 arabic assistant OK');
