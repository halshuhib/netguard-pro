const fs=require('fs');const s=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const a=(x,m)=>{if(!x)throw new Error(m)};
a(s.includes("APP_VERSION='2.1.14'"),'version');
a(s.includes('نتيجة فحص اتصالك')&&s.includes('لم يعطنا نوع الاتصال'),'scan result');
a(s.includes('deadlineAt: Date.now()+DISCOVER_TIMEOUT_MS'),'all commands deadline');
a(s.includes('فلم يُنفَّذ هذا الأمر على مودمك'),'explicit fail');
a(s.includes('ngFetchTimeout')&&s.includes('speed-no-evidence'),'speed timeout evidence');
a(s.includes('انتهت مهلة 30 دقيقة دون وصول نتيجة المساعد'),'assistant expiry');
console.log('v2114 wait lifecycle OK');
