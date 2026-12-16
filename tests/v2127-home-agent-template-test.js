const fs=require('fs'),assert=require('assert');
const bat=fs.readFileSync(__dirname+'/../assistant/home-agent.bat','utf8');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(idx.includes("APP_VERSION='2.1.33'"));
assert(idx.includes('assistant/home-agent.bat?v=2.1.33'));
assert(idx.includes(".split('__PROJECT__').join(PROJECT)"));
assert(idx.includes(".split('__PORTAL__').join(PORTAL)"));
assert(idx.includes(".split('__FORMAT__').join(FORMAT)"));
assert(idx.includes('template-placeholder:'),'leftover placeholder guard');
// Simulate generation from the real template
let tpl=bat.split('__AGENT_ID__').join('test-agent-id').split('__PROJECT__').join('netguard-pro-5e206')
  .split('__API_KEY__').join('test-key').split('__PORTAL__').join('https://halshuhib.github.io/netguard-pro/')
  .split('__APP_NAME__').join('حِصن الشبكة').split('__INSTALL_NAME__').join('HisnAlShabaka')
  .split('__FORMAT__').join('hisn-assistant');
assert(!/__[A-Z_]+__/.test(tpl),'no placeholder remains');
assert(tpl.includes('netguard-pro-5e206'));
assert(tpl.includes('https://halshuhib.github.io/netguard-pro/'));
console.log('v2127 home agent template OK');
