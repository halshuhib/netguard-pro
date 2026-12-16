const fs=require('fs'),assert=require('assert');const s=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(s.includes("window.APP_VERSION='2.1.24'"));
assert(s.includes('id="homeAgentShortcutBtn"'));
assert(s.includes("document.getElementById('tab-devices')"));
assert(!s.includes("var host=KIND==='hisn'?document.getElementById('tab-gateway')"));
assert(s.includes('خطوة واحدة'));
assert(s.includes('▶️ تشغيل مساعد المنزل'));
console.log('v2122 home agent visible ok');
