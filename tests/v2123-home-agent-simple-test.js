const fs=require('fs'),assert=require('assert');const s=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(s.includes("window.APP_VERSION='2.1.27'"));
assert(s.includes('خطوة واحدة: اضغط الزر، ثم افتح الملف الذي ينزّل'));
assert(s.includes('▶️ تشغيل مساعد المنزل'));
assert(!s.includes('⬇️ تثبيت مساعد المنزل المخفي'));
assert(!s.includes("confirmMsg('⚠️ تثبيت مساعد المنزل المخفي'"));
assert(s.includes("addEventListener('click',install)"));
console.log('v2123 home agent simple ok');
