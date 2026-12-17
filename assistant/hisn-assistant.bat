@echo off
chcp 65001 >nul
title مساعد حِصن الشبكة
if /I "%~1"=="forget" (
  del /Q "%LOCALAPPDATA%\HisnAlShabaka\modem-cred.txt" 2>nul
  echo تم حذف بيانات دخول المودم المحفوظة من هذا الكمبيوتر.
  echo اضغط أي مفتاح للإغلاق.
  pause >nul
  exit /b 0
)
set "HISN_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=Get-Content -LiteralPath $env:HISN_SELF -Raw -Encoding UTF8; iex (($c -split ('#PS'+'START'),2)[1])"
set "HISN_RC=%ERRORLEVEL%"
echo.
echo ============================================================
if "%HISN_RC%"=="0" (
  echo النتيجة: نجاح
  echo وصلت شبكتك إلى حسابك في حِصن الشبكة.
  echo الخطوة التالية: انظر إلى صفحة المنصة وستجد أجهزتك هناك.
) else (
  echo النتيجة: لم يكتمل
  echo اقرأ السبب والخطوة التالية في الأعلى بهدوء.
  echo يمكنك إعادة المحاولة بمساعد جديد من الزر الأخضر في المنصة.
)
echo هذه النافذة تبقى مفتوحة ولن تغلق وحدها.
echo اضغط أي مفتاح للإغلاق متى انتهيت من القراءة.
echo ============================================================
pause >nul
exit /b %HISN_RC%
#PSSTART
$ErrorActionPreference = 'SilentlyContinue'
trap {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Red
  Write-Host "النتيجة: لم يكتمل" -ForegroundColor Red
  Write-Host "السبب: توقف المساعد قبل أن ينتهي. $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "الخطوة التالية: تأكد أن الكمبيوتر متصل بشبكة البيت، وأوقف VPN إن وجد،"
  Write-Host "ثم شغّل مساعداً جديداً من الزر الأخضر في المنصة."
  Write-Host "وإن وجدت ملف hisn-network.json على سطح المكتب، يمكنك استيراده في المنصة."
  Write-Host "============================================================" -ForegroundColor Red
  exit 1
}
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { [Console]::InputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$OutputEncoding = [System.Text.Encoding]::UTF8
function Esc($v){ if($null -eq $v){return ''}; return ([string]$v).Replace('&','&amp;').Replace('<','&lt;').Replace('>','&gt;') }
$script:problems=@()
function Note-Problem($msg){ $script:problems += $msg; Write-Host "  [تنبيه] $msg" -ForegroundColor Yellow }
function Open-Page($target,$label){
  Write-Host "  جارٍ فتح $label ..."
  try { Start-Process $target -ErrorAction Stop; Write-Host "  [تم] فتحنا $label في متصفحك." -ForegroundColor Green; return $true } catch {}
  try {
    $p=Start-Process -FilePath "cmd.exe" -ArgumentList @("/c","start","",('"' + $target + '"')) -Wait -PassThru -WindowStyle Hidden -ErrorAction Stop
    if ($p.ExitCode -eq 0) { Write-Host "  [تم] فتحنا $label في متصفحك." -ForegroundColor Green; return $true }
  } catch {}
  try { Start-Process -FilePath "explorer.exe" -ArgumentList $target -ErrorAction Stop; Write-Host "  [تم] فتحنا $label." -ForegroundColor Green; return $true } catch {}
  Note-Problem "لم نستطع فتح $label تلقائياً. افتحه بنفسك من فضلك: $target"
  return $false
}
function Get-NetInfo {
  $ssid=""; $bssid=""; $band=""; $signal=""; $radio=""; $rx=""; $tx=""
  $wlan = netsh wlan show interfaces 2>$null
  foreach ($line in $wlan) {
    if ($line -match '^\s*SSID\s*:\s*(.+)$' -and $line -notmatch 'BSSID') { $ssid=$Matches[1].Trim() }
    if ($line -match '^\s*BSSID\s*:\s*([0-9a-fA-F:]{17})') { $bssid=$Matches[1].ToUpper() }
    if ($line -match '^\s*Band\s*:\s*(.+)$') { $band=$Matches[1].Trim() }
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
  return [PSCustomObject]@{ ssid=$ssid; bssid=$bssid; band=$band; signal=$signal; radio=$radio; rx=$rx; tx=$tx; myIp=$myIp; gateway=$gateway; dns=$dns }
}

function Test-BssidFamily($a,$b){
  if(-not $a -or -not $b){return $false}
  $aa=([string]$a).ToUpper().Replace('-',':');$bb=([string]$b).ToUpper().Replace('-',':')
  if($aa -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$' -or $bb -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'){return $false}
  $pa=$aa.Split(':');$pb=$bb.Split(':')
  if(($pa[0..4] -join ':') -eq ($pb[0..4] -join ':')){return $true}
  if(($pa[0..3] -join ':') -eq ($pb[0..3] -join ':')){
    return ([Math]::Abs([Convert]::ToInt32($pa[4]+$pa[5],16)-[Convert]::ToInt32($pb[4]+$pb[5],16)) -le 16)
  }
  return $false
}
function Get-DiscoveredSsidNetworks($net,$gatewayMac){
  # Both modem SSIDs discovered automatically from visible networks
  # matched to the modem BSSID family; neighbours never leave this PC.
  # No password is asked here, so the panel list is home-agent's job and
  # an unread second network is reported explicitly, never invented.
  $networks=@();$seen=@{};$apNodes=@()
  $anchors=@();if($net.bssid){$anchors+=$net.bssid};if($gatewayMac){$anchors+=$gatewayMac}
  $cur=$null;$visible=@()
  foreach($line in (netsh wlan show networks mode=bssid 2>$null)){
    if($line -match '^SSID\s+\d+\s*:\s*(.*)$'){$cur=[PSCustomObject]@{name=$Matches[1].Trim();bssids=@()};if($cur.name){$visible+=$cur}}
    elseif($cur -and $line -match '^\s*BSSID\s+\d+\s*:\s*([0-9a-fA-F:]{17})'){$cur.bssids+=@([PSCustomObject]@{bssid=$Matches[1].ToUpper();band=''})}
    elseif($cur -and $cur.bssids.Count -gt 0 -and $line -match '^\s*Band\s*:\s*(.+)$'){$cur.bssids[$cur.bssids.Count-1].band=$Matches[1].Trim()}
  }
  if($net.ssid){$networks+=@([PSCustomObject]@{name=$net.ssid;band=$net.band;status='connected';source='netsh-connected'});$seen[$net.ssid.ToLower()]=$true}
  if($anchors.Count -gt 0){
    foreach($vis in $visible){
      $family=@($vis.bssids | Where-Object { $b=$_; @($anchors | Where-Object { Test-BssidFamily $b.bssid $_ }).Count -gt 0 })
      if($family.Count -eq 0){continue}
      if(-not $seen.ContainsKey($vis.name.ToLower())){
        $seen[$vis.name.ToLower()]=$true
        $networks+=@([PSCustomObject]@{name=$vis.name;band=$family[0].band;status='visible';source='netsh-visible-bssid-family'})
      }
      if($family.Count -gt 1){
        foreach($extra in $family[1..($family.Count-1)]){
          $apNodes+=@([PSCustomObject]@{name='';mac=$extra.bssid;ssid=$vis.name;band=$extra.band;source='netsh-visible';confidence='visible-bssid-candidate';status='visible';isExtender=$true})
        }
      }
    }
  }
  return [PSCustomObject]@{networks=@($networks);ssids=@($networks|ForEach-Object{$_.name});
    secondSsidUnread=[bool]($networks.Count -lt 2);ssidReadComplete=$false;apNodes=@($apNodes)}
}
function Find-ModemModel($text){
  if (-not $text) { return "" }
  if ($text -match 'LG8245X6-10') { return 'OptiXstar LG8245X6-10' }
  if ($text -match 'LG8245X6') { return 'OptiXstar LG8245X6' }
  if ($text -match 'HG8245Q2') { return 'OptiXstar HG8245Q2' }
  if ($text -match 'HG8245[A-Z0-9]*') { return ('OptiXstar ' + $Matches[0]) }
  if ($text -match 'OptiXstar\s*([A-Z]{2}[0-9]{4}[A-Z0-9-]*)') { return ('OptiXstar ' + $Matches[1]) }
  if ($text -match '(H155-381|H158-381|H122-373|H112-372|B535-235|B618s-22d|E5576)') { return $Matches[1] }
  if ($text -match '(MC888|MC801A|MC8[0-9]{2}[A-Z]?|Deco [A-Z0-9]+|Archer [A-Z0-9]+)') { return $Matches[1] }
  if ($text -match '<DeviceName>([^<]+)</DeviceName>') { return $Matches[1].Trim() }
  if ($text -match '(H1[0-9]{2}-[0-9]{3})') { return $Matches[1] }
  return ""
}

Write-Host ""
Write-Host "أهلاً بك في مساعد حِصن الشبكة (الإصدار 2.1.41)" -ForegroundColor Cyan
Write-Host "سنربط شبكة بيتك بحسابك في أربع خطوات بسيطة:"
Write-Host "  1) التأكد أن الكمبيوتر متصل بشبكة البيت"
Write-Host "  2) البحث عن الأجهزة المتصلة"
Write-Host "  3) التعرف على المودم"
Write-Host "  4) إرسال النتيجة إلى حسابك"
Write-Host "لا تثبيت، ولا محتوى تصفح، ولن نطلب كلمة مرور المودم أبداً."
Write-Host "هذه النافذة تبقى مفتوحة في النهاية حتى تقرأ النتيجة بهدوء."
Write-Host ""

# --- الخطوة 1: التأكد من اتصال الكمبيوتر بشبكة البيت ---
Write-Host "الخطوة 1 من 4: التأكد أن الكمبيوتر متصل بشبكة البيت ..." -ForegroundColor Cyan
$net = Get-NetInfo
if (-not $net.gateway -or -not $net.myIp) {
  Write-Host "  لم نجد اتصالاً بشبكة البيت بعد." -ForegroundColor Yellow
  $null = Read-Host "  وصّل الكمبيوتر بشبكة البيت بالواي فاي أو الكيبل، وأوقف VPN إن وجد، ثم اضغط Enter للمتابعة"
  $net = Get-NetInfo
}
$ssid=$net.ssid; $signal=$net.signal; $radio=$net.radio; $rx=$net.rx; $tx=$net.tx
$myIp=$net.myIp; $gateway=$net.gateway; $dns=$net.dns
if (-not $gateway -or -not $myIp) {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Red
  Write-Host "النتيجة: لم يكتمل" -ForegroundColor Red
  Write-Host "السبب: الكمبيوتر غير متصل بشبكة البيت، فلم نجد المودم." -ForegroundColor Red
  Write-Host "الخطوة التالية: وصّل الكمبيوتر بواي فاي البيت أو بكيبل من المودم،"
  Write-Host "وأوقف VPN إن وجد، ثم شغّل مساعداً جديداً من الزر الأخضر في المنصة."
  Write-Host "============================================================" -ForegroundColor Red
  exit 2
}
if (-not $ssid) { $ssid="(اتصال بالكيبل - بلا واي فاي)" }
Write-Host "  [تم] أنت متصل بشبكة: $ssid" -ForegroundColor Green
if ($signal) { Write-Host "  قوة الإشارة: $signal" }
Write-Host "  عنوان هذا الكمبيوتر: $myIp"
Write-Host "  عنوان المودم: $gateway"
Write-Host ""

# --- الخطوة 2: البحث عن الأجهزة المتصلة ---
Write-Host "الخطوة 2 من 4: البحث عن الأجهزة المتصلة بشبكتك، نحو عشر ثوانٍ ..." -ForegroundColor Cyan
$devices=@(); $scanDiag=$null
# Multi-source (2.1.41): ping sweep of gateway + PC /24, Windows neighbor
# cache AND arp -a merged by MAC. ARP-only used to be the only source, so
# a sleeping phone on the second SSID vanished. Presence is honest:
# confirmed = answered, arp-only = in network memory without a reply.
$bases=@(); foreach($cand in @($gateway,$myIp)){ if($cand -match '^(\d+\.\d+\.\d+)\.' -and $bases -notcontains $Matches[1]){$bases+=$Matches[1]} }
if ($bases.Count -gt 0) {
  $alive=@{}; $tasks=@{}
  foreach($base in $bases){ foreach ($i in 1..254) { $ip="$base.$i"; $p=New-Object System.Net.NetworkInformation.Ping; $tasks[$ip]=$p.SendPingAsync($ip,800) } }
  try{[System.Threading.Tasks.Task]::WaitAll(@($tasks.Values),7000) | Out-Null}catch{}
  foreach($ip in $tasks.Keys){ try{ if($tasks[$ip].IsCompleted -and $tasks[$ip].Result.Status -eq 'Success'){$alive[$ip]=$true} }catch{} }
  $byMac=@{}; $neighborCount=0; $arpCount=0
  $addDev={param($mac,$ip,$source,$confirmed)
    $m=([string]$mac).ToUpper().Replace('-',':')
    if($m -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$' -or $m -eq 'FF:FF:FF:FF:FF:FF' -or $m.StartsWith('01:00:5E')){return}
    if(-not $byMac.ContainsKey($m)){$byMac[$m]=[PSCustomObject]@{ip=$ip;mac=$m;confirmed=[bool]$confirmed;sources=@($source)};return}
    $e=$byMac[$m]; if($e.sources -notcontains $source){$e.sources+=@($source)}
    if($confirmed -or -not $e.confirmed){$e.ip=$ip}; if($confirmed){$e.confirmed=$true}
  }
  try{ foreach($nb in (Get-NetNeighbor -AddressFamily IPv4 -ErrorAction Stop)){
    $ip=[string]$nb.IPAddress; $inBase=$false; foreach($b in $bases){if($ip -like "$b.*"){$inBase=$true}}
    if($inBase -and $nb.LinkLayerAddress){ $neighborCount++; & $addDev $nb.LinkLayerAddress $ip 'neighbor' ([bool]$alive[$ip] -or [string]$nb.State -eq 'Reachable' -or $ip -eq $myIp) }
  } }catch{}
  foreach ($line in (arp -a)) {
    if ($line -match '^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F-]{17})\s+') {
      $ip=$Matches[1]; $mac=$Matches[2]
      $inBase=$false; foreach($b in $bases){if($ip -like "$b.*"){$inBase=$true}}
      if (-not $inBase -or $ip -like "*.255") { continue }
      $arpCount++; & $addDev $mac $ip 'arp' ([bool]$alive[$ip] -or $ip -eq $myIp)
    }
  }
  foreach($mac in $byMac.Keys){
    $e=$byMac[$mac]; $name=""
    try { $t=[System.Net.Dns]::GetHostEntryAsync($e.ip); if ($t.Wait(500)) { $name=$t.Result.HostName } } catch {}
    $role=""; if ($e.ip -eq $gateway) { $role="gateway" } elseif ($e.ip -eq $myIp) { $role="this-pc" }
    $devices += [PSCustomObject]@{ ip=$e.ip; mac=$mac; name=$name; role=$role; presence=$(if($e.confirmed){'confirmed'}else{'arp-only'}); sources=@($e.sources) }
  }
  $scanDiag=@{ pcIp=$myIp; pcSsid=$ssid; gatewayIp=$gateway; subnets=@($bases|ForEach-Object{"$_.0/24"}); lanOk=$true; pingTried=$tasks.Count; pingAlive=@($alive.Keys).Count; neighborCount=$neighborCount; arpCount=$arpCount; panel=@{attempted=$false;ok=$false;deviceCount=0;pages=@();error='one-time-assistant-no-panel';nextStep='مساعد المنزل الدائم يقرأ قائمة أجهزة المودم نفسه ببيانات محفوظة محلياً.'}; mergedCount=$devices.Count; confirmedCount=@($devices|Where-Object{$_.presence -eq 'confirmed'}).Count; panelCount=0; arpOnlyCount=@($devices|Where-Object{$_.presence -eq 'arp-only'}).Count }
}
$devices=@($devices | Sort-Object { [version]$_.ip })
# بصمة الشبكة: عنوان MAC الخاص بالمودم نفسه من جدول ARP.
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
$disc=Get-DiscoveredSsidNetworks $net $gatewayMac
if (@($disc.ssids).Count -gt 0) { Write-Host ("  [تم] شبكتا مودمك المكشوفتان تلقائياً: " + (@($disc.ssids) -join " + ") + $(if($disc.secondSsidUnread){" (الشبكة الثانية غير مقروءة بعد)"}else{""})) -ForegroundColor Green }
# --- Device identity: only what devices/modem actually announce ---
function Clean-DeviceName($v){
  $v=([string]$v).Trim()
  $v=$v -replace '\.(local|home|lan|home\.arpa)$',''
  if(-not $v -or $v -match '^\d+\.\d+\.\d+\.\d+$' -or $v -match 'in-addr\.arpa$' -or $v -eq 'localhost'){ return '' }
  if($v.Length -gt 80){ $v=$v.Substring(0,80) }
  return $v
}
$script:OuiMap=@{'001B63'='Apple';'3C15C2'='Apple';'A483E7'='Apple';'F01898'='Apple';'001124'='Apple';'0017F2'='Apple';'D8BB2C'='Apple';'5C3C27'='Samsung';'8C7712'='Samsung';'001632'='Samsung';'00E0FC'='Huawei';'4846FB'='Huawei';'001E10'='Huawei';'640980'='Xiaomi';'7811DC'='Xiaomi';'50C7BF'='TP-Link';'001D0F'='TP-Link';'0019C6'='ZTE';'34E0CF'='ZTE';'0026CE'='LG';'001C62'='LG';'001A80'='Sony';'AC9B0A'='Sony';'001E8C'='ASUS';'2C56DC'='ASUS';'001E58'='D-Link';'C83A35'='Tenda';'0014BF'='Linksys';'002275'='Belkin'}
function Get-DeviceType($name,$maker,$model,$role,$upnp){
  $hay=(($name+' '+$maker+' '+$model+' '+$upnp).ToLower())
  if($role -eq 'gateway'){ return 'مودم / بوابة شبكة' }
  if($role -eq 'this-pc'){ return 'كمبيوتر' }
  if($hay -match 'iphone'){ return 'آيفون' }
  if($hay -match 'ipad'){ return 'آيباد' }
  if($hay -match 'galaxy|android|redmi|poco|pixel|oneplus|honor'){ return 'جوال أندرويد' }
  if($hay -match 'smart.?tv|bravia|webos|tizen|\btv\b|MediaRenderer|MediaServer'){ return 'تلفاز / مشغل وسائط' }
  if($hay -match 'printer|laserjet|officejet'){ return 'طابعة' }
  if($hay -match 'camera|\bcam\b|nvr|dvr'){ return 'كاميرا / مسجل' }
  if($hay -match 'playstation|ps[45]\b|xbox|nintendo'){ return 'جهاز ألعاب' }
  if($hay -match 'macbook|imac|desktop|laptop|notebook'){ return 'كمبيوتر' }
  if($hay -match 'router|gateway|modem|InternetGatewayDevice'){ return 'راوتر / مودم' }
  if($hay -match 'watch'){ return 'ساعة ذكية' }
  return ''
}
# UPnP/SSDP: TVs, printers, routers and IoT often announce friendly name/model.
$script:UpnpByIp=@{}
try{
  $udp=New-Object System.Net.Sockets.UdpClient
  $udp.Client.ReceiveTimeout=700
  $msg="M-SEARCH * HTTP/1.1`r`nHOST: 239.255.255.250:1900`r`nMAN: `"ssdp:discover`"`r`nMX: 2`r`nST: ssdp:all`r`n`r`n"
  $bytes=[System.Text.Encoding]::ASCII.GetBytes($msg)
  $ep=New-Object System.Net.IPEndPoint([System.Net.IPAddress]::Parse('239.255.255.250'),1900)
  [void]$udp.Send($bytes,$bytes.Length,$ep)
  $deadline=(Get-Date).AddSeconds(3)
  while((Get-Date) -lt $deadline){
    try{
      $remote=New-Object System.Net.IPEndPoint([System.Net.IPAddress]::Any,0)
      $data=$udp.Receive([ref]$remote)
      $text=[System.Text.Encoding]::ASCII.GetString($data)
      $loc=''; if($text -match '(?im)^LOCATION:\s*(\S+)'){ $loc=$Matches[1] }
      if($loc -and -not $script:UpnpByIp.ContainsKey($remote.Address.ToString())){
        $info=@{name='';manufacturer='';model='';upnpType=''}
        try{
          $xml=(Invoke-WebRequest -Uri $loc -TimeoutSec 2 -UseBasicParsing).Content
          if($xml -match '<friendlyName>([^<]+)</friendlyName>'){ $info.name=Clean-DeviceName $Matches[1] }
          if($xml -match '<manufacturer>([^<]+)</manufacturer>'){ $info.manufacturer=([string]$Matches[1]).Trim() }
          if($xml -match '<modelName>([^<]+)</modelName>'){ $info.model=([string]$Matches[1]).Trim() }
          if($xml -match '<deviceType>([^<]+)</deviceType>'){ $info.upnpType=([string]$Matches[1]).Trim() }
        }catch{}
        $script:UpnpByIp[$remote.Address.ToString()]=$info
      }
    }catch{ break }
  }
  $udp.Close()
}catch{}
# Parallel reverse-DNS (modem DNS often knows DHCP hostnames), 1.5s budget.
$dnsTasks=@{}
foreach($d in $devices){
  if(-not (Clean-DeviceName $d.name)){
    try{ $dnsTasks[[string]$d.ip]=[System.Net.Dns]::GetHostEntryAsync([string]$d.ip) }catch{}
  }
}
if($dnsTasks.Count -gt 0){
  try{ [System.Threading.Tasks.Task]::WaitAll(@($dnsTasks.Values),1500) | Out-Null }catch{}
}
$enriched=@()
foreach($d in $devices){
  $name=Clean-DeviceName $d.name; $source=''
  if($name){ $source='اسم أعلنه الجهاز أو المودم (DNS)' }
  if(-not $name -and $dnsTasks.ContainsKey([string]$d.ip)){
    try{ $t=$dnsTasks[[string]$d.ip]; if($t.IsCompleted -and -not $t.IsFaulted){ $name=Clean-DeviceName $t.Result.HostName; if($name){$source='اسم أعلنه الجهاز أو المودم (DNS)'} } }catch{}
  }
  if(-not $name){
    try{
      foreach($line in (nbtstat -A $d.ip 2>$null)){
        if($line -match '^\s*(\S.*?)\s+<00>\s+UNIQUE'){ $cand=Clean-DeviceName $Matches[1]; if($cand -and $cand -ne 'WORKGROUP'){ $name=$cand; $source='اسم أعلنه الجهاز (NetBIOS)'; break } }
      }
    }catch{}
  }
  $maker=''; $model=''; $upnp=''
  if($script:UpnpByIp.ContainsKey([string]$d.ip)){
    $u=$script:UpnpByIp[[string]$d.ip]
    if(-not $name -and $u.name){ $name=$u.name; $source='اسم أعلنه الجهاز (UPnP)' }
    $maker=[string]$u.manufacturer; $model=[string]$u.model; $upnp=[string]$u.upnpType
  }
  $macNorm=([string]$d.mac).ToUpper() -replace '-',':'
  $firstByte=0; try{ $firstByte=[Convert]::ToInt32($macNorm.Substring(0,2),16) }catch{}
  $randomized=(($firstByte -band 2) -ne 0)
  if(-not $maker -and -not $randomized){
    $oui=($macNorm -replace ':','').Substring(0,6)
    if($script:OuiMap.ContainsKey($oui)){ $maker=$script:OuiMap[$oui] }
  }
  $type=Get-DeviceType $name $maker $model ([string]$d.role) $upnp
  if(-not $source){ $source=if($maker){'شركة محتملة من بصمة MAC (OUI)'}elseif($randomized){'عنوان MAC خاص/عشوائي؛ الشركة لا تُعرف منه'}else{'لم يعلن الجهاز اسمه'} }
  $note=if($randomized -and -not $name){'يستخدم الجهاز عنوان MAC خاصاً للخصوصية، فلا يمكن معرفة شركته من العنوان.'}else{''}
  $enriched += [PSCustomObject]@{ ip=[string]$d.ip; mac=$macNorm; name=$name; hostname=$name; manufacturer=$maker; deviceType=$type; deviceModel=$model; nameSource=$source; identityNote=$note; randomizedMac=$randomized; role=[string]$d.role }
}
$devices=@($enriched)

if ($devices.Count -gt 0) {
  Write-Host "  [تم] وجدنا $($devices.Count) جهازاً متصلاً معك:" -ForegroundColor Green
  foreach ($d in $devices) {
    $label=if($d.name){$d.name}elseif($d.manufacturer -or $d.deviceType){(($d.manufacturer+" "+$d.deviceType).Trim())}else{"جهاز بلا اسم"}
    $tag=if($d.role -eq "gateway"){"  - هذا هو المودم"}elseif($d.role -eq "this-pc"){"  - هذا الكمبيوتر"}else{""}
    Write-Host ("   {0}  {1}  {2}{3}" -f $label,$d.ip,$d.mac,$tag)
  }
} else {
  Note-Problem "لم تظهر أجهزة في البحث. تأكد أن الكمبيوتر على شبكة البيت نفسها لا شبكة ضيوف، ثم أعد المحاولة بمساعد جديد من المنصة."
}
if ($gatewayMac) { Write-Host "  بصمة شبكتك من المودم: $gatewayMac" }
else { Write-Host "  بصمة المودم غير مقروءة الآن، وسنربط الشبكة باسمها وعنوان المودم." -ForegroundColor Yellow }
Write-Host ""

# --- الخطوة 3: التعرف على المودم، قراءة فقط دون دخول ودون تحكم ---
Write-Host "الخطوة 3 من 4: التعرف على المودم ..." -ForegroundColor Cyan
$modemModel=""; $modemBrand=""; $modemSupport=""; $modemSupportNote=""
if ($gwDevice -and $gwDevice.name) {
  $modemModel = Find-ModemModel ([string]$gwDevice.name)
}
$urls=@("http://$gateway/api/device/information","http://$gateway/","http://$gateway/html/index.html")
foreach ($u in $urls) {
  if ($modemModel) { break }
  try {
    $r=Invoke-WebRequest -Uri $u -TimeoutSec 4 -UseBasicParsing
    $body=[string]$r.Content
    $server=""
    try { $server=[string]$r.Headers['Server'] } catch {}
    $title=""
    if ($body -match '<title>([^<]+)</title>') { $title=$Matches[1] }
    $hay = $body + " " + $server + " " + $title
    $modemModel = Find-ModemModel $hay
    if ($hay -match '(?i)optixstar|huawei|brovi') { $modemBrand="Huawei" }
    elseif ($hay -match '(?i)zte') { $modemBrand="ZTE" }
    elseif ($hay -match '(?i)tp-link|tplink') { $modemBrand="TP-Link" }
    elseif ($hay -match '(?i)nokia') { $modemBrand="Nokia" }
  } catch {}
}
if ($modemModel -match 'LG8245X6') {
  $modemBrand="Huawei"
  $modemSupport="partial"
  $modemSupportNote="دعم جزئي: قراءة وربط الشبكة والأجهزة فقط، دون وعد بالتحكم بالمودم."
}
if ($modemModel -or $modemBrand) {
  Write-Host "  [تم] مودمك كما تعرفنا عليه: $modemBrand $modemModel" -ForegroundColor Green
  if ($modemSupportNote) { Write-Host "  $modemSupportNote" -ForegroundColor Yellow }
} else {
  Write-Host "  لم نتعرف على طراز المودم تلقائياً، ولا بأس في ذلك." -ForegroundColor Yellow
  Write-Host "  الربط يعمل ببصمة شبكتك، والطراز مكتوب على ملصق المودم إن احتجته."
}
$gatewayPingMs=$null; $modemHttpStatus=$null
try { $ping=Test-Connection -ComputerName $gateway -Count 2 -ErrorAction Stop
      $gatewayPingMs=[int](($ping | Measure-Object ResponseTime -Average).Average) } catch {}
try { $resp=Invoke-WebRequest -Uri "http://$gateway/" -TimeoutSec 4 -UseBasicParsing -ErrorAction Stop
      $modemHttpStatus=[int]$resp.StatusCode } catch {
      try { $modemHttpStatus=[int]$_.Exception.Response.StatusCode } catch {} }
Write-Host "  استجابة المودم: $(if($null -ne $gatewayPingMs){"يرد خلال $gatewayPingMs مللي ثانية"}else{'لا رد الآن'})"
Write-Host "  صفحة المودم: $(if($modemHttpStatus){'تصل من هذا الكمبيوتر، ولم نحاول الدخول إليها'}else{'لا تصل من هذا الكمبيوتر الآن'})"
Write-Host ""

# --- تقرير عربي محلي وملف احتياطي على سطح المكتب ---
$now=Get-Date -Format "yyyy-MM-dd HH:mm"
$nowIso=(Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$rows=($devices | ForEach-Object {
  $n=if($_.name){Esc $_.name}elseif($_.manufacturer -or $_.deviceType){Esc (($_.manufacturer+" "+$_.deviceType).Trim())}else{"جهاز بلا اسم"}
  $r=if($_.role -eq "gateway"){"المودم / بوابة الشبكة"}elseif($_.role -eq "this-pc"){"هذا الكمبيوتر"}else{"متصل معك"}
  "<tr><td>$n</td><td dir=ltr>$(Esc $_.ip)</td><td dir=ltr>$(Esc $_.mac)</td><td>$r</td></tr>"
}) -join "`n"
$html=@"
<!DOCTYPE html><html lang=ar dir=rtl><meta charset=utf-8>
<title>شبكتك الحقيقية - مساعد حِصن الشبكة</title>
<style>body{font-family:Segoe UI,Tahoma,sans-serif;background:#0a1628;color:#e8f4f4;max-width:760px;margin:30px auto;padding:0 16px}
.card{background:#10203a;border:1px solid #1d3a5f;border-radius:18px;padding:22px;margin:14px 0}
table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #1d3a5f;text-align:right}
.big{font-size:1.6rem;font-weight:800;color:#14d8d8}.muted{color:#9db8c8}</style>
<div class=card><div class=big>شبكتك الحقيقية الآن</div>
<p>أنت متصل بشبكة: <strong>$(Esc $ssid)</strong> $(if($signal){"- الإشارة $(Esc $signal)"})<br>
عنوان جهازك: <span dir=ltr>$(Esc $myIp)</span> - عنوان المودم: <span dir=ltr>$(Esc $gateway)</span>$(if($gatewayMac){"<br>بصمة شبكتك من المودم: <span dir=ltr>$(Esc $gatewayMac)</span>"})
$(if($modemModel -or $modemBrand){"<br>مودمك كما تعرفنا عليه: <strong>$(Esc $modemBrand) $(Esc $modemModel)</strong>"})
$(if($modemSupportNote){"<br>$(Esc $modemSupportNote)"})<br>
<span class=muted>فحص محلي على جهازك بتاريخ $now - لم يُجمع أي محتوى تصفح، ولم نطلب كلمة مرور المودم.</span></p></div>
<div class=card><h3>الأجهزة المتصلة معك ($($devices.Count))</h3>
<table><tr><th>الجهاز</th><th>العنوان</th><th>المعرف</th><th>الدور</th></tr>$rows</table>
<p class=muted>جهاز لا تعرفه؟ غيّر كلمة مرور شبكتك، ثم أعد تشغيل المساعد.</p></div>
<div class=card><h3>خطوتك التالية</h3>
<p>إن نزّلت المساعد بالزر الأخضر داخل المنصة، فقد أرسل نتيجته لحسابك وستجد شبكتك وأجهزتك في لوحتك بحِصن الشبكة.
وإن لم ينجح الإرسال، ستجد ملف <strong>hisn-network.json</strong> على سطح مكتبك:
افتح المنصة واضغط «استيراد نتيجة المساعد» واختر الملف.</p>
<p class=muted>حدود صادقة: هذا المساعد يقرأ شبكتك ويربطها بحسابك، ولا يتحكم بالمودم.</p></div></html>
"@
$report=Join-Path $env:TEMP "hisn-report.html"
$html | Out-File -FilePath $report -Encoding UTF8
$payload=@{
  format="hisn-assistant"; version=2; assistantVersion="2.1.41"; scannedAt=$nowIso
  diagnostics=@{ gatewayPingMs=$gatewayPingMs; modemHttpStatus=$modemHttpStatus; dnsServers=$dns; controlClaim="read-only" }
  ssid=$ssid; ssids=@($disc.ssids); ssidNetworks=@($disc.networks); secondSsidUnread=[bool]$disc.secondSsidUnread; ssidReadComplete=$false; extenders=@($disc.apNodes); signal=$signal; radio=$radio; gatewayIp=$gateway; gatewayMac=$gatewayMac; myIp=$myIp
  modemBrand=$modemBrand; modemModel=$modemModel; modemSupport=$modemSupport; modemSupportNote=$modemSupportNote
  scanDiag=$scanDiag; devices=@($devices | ForEach-Object { @{ ip=$_.ip; mac=$_.mac; presence=$_.presence; sources=@($_.sources); name=$_.name; hostname=$_.hostname; manufacturer=$_.manufacturer; deviceType=$_.deviceType; deviceModel=$_.deviceModel; nameSource=$_.nameSource; identityNote=$_.identityNote; randomizedMac=$_.randomizedMac; role=$_.role } })
}
$desktop=[Environment]::GetFolderPath("Desktop")
$jsonPath=Join-Path $desktop "hisn-network.json"
($payload | ConvertTo-Json -Depth 6) | Out-File -FilePath $jsonPath -Encoding UTF8

# --- الخطوة 4: إرسال النتيجة إلى حسابك ---
Write-Host "الخطوة 4 من 4: إرسال النتيجة إلى حسابك في حِصن الشبكة ..." -ForegroundColor Cyan
$linkCode="__HISN_LINK_CODE__"
$apiKey="AIzaSyCQn4_1kDLx8zMziViefPHgoYUcWTX5bZY"
$project="netguard-pro-5e206"
$sentOk=$false
$sendReason=""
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
    Invoke-RestMethod -Method Patch -Uri $uri -Body ([Text.Encoding]::UTF8.GetBytes($patch)) -ContentType "application/json; charset=utf-8" -Headers $headers -ErrorAction Stop | Out-Null
    $sentOk=$true
    Write-Host "  [تم] وصلت شبكتك وأجهزتك إلى حسابك." -ForegroundColor Green
  } catch {
    $sendReason="تعذر الإرسال المباشر. قد يكون رمز الربط انتهى بعد ثلاثين دقيقة، أو انقطع الإنترنت لحظتها."
    Write-Host "  [تنبيه] $sendReason" -ForegroundColor Yellow
    Write-Host "  لا تقلق: سنفتح لك المنصة الآن ومعها نتيجتك لتصل تلقائياً،"
    Write-Host "  ونتيجتك محفوظة أيضاً في ملف hisn-network.json على سطح مكتبك."
  }
} else {
  $sendReason="هذه النسخة من المساعد غير مهيأة لحساب، فلم يُرسل شيء."
  Write-Host "  $sendReason" -ForegroundColor Yellow
  Write-Host "  نزّل المساعد من الزر الأخضر داخل المنصة ليصلك مهيأً لحسابك."
}
Write-Host ""
Write-Host "  جارٍ فتح تقريرك العربي وصفحة المنصة ..."
$openedReport=Open-Page $report "تقريرك العربي"
Start-Sleep -Milliseconds 800
$platformUrl="https://halshuhib.github.io/netguard-pro/?v=2118"
try {
  $scanBytes=[Text.Encoding]::UTF8.GetBytes(($payload | ConvertTo-Json -Depth 6 -Compress))
  $ms=New-Object IO.MemoryStream
  $gz=New-Object IO.Compression.GZipStream($ms,[IO.Compression.CompressionMode]::Compress)
  $gz.Write($scanBytes,0,$scanBytes.Length); $gz.Close()
  $frag=[Convert]::ToBase64String($ms.ToArray()).TrimEnd("=").Replace("+","-").Replace("/","_")
  if ($frag.Length -lt 6000) { $platformUrl="$platformUrl#scan=$frag" }
} catch {}
$openedPlatform=Open-Page $platformUrl "صفحة المنصة"
Write-Host ""
Write-Host "ملفك الاحتياطي على سطح المكتب واسمه: hisn-network.json"
Write-Host ""
Write-Host "============================================================"
if ($sentOk -and $script:problems.Count -eq 0) {
  Write-Host "النتيجة: نجاح" -ForegroundColor Green
  Write-Host "شبكتك ($ssid) وأجهزتها ($($devices.Count)) وصلت إلى حسابك."
  Write-Host "الخطوة التالية: انظر إلى صفحة المنصة وستجد أجهزتك هناك."
  Write-Host "============================================================"
  exit 0
} elseif ($sentOk) {
  Write-Host "النتيجة: نجاح مع تنبيهات" -ForegroundColor Yellow
  Write-Host "وصلت نتيجتك إلى حسابك، وظهرت تنبيهات في الأعلى بكلمة [تنبيه]."
  Write-Host "الخطوة التالية: راجع صفحة المنصة، وإن نقص جهاز فأصلح سبب التنبيه"
  Write-Host "ثم شغّل مساعداً جديداً من الزر الأخضر في المنصة."
  Write-Host "============================================================"
  exit 0
} else {
  Write-Host "النتيجة: لم يكتمل" -ForegroundColor Red
  Write-Host "السبب: $sendReason" -ForegroundColor Red
  Write-Host "نتيجتك محفوظة بأمان في ملف hisn-network.json على سطح مكتبك."
  Write-Host "الخطوة التالية: اضغط الزر الأخضر في المنصة لنزول مساعد جديد"
  Write-Host "وشغّله، أو استورد ملف hisn-network.json من زر الاستيراد في المنصة."
  Write-Host "============================================================"
  exit 2
}
