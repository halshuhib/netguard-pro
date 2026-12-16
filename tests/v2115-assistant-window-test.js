const fs=require('fs');
const idx=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const bat=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/assistant/hisn-assistant.bat','utf8');
const a=(x,m)=>{if(!x)throw new Error(m)};
a(idx.includes("APP_VERSION='2.1.16'"),'version');
a(idx.includes("hisn-assistant.bat?v=2116"),'fresh assistant fetch');
// Downloaded .bat must be CRLF or cmd.exe can flash-close it.
a(idx.includes(".replace(/\\r\\n/g,'\\n').replace(/\\n/g,'\\r\\n')"),'CRLF normalization on download');
// Wrapper pauses unconditionally (not only on errorlevel 1) with a result.
a(bat.includes('set "HISN_RC=%ERRORLEVEL%"'),'captures exit code');
a(bat.includes('النتيجة: نجاح')&&bat.includes('النتيجة: لم يكتمل'),'wrapper result banner');
a(!bat.includes('if errorlevel 1 ('),'pause is not gated on errorlevel');
a((bat.match(/pause >nul/g)||[]).length>=1,'unconditional pause present');
// No silent auto-close, no mid-result Read-Host gate in PowerShell.
a(!bat.includes('Start-Sleep -Seconds 10'),'no 10s auto-close');
a(!bat.includes('window closes in 10 seconds'),'no auto-close wording');
// Terminating errors print FAILED + reason + next step and exit 1.
a(bat.includes('trap {')&&bat.includes('النتيجة: لم يكتمل')&&bat.includes('السبب: توقف المساعد قبل أن ينتهي. $($_.Exception.Message)'),'trap failure banner');
// Final outcome is explicit with reason and next step, coded for wrapper.
a(bat.includes('النتيجة: لم يكتمل')&&bat.includes('$sendReason')&&bat.includes('exit 2'),'not-sent banner with reason');
a(bat.includes('النتيجة: نجاح مع تنبيهات'),'sent-with-warnings banner');
a(bat.includes('الكمبيوتر غير متصل بشبكة البيت'),'no-gateway is explicit problem');
console.log('v2115 assistant window OK');
