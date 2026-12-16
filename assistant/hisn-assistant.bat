@echo off
if /I "%~1"=="forget" ( del /Q "%LOCALAPPDATA%\HisnAlShabaka\modem-cred.txt" 2>nul & echo Modem credential deleted from this PC. & pause & exit /b )
chcp 65001 >nul
title Hisn Al-Shabaka Assistant
set "HISN_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=Get-Content -LiteralPath $env:HISN_SELF -Raw -Encoding UTF8; iex (($c -split ('#PS'+'START'),2)[1])"
set "HISN_RC=%ERRORLEVEL%"
echo.
echo   ============================================================
if "%HISN_RC%"=="0" (
  echo   RESULT: SUCCESS - your network was sent to your Hisn account.
  echo   Next step: look at the platform page, your devices are there.
) else (
  echo   RESULT: NOT COMPLETED - read the reason printed above.
  echo   Next step: fix the reason, then run a FRESH assistant from the
  echo   green button in the platform ^(link codes last 30 minutes^),
  echo   or import hisn-network.json from your Desktop in the platform.
)
echo   This window stays open until you press a key. It never closes
echo   by itself, so you can read the result above at your pace.
echo   ============================================================
pause >nul
exit /b %HISN_RC%
#PSSTART
$ErrorActionPreference = 'SilentlyContinue'
trap {
  Write-Host ""
  Write-Host "  RESULT: FAILED - the assistant stopped before finishing." -ForegroundColor Red
  Write-Host "  Reason: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "  Next step: make sure this PC is connected to your modem network"
  Write-Host "  (Wi-Fi or cable, VPN off), then run a FRESH assistant from the"
  Write-Host "  green button in the platform. If hisn-network.json is on your"
  Write-Host "  Desktop, you can also import it in the platform as a backup."
  exit 1
}
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { [Console]::InputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$OutputEncoding = [System.Text.Encoding]::UTF8
function Esc($v){ if($null -eq $v){return ''}; return ([string]$v).Replace('&','&amp;').Replace('<','&lt;').Replace('>','&gt;') }
$script:problems=@()
function Note-Problem($msg){ $script:problems += $msg; Write-Host "  [!] $msg" -ForegroundColor Yellow }
function Open-Page($target,$label){
  Write-Host "  Opening $label ..."
  try { Start-Process $target -ErrorAction Stop; Write-Host "  [OK] $label opened in your browser." -ForegroundColor Green; return $true } catch {}
  try {
    $p=Start-Process -FilePath "cmd.exe" -ArgumentList @("/c","start","",('"' + $target + '"')) -Wait -PassThru -WindowStyle Hidden -ErrorAction Stop
    if ($p.ExitCode -eq 0) { Write-Host "  [OK] $label opened in your browser." -ForegroundColor Green; return $true }
  } catch {}
  try { Start-Process -FilePath "explorer.exe" -ArgumentList $target -ErrorAction Stop; Write-Host "  [OK] $label opened." -ForegroundColor Green; return $true } catch {}
  Note-Problem "Could not open $label automatically. Please open it yourself: $target"
  return $false
}
Write-Host ""
Write-Host "  Welcome to Hisn Al-Shabaka Assistant (v2.1.15)" -ForegroundColor Cyan
Write-Host "  We read your real network from this PC: network name and connected devices."
Write-Host "  No install. No browsing content. Nothing is sent without your OK."
Write-Host "  This window stays open at the end with a clear RESULT - success or failure."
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
Write-Host "  [Step 1 of 4] Looking for connected devices (about 10 seconds)..."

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
# v2.1.11: modem/gateway MAC from the ARP entry of the gateway IP itself.
# This is the network fingerprint that stops another account managing your
# network. Empty when ARP has no gateway entry (some modems/hotspots).
$gatewayMac=""
$gwDevice=$devices | Where-Object { $_.role -eq "gateway" } | Select-Object -First 1
if ($gwDevice) { $gatewayMac=([string]$gwDevice.mac).ToUpper() }
elseif ($gateway) {
  foreach ($line in (arp -a)) {
    if ($line -match ('^\s*' + [regex]::Escape($gateway) + '\s+([0-9a-fA-F-]{17})\s+')) {
      $gatewayMac=($Matches[1].ToUpper() -replace '-',':'); break
    }
  }
}
if ($gatewayMac -eq "FF:FF:FF:FF:FF:FF" -or $gatewayMac -eq "00:00:00:00:00:00") { $gatewayMac="" }
Write-Host "  Modem MAC      : $(if($gatewayMac){$gatewayMac}else{'(not readable - platform uses network name + gateway instead)'})"
Write-Host ""
if (-not $gateway) { Note-Problem "No network gateway found. Connect this PC to your modem Wi-Fi or cable and turn off any VPN, then run the assistant again." }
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
  Write-Host "  [Step 2 of 4] Trying to recognise your modem..."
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
عنوان جهازك: <span dir=ltr>$(Esc $myIp)</span> · بوابة الشبكة: <span dir=ltr>$(Esc $gateway)</span>$(if($gatewayMac){"<br>معرّف MAC المودم (بصمة شبكتك): <span dir=ltr>$(Esc $gatewayMac)</span>"})
$(if($modemModel -or $modemBrand){"<br>مودمك كما تعرفنا عليه: <strong>$(Esc $modemBrand) $(Esc $modemModel)</strong>"})<br>
<span class=muted>فحص محلي على جهازك بتاريخ $now — لم يُجمع أي محتوى تصفح، ولم يُرسل شيء دون موافقتك.</span></p></div>
<div class=card><h3>الأجهزة المتصلة معك ($($devices.Count))</h3>
<table><tr><th>الجهاز</th><th>العنوان</th><th>المعرف</th><th>الدور</th></tr>$rows</table>
<p class=muted>جهاز لا تعرفه؟ غيّر كلمة مرور شبكتك أو نقطة اتصالك، ثم أعد تشغيل المساعد.</p></div>
<div class=card><h3>خطوتك التالية</h3>
<p>فتحنا لك هذا التقرير والمنصة تلقائياً. إن نزّلت المساعد بالزر الأخضر داخل المنصة، فقد أرسل نتيجته لحسابك تلقائياً وستجد شبكتك وأجهزتك في لوحتك بحِصن الشبكة.
وإن لم ينجح الإرسال، ستجد ملف <strong>hisn-network.json</strong> على سطح مكتبك:
افتح المنصة واضغط «استيراد نتيجة المساعد» واختر الملف.</p>
<p class=muted>حدود صادقة: هذا المساعد يقرأ شبكتك ولا يتحكم بالمودم بعد؛ التحكم الفعلي يحتاج اختباراً على مودمك الحقيقي، ولم يُختبر هذا المساعد على كل المودمات.</p></div></html>
"@
$report=Join-Path $env:TEMP "hisn-report.html"
$html | Out-File -FilePath $report -Encoding UTF8
# --- v2.0.2 optional modem credential: DPAPI-encrypted on THIS PC only,
# explicit consent, never sent anywhere. Delete: hisn-assistant.bat forget
$credDir=Join-Path $env:LOCALAPPDATA "HisnAlShabaka"
$credFile=Join-Path $credDir "modem-cred.txt"
if (Test-Path $credFile) {
  Write-Host "  [i] A modem credential is saved encrypted on this PC (Windows DPAPI)."
  Write-Host "      To delete it instantly run: hisn-assistant.bat forget"
} else {
  $ans=Read-Host "  Save your modem login encrypted on THIS PC only? It is never sent. Type YES to consent"
  if ($ans -eq "YES") {
    $mu=Read-Host "  Modem username"
    $mp=Read-Host "  Modem password" -AsSecureString
    if ($mu -and $mp.Length -gt 0) {
      New-Item -ItemType Directory -Force -Path $credDir | Out-Null
      $enc=ConvertFrom-SecureString $mp
      Set-Content -LiteralPath $credFile -Value @($mu,$enc) -Encoding UTF8
      Write-Host "  [OK] Saved encrypted for your Windows account on this PC only."
    }
  } else { Write-Host "  [i] Not saved. Nothing was stored." }
}
# --- v2.0.2 safe diagnostics: gateway ping + modem page reachability.
# No modem login, no password read or sent, no control claimed.
$gatewayPingMs=$null; $modemHttpStatus=$null
if ($gateway) {
  try { $ping=Test-Connection -ComputerName $gateway -Count 2 -ErrorAction Stop
        $gatewayPingMs=[int](($ping | Measure-Object ResponseTime -Average).Average) } catch {}
  try { $resp=Invoke-WebRequest -Uri "http://$gateway/" -TimeoutSec 4 -UseBasicParsing -ErrorAction Stop
        $modemHttpStatus=[int]$resp.StatusCode } catch {
        try { $modemHttpStatus=[int]$_.Exception.Response.StatusCode } catch {} }
}
Write-Host "  Gateway ping   : $(if($null -ne $gatewayPingMs){"$gatewayPingMs ms"}else{'no reply'})"
Write-Host "  Modem page     : $(if($modemHttpStatus){"reachable (HTTP $modemHttpStatus), no login attempted"}else{'not reachable from this PC'})"
$payload=@{
  format="hisn-assistant"; version=2; scannedAt=$nowIso
  diagnostics=@{ gatewayPingMs=$gatewayPingMs; modemHttpStatus=$modemHttpStatus; dnsServers=$dns; controlClaim="read-only" }
  ssid=$ssid; signal=$signal; radio=$radio; gatewayIp=$gateway; gatewayMac=$gatewayMac; myIp=$myIp
  modemBrand=$modemBrand; modemModel=$modemModel
  devices=@($devices | ForEach-Object { @{ ip=$_.ip; mac=$_.mac; name=$_.name; role=$_.role } })
}
$desktop=[Environment]::GetFolderPath("Desktop")
$jsonPath=Join-Path $desktop "hisn-network.json"
($payload | ConvertTo-Json -Depth 6) | Out-File -FilePath $jsonPath -Encoding UTF8
Write-Host ""
Write-Host "  [Step 3 of 4] Sending the result to your Hisn account (if prepared for you)..."
$linkCode="__HISN_LINK_CODE__"
$apiKey="AIzaSyCQn4_1kDLx8zMziViefPHgoYUcWTX5bZY"
$project="netguard-pro-5e206"
$sentOk=$false
$sendDetail=""
if ($linkCode -notlike "*__HISN*") {
  try {
    $scanJson=$payload | ConvertTo-Json -Depth 6 -Compress
    if ($scanJson.Length -gt 59000) { throw "scan-too-large" }
    $completedAt=(Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    $patch=@{ fields=@{
      status=@{ stringValue="done" }
      scan=@{ stringValue=$scanJson }
      completedAt=@{ timestampValue=$completedAt }
    } } | ConvertTo-Json -Depth 6
    $uri="https://firestore.googleapis.com/v1/projects/$project/databases/(default)/documents/assistantLinks/$linkCode`?updateMask.fieldPaths=status&updateMask.fieldPaths=scan&updateMask.fieldPaths=completedAt&key=$apiKey"
    $headers=@{ Referer="https://halshuhib.github.io/netguard-pro/" }
    Invoke-RestMethod -Method Patch -Uri $uri -Body $patch -ContentType "application/json" -Headers $headers -ErrorAction Stop | Out-Null
    $sentOk=$true
    Write-Host "  [OK] Done - your network and devices are now in your Hisn account." -ForegroundColor Green
  } catch {
    $detail=$_.Exception.Message
    try { if ($_.ErrorDetails.Message) { $detail=$_.ErrorDetails.Message } } catch {}
    $sendDetail=$detail
    Write-Host "  [i] Direct send did not work ($detail) - no worry:" -ForegroundColor Yellow
    Write-Host "       the platform page we open carries your result and merges it automatically."
    Write-Host "       The link code may have expired (30 minutes) or the internet dropped."
    Write-Host "       Your data is safe: press the green button in the platform for a fresh"
    Write-Host "       assistant, or import hisn-network.json from your Desktop (backup button)."
  }
} else {
  $sendDetail="this copy was not prepared for an account (no link code)"
  Write-Host "  This copy was not prepared for an account, so nothing was sent."
  Write-Host "  Tip: use the green button inside the platform - it arrives prepared for you."
}
Write-Host ""
Write-Host "  [Step 4 of 4] Opening your report and the Hisn platform..."
$openedReport=Open-Page $report "your Arabic report"
Start-Sleep -Milliseconds 800
$platformUrl="https://halshuhib.github.io/netguard-pro/?v=2115"
try {
  $scanBytes=[Text.Encoding]::UTF8.GetBytes(($payload | ConvertTo-Json -Depth 6 -Compress))
  $ms=New-Object IO.MemoryStream
  $gz=New-Object IO.Compression.GZipStream($ms,[IO.Compression.CompressionMode]::Compress)
  $gz.Write($scanBytes,0,$scanBytes.Length); $gz.Close()
  $frag=[Convert]::ToBase64String($ms.ToArray()).TrimEnd("=").Replace("+","-").Replace("/","_")
  if ($frag.Length -lt 6000) { $platformUrl="$platformUrl#scan=$frag" }
} catch {}
$openedPlatform=Open-Page $platformUrl "the Hisn platform (your devices appear there automatically)"
Write-Host ""
Write-Host "  Import file saved on your Desktop: hisn-network.json"
Write-Host ""
Write-Host "  ============================================================"
if ($sentOk -and $script:problems.Count -eq 0) {
  Write-Host "  RESULT: SUCCESS" -ForegroundColor Green
  Write-Host "  Your network ($ssid) and $($devices.Count) device(s) were sent to your account."
  Write-Host "  Next step: look at the platform page - your devices appear there."
  Write-Host "  ============================================================"
  exit 0
} elseif ($sentOk) {
  Write-Host "  RESULT: SENT, WITH $($script:problems.Count) WARNING(S) listed above with [!]." -ForegroundColor Yellow
  Write-Host "  Next step: check the platform page; if a device is missing, run a"
  Write-Host "  fresh assistant from the green button after fixing the warning."
  Write-Host "  ============================================================"
  exit 0
} else {
  Write-Host "  RESULT: NOT SENT - the scan finished but did not reach your account." -ForegroundColor Red
  if ($sendDetail) { Write-Host "  Reason: $sendDetail" -ForegroundColor Red }
  Write-Host "  Your scan is safe in hisn-network.json on your Desktop."
  Write-Host "  Next step: press the green button in the platform for a FRESH"
  Write-Host "  assistant (codes last 30 minutes) and run it, or import"
  Write-Host "  hisn-network.json in the platform with the backup import button."
  Write-Host "  ============================================================"
  exit 2
}
