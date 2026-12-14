@echo off
chcp 65001 >nul
title Hisn Al-Shabaka Assistant
set "HISN_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=Get-Content -LiteralPath $env:HISN_SELF -Raw -Encoding UTF8; iex (($c -split ('#PS'+'START'),2)[1])"
exit /b
#PSSTART
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { [Console]::InputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$OutputEncoding = [System.Text.Encoding]::UTF8
function Esc($v){ if($null -eq $v){return ''}; return ([string]$v).Replace('&','&amp;').Replace('<','&lt;').Replace('>','&gt;') }
Write-Host ""
Write-Host "  Welcome to Hisn Al-Shabaka Assistant" -ForegroundColor Cyan
Write-Host "  We read your real network from this PC: network name and connected devices."
Write-Host "  No install. No browsing content. Nothing is sent without your OK."
Write-Host ""

# --- 1) Wi-Fi info (real SSID from Windows) ---
$ssid=""; $signal=""; $radio=""; $rx=""; $tx=""
$wlan = netsh wlan show interfaces 2>$null
foreach ($line in $wlan) {
  if ($line -match '^\s*SSID\s*:\s*(.+)$' -and $line -notmatch 'BSSID') { $ssid=$Matches[1].Trim() }
  if ($line -match '^\s*Signal\s*:\s*(.+)$') { $signal=$Matches[1].Trim() }
  if ($line -match '^\s*Radio type\s*:\s*(.+)$') { $radio=$Matches[1].Trim() }
  if ($line -match 'Receive rate.*:\s*(.+)$') { $rx=$Matches[1].Trim() }
  if ($line -match 'Transmit rate.*:\s*(.+)$') { $tx=$Matches[1].Trim() }
}
$cfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1
$myIp=""; $gateway=""; $dns=""
if ($cfg) {
  $myIp=($cfg.IPv4Address | Select-Object -First 1).IPAddress
  $gateway=($cfg.IPv4DefaultGateway | Select-Object -First 1).NextHop
  $dns=($cfg.DNSServer.ServerAddresses -join ", ")
}
if (-not $ssid) { $ssid="(wired / no Wi-Fi)" }
Write-Host "  Your network   : $ssid" -ForegroundColor Green
if ($signal) { Write-Host "  Signal         : $signal  $radio" }
Write-Host "  This PC        : $myIp"
Write-Host "  Gateway        : $gateway"
Write-Host ""
Write-Host "  Looking for connected devices (about 10 seconds)..."

# --- 2) Ping sweep /24 then ARP ---
$devices=@()
if ($myIp -match '^(\d+\.\d+\.\d+)\.') {
  $base=$Matches[1]; $pings=@()
  foreach ($i in 1..254) { $p=New-Object System.Net.NetworkInformation.Ping; $pings+=$p.SendPingAsync("$base.$i",700) }
  [System.Threading.Tasks.Task]::WaitAll($pings,6000) | Out-Null
  $seen=@{}
  foreach ($line in (arp -a)) {
    if ($line -match '^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F-]{17})\s+(\w+)') {
      $ip=$Matches[1]; $mac=$Matches[2].ToUpper()
      if ($ip -notlike "$base.*" -or $ip -like "*.255" -or $mac -eq "FF-FF-FF-FF-FF-FF") { continue }
      if ($seen.ContainsKey($mac)) { continue }
      $seen[$mac]=$true; $name=""
      try { $t=[System.Net.Dns]::GetHostEntryAsync($ip); if ($t.Wait(600)) { $name=$t.Result.HostName } } catch {}
      $role=""; if ($ip -eq $gateway) { $role="gateway" } elseif ($ip -eq $myIp) { $role="this-pc" }
      $devices += [PSCustomObject]@{ ip=$ip; mac=($mac -replace '-',':'); name=$name; role=$role }
    }
  }
}
$devices=@($devices | Sort-Object { [version]$_.ip })
Write-Host ""
Write-Host "  Found $($devices.Count) connected device(s):" -ForegroundColor Green
foreach ($d in $devices) {
  $label=if($d.name){$d.name}else{"(no name)"}
  $tag=if($d.role -eq "gateway"){"  <- gateway / hotspot"}elseif($d.role -eq "this-pc"){"  <- this PC"}else{""}
  Write-Host ("   {0,-16} {1}  {2}{3}" -f $d.ip,$d.mac,$label,$tag)
}

# --- 3) Try to recognise the modem model (local only, best effort) ---
$modemModel=""; $modemBrand=""
if ($gateway) {
  Write-Host ""
  Write-Host "  Trying to recognise your modem..."
  $urls=@("http://$gateway/api/device/information","http://$gateway/")
  foreach ($u in $urls) {
    try {
      $r=Invoke-WebRequest -Uri $u -TimeoutSec 4 -UseBasicParsing
      $body=[string]$r.Content
      if ($body -match '<DeviceName>([^<]+)</DeviceName>') { $modemModel=$Matches[1].Trim() }
      if (-not $modemModel -and $body -match '(H1[0-9]{2}-[0-9]{3}|MC8[0-9]{2}[A-Z]?|Deco [A-Z0-9]+|Archer [A-Z0-9]+)') { $modemModel=$Matches[1] }
      if ($body -match '(?i)huawei|brovi') { $modemBrand="Huawei/Brovi" }
      elseif ($body -match '(?i)zte') { $modemBrand="ZTE" }
      elseif ($body -match '(?i)tp-link|tplink') { $modemBrand="TP-Link" }
      elseif ($body -match '(?i)nokia') { $modemBrand="Nokia" }
      if ($modemModel) { break }
    } catch {}
  }
  if ($modemModel -or $modemBrand) { Write-Host "  Your modem: $modemBrand $modemModel" -ForegroundColor Green }
  else { Write-Host "  Modem model not recognised automatically - see the sticker on it." -ForegroundColor Yellow }
}

# --- 5) Local Arabic report + import file ---
$now=Get-Date -Format "yyyy-MM-dd HH:mm"
$nowIso=(Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$rows=($devices | ForEach-Object {
  $n=if($_.name){Esc $_.name}else{"جهاز بلا اسم"}
  $r=if($_.role -eq "gateway"){"بوابة الشبكة / نقطة الاتصال"}elseif($_.role -eq "this-pc"){"هذا الكمبيوتر"}else{"متصل معك"}
  "<tr><td>$n</td><td dir=ltr>$(Esc $_.ip)</td><td dir=ltr>$(Esc $_.mac)</td><td>$r</td></tr>"
}) -join "`n"
$html=@"
<!DOCTYPE html><html lang=ar dir=rtl><meta charset=utf-8>
<title>شبكتك الحقيقية — مساعد حِصن الشبكة</title>
<style>body{font-family:Segoe UI,Tahoma,sans-serif;background:#0a1628;color:#e8f4f4;max-width:760px;margin:30px auto;padding:0 16px}
.card{background:#10203a;border:1px solid #1d3a5f;border-radius:18px;padding:22px;margin:14px 0}
table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #1d3a5f;text-align:right}
.big{font-size:1.6rem;font-weight:800;color:#14d8d8}.muted{color:#9db8c8}</style>
<div class=card><div class=big>🌿 شبكتك الحقيقية الآن</div>
<p>أنت متصل بشبكة: <strong>$(Esc $ssid)</strong> $(if($signal){"· الإشارة $(Esc $signal)"})<br>
عنوان جهازك: <span dir=ltr>$(Esc $myIp)</span> · بوابة الشبكة: <span dir=ltr>$(Esc $gateway)</span>
$(if($modemModel -or $modemBrand){"<br>مودمك كما تعرفنا عليه: <strong>$(Esc $modemBrand) $(Esc $modemModel)</strong>"})<br>
<span class=muted>فحص محلي على جهازك بتاريخ $now — لم يُجمع أي محتوى تصفح، ولم يُرسل شيء دون موافقتك.</span></p></div>
<div class=card><h3>الأجهزة المتصلة معك ($($devices.Count))</h3>
<table><tr><th>الجهاز</th><th>العنوان</th><th>المعرف</th><th>الدور</th></tr>$rows</table>
<p class=muted>جهاز لا تعرفه؟ غيّر كلمة مرور شبكتك أو نقطة اتصالك، ثم أعد تشغيل المساعد.</p></div>
<div class=card><h3>خطوتك التالية</h3>
<p>فتحنا لك هذا التقرير والمنصة تلقائياً. إن وافقت في نافذة المساعد على الإرسال (سؤال واحد فقط)، ستظهر شبكتك وأجهزتك في لوحتك بحِصن الشبكة.
وإن لم ينجح الإرسال، ستجد ملف <strong>hisn-network.json</strong> على سطح مكتبك:
افتح المنصة واضغط «استيراد نتيجة المساعد» واختر الملف.</p>
<p class=muted>حدود صادقة: هذا المساعد يقرأ شبكتك ولا يتحكم بالمودم بعد؛ التحكم الفعلي يحتاج اختباراً على مودمك الحقيقي، ولم يُختبر هذا المساعد على كل المودمات.</p></div></html>
"@
$report=Join-Path $env:TEMP "hisn-report.html"
$html | Out-File -FilePath $report -Encoding UTF8
$payload=@{
  format="hisn-assistant"; version=1; scannedAt=$nowIso
  ssid=$ssid; signal=$signal; radio=$radio; gatewayIp=$gateway; myIp=$myIp
  modemBrand=$modemBrand; modemModel=$modemModel
  devices=@($devices | ForEach-Object { @{ ip=$_.ip; mac=$_.mac; name=$_.name; role=$_.role } })
}
$desktop=[Environment]::GetFolderPath("Desktop")
$jsonPath=Join-Path $desktop "hisn-network.json"
($payload | ConvertTo-Json -Depth 6) | Out-File -FilePath $jsonPath -Encoding UTF8
Start-Process $report
Start-Process "https://halshuhib.github.io/netguard-pro/?v=159"
Write-Host ""
Write-Host "  Your Arabic report and the Hisn platform opened automatically."
Write-Host "  Import file saved on your Desktop: hisn-network.json"

# --- 6) Optional: link to your Hisn account (technical data only, with consent) ---
Write-Host ""
Write-Host "  Optional: send ONLY technical data to your Hisn account:"
Write-Host "  network name, gateway, device list, modem model if known."
Write-Host "  Never modem password. Never browsing content."
$send=Read-Host "  Send to your account? Type y for yes, anything else for no"
if ($send -ne "y") { Write-Host "  OK - nothing was sent. Your report is open. Bye."; return }
$email=Read-Host "  Your platform email"
$secure=Read-Host "  Your platform password (not saved)" -AsSecureString
$password=[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
$apiKey="AIzaSyCQn4_1kDLx8zMziViefPHgoYUcWTX5bZY"
$project="netguard-pro-5e206"
try {
  $headers=@{ Referer="https://halshuhib.github.io/netguard-pro/" }
  $authBody=@{ email=$email; password=$password; returnSecureToken=$true } | ConvertTo-Json
  $auth=Invoke-RestMethod -Method Post -Uri "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$apiKey" -Body $authBody -ContentType "application/json" -Headers $headers
  $uid=$auth.localId; $idToken=$auth.idToken
  $authHeaders=@{ Authorization="Bearer $idToken"; Referer="https://halshuhib.github.io/netguard-pro/" }
  $base="https://firestore.googleapis.com/v1/projects/$project/databases/(default)/documents"
  $doc=Invoke-RestMethod -Method Get -Uri "$base/tenants/$uid" -Headers $authHeaders
  $state=@{}
  if ($doc.fields.state.stringValue) { $state=$doc.fields.state.stringValue | ConvertFrom-Json }
  $devList=@($devices | ForEach-Object {
    @{ id=("dev_"+($_.mac -replace ':','')); name=$(if($_.name){$_.name}else{"جهاز "+$_.ip});
       personName=""; ip=$_.ip; mac=$_.mac; group=$(if($_.role -eq "gateway"){"home"}else{"family"});
       status="online"; limitMbps=0; usedGb=0; source="assistant"; lastSeen=$nowIso }
  })
  $state | Add-Member -NotePropertyName discoveredNetwork -NotePropertyValue $payload -Force
  $existing=@(); if ($state.devices) { $existing=@($state.devices) }
  foreach ($d in $devList) {
    $found=$existing | Where-Object { $_.mac -eq $d.mac } | Select-Object -First 1
    if ($found) { $found.ip=$d.ip; $found.status="online" } else { $existing+=[PSCustomObject]$d }
  }
  $state | Add-Member -NotePropertyName devices -NotePropertyValue $existing -Force
  $stateJson=$state | ConvertTo-Json -Depth 12 -Compress
  if ($stateJson.Length -gt 780000) { throw "state-too-large" }
  $patch=@{ fields=@{
    state=@{ stringValue=$stateJson }
    updatedAt=@{ stringValue=$nowIso }
  } } | ConvertTo-Json -Depth 6
  Invoke-RestMethod -Method Patch -Uri "$base/tenants/$uid`?updateMask.fieldPaths=state&updateMask.fieldPaths=updatedAt" -Headers $authHeaders -Body $patch -ContentType "application/json" | Out-Null
  Write-Host "  Done - your network and devices are now in your Hisn dashboard." -ForegroundColor Green
} catch {
  Write-Host "  Direct send did not work - your data is safe on this PC." -ForegroundColor Yellow
  Write-Host "  In the platform use Import assistant result and pick hisn-network.json from Desktop."
}
$password=$null; [GC]::Collect()
Write-Host ""
Write-Host "  Thank you. Assistant finished."
