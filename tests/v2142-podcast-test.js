// v2.1.42 زر البودكاست نُسخ في v2.1.43: التشغيل صار داخل الصفحة من
// Spotify بلا روابط اجتماعية. هذا الملف يوجّه للاختبار الحالي حتى
// لا تبقى توقعات قديمة (روابط إنستغرام/فيسبوك) خضراء كذباً.
const {execFileSync}=require('child_process'),path=require('path');
execFileSync(process.execPath,[path.join(__dirname,'v2143-podcast-spotify-test.js')],{stdio:'inherit'});
console.log('v2142-podcast-test: superseded by v2143-podcast-spotify-test');
