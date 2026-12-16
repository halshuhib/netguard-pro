const fs=require('fs'),assert=require('assert');const s=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(s.includes("window.APP_VERSION='2.1.22'"));
assert(s.includes('id="homeAgentShortcutBtn"'));
assert(s.includes("document.getElementById('tab-devices')"));
assert(!s.includes("var host=KIND==='hisn'?document.getElementById('tab-gateway')"));
assert(s.includes('أعلى صفحة «إدارة الأجهزة»'));
assert(s.includes('⬇️ تثبيت مساعد المنزل المخفي'));
console.log('v2122 home agent visible ok');
