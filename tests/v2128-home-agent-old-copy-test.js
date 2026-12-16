const fs=require('fs'),assert=require('assert');
const bat=fs.readFileSync(__dirname+'/../assistant/home-agent.bat','utf8');
const idx=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(idx.includes("APP_VERSION='2.1.32'"));
assert(idx.includes('assistant/home-agent.bat?v=2.1.32'));
// Installer stops the old hidden copy before copying/starting the new one
assert(bat.includes('function Stop-OldAgent'));
assert(bat.includes("Get-CimInstance Win32_Process"));
assert(bat.includes("$_.CommandLine -like ('*'+$InstalledBat+'*')"));
assert(bat.includes('Stop-Process -Id $pr.ProcessId -Force'));
assert(bat.indexOf('    Stop-OldAgent') < bat.indexOf('Copy-Item -LiteralPath $env:HA_SELF'),'stop old before copy');
// Versioned mutex: an old copy can never block the new one
assert(bat.includes("'HomeAgent-v5'"));
assert(!bat.includes("'HomeAgent')"),'old mutex name gone');
// Hidden start goes through the bat itself, no long iex command line
assert(bat.includes("& '$InstalledBat'"));
assert(!bat.split('\n').find(l=>l.includes('$psArgs=')).includes('iex'),'autostart args carry no iex');
assert(bat.includes("$env:HOME_AGENT_MODE='+$q+'hidden'"));
// Heartbeat errors are logged, not swallowed; TLS 1.2 pinned
assert(bat.includes("Log ('heartbeat error: '"));
assert(bat.includes('SecurityProtocolType]::Tls12'));
assert(bat.includes("'home-agent-5'"));
// CRLF preserved, placeholders still present in template
assert(bat.includes('\r\n'));
assert(bat.includes('__PROJECT__')&&bat.includes('__AGENT_ID__'));
console.log('v2128 home agent old-copy OK');
