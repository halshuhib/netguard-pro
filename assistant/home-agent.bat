@echo off
chcp 65001 >nul
title Home Assistant
set "HA_SELF=%~f0"
if /I "%HOME_AGENT_MODE%"=="hidden" (
  powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$c=Get-Content -LiteralPath $env:HA_SELF -Raw -Encoding UTF8; iex (($c -split ('#PS'+'START'),2)[1])" >nul 2>&1
  exit /b %ERRORLEVEL%
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=Get-Content -LiteralPath $env:HA_SELF -Raw -Encoding UTF8; iex (($c -split ('#PS'+'START'),2)[1])"
set "HA_RC=%ERRORLEVEL%"
if "%HA_RC%"=="0" (echo Done.) else (echo Not completed. See the message window.)
exit /b %HA_RC%
#PSSTART
$ErrorActionPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
try{ [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12 }catch{}
$AgentId='__AGENT_ID__'; $Project='__PROJECT__'; $ApiKey='__API_KEY__'
$Portal='__PORTAL__'; $AppName='__APP_NAME__'; $InstallName='__INSTALL_NAME__'; $Format='__FORMAT__'
$InstallDir=Join-Path $env:LOCALAPPDATA $InstallName
$InstalledBat=Join-Path $InstallDir 'home-agent.bat'
$LogFile=Join-Path $InstallDir 'home-agent.log'
$StartupDir=[Environment]::GetFolderPath('Startup')
$ShortcutPath=Join-Path $StartupDir ($InstallName+'.lnk')
function Log($m){ try{ New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null; Add-Content -LiteralPath $LogFile -Encoding UTF8 -Value ((Get-Date).ToString('s')+' '+$m) }catch{} }
function Show-ArabicDialog($msg,$iconName){
  # Arabic result in a normal Windows dialog (RTL), never in the black console
  # window: cmd/PowerShell consoles render Arabic reversed character by character.
  try{
    Add-Type -AssemblyName System.Windows.Forms
    $icon=[Enum]::Parse([System.Windows.Forms.MessageBoxIcon],$iconName)
    $opts=[System.Windows.Forms.MessageBoxOptions]::RightAlign -bor [System.Windows.Forms.MessageBoxOptions]::RtlReading
    [System.Windows.Forms.MessageBox]::Show($msg,('مساعد منزل '+$AppName),[System.Windows.Forms.MessageBoxButtons]::OK,$icon,[System.Windows.Forms.MessageBoxDefaultButton]::Button1,$opts) | Out-Null
  }catch{}
}
function Ensure-Autostart{
  # Two autostart entries (Startup shortcut + HKCU Run) so it starts alone with
  # Windows every time; the mutex in hidden mode prevents duplicate copies.
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  $psExe="$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $q=[char]39
  $psArgs='-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$env:HOME_AGENT_MODE='+$q+'hidden'+$q+'; & '+$q+$InstalledBat+$q+'"'
  try{
    $shell=New-Object -ComObject WScript.Shell
    $lnk=$shell.CreateShortcut($ShortcutPath)
    $lnk.TargetPath=$psExe; $lnk.Arguments=$psArgs
    $lnk.WorkingDirectory=$InstallDir; $lnk.WindowStyle=7; $lnk.Save()
  }catch{ Log ('shortcut error: '+$_.Exception.Message) }
  try{
    $runKey='HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    if(-not (Test-Path $runKey)){ New-Item -Path $runKey -Force | Out-Null }
    Set-ItemProperty -Path $runKey -Name $InstallName -Value ('"'+$psExe+'" '+$psArgs)
  }catch{ Log ('run key error: '+$_.Exception.Message) }
}
function Remove-Autostart{
  try{ Remove-Item -LiteralPath $ShortcutPath -Force -ErrorAction SilentlyContinue }catch{}
  try{ Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name $InstallName -ErrorAction SilentlyContinue }catch{}
}
function Stop-OldAgent{
  # An older hidden copy (possibly with broken placeholder values) holds the
  # old mutex and would make every new copy exit before its first heartbeat.
  # Stop any powershell whose command line references the installed bat.
  try{
    $procs=@(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine -like ('*'+$InstalledBat+'*') })
    foreach($pr in $procs){ try{ Stop-Process -Id $pr.ProcessId -Force -ErrorAction Stop; Log ('stopped old agent pid '+$pr.ProcessId) }catch{ Log ('stop old agent failed: '+$_.Exception.Message) } }
    if($procs.Count -gt 0){ Start-Sleep -Milliseconds 800 }
  }catch{ Log ('stop old agent scan error: '+$_.Exception.Message) }
}

function DocUrl($mask){
  $u="https://firestore.googleapis.com/v1/projects/$Project/databases/(default)/documents/homeAgents/$AgentId"
  $q=@(); if($mask){ foreach($f in $mask){ $q += ('updateMask.fieldPaths='+$f) } }
  $q += ('key='+$ApiKey); return $u+'?'+($q -join '&')
}
function FsStr($v){ return @{stringValue=[string]$v} }
function FsTs($v){ return @{timestampValue=([string]$v)} }
function Patch-Agent($fields,[int]$TimeoutSec=8){
  $mask=@($fields.Keys)
  $body=@{fields=$fields} | ConvertTo-Json -Depth 8
  # Send UTF-8 bytes explicitly: Windows PowerShell 5.1 encodes a string body
  # as ASCII, turning every Arabic result character into '?' in Firestore.
  $bodyBytes=[Text.Encoding]::UTF8.GetBytes($body)
  Invoke-RestMethod -Method Patch -Uri (DocUrl $mask) -Body $bodyBytes -ContentType 'application/json; charset=utf-8' -Headers @{Referer=$Portal} -TimeoutSec $TimeoutSec -ErrorAction Stop | Out-Null
}
function Get-Agent([int]$TimeoutSec=8){
  $d=Invoke-RestMethod -Method Get -Uri (DocUrl $null) -Headers @{Referer=$Portal} -TimeoutSec $TimeoutSec -ErrorAction Stop
  $o=@{}; if($d.fields){ foreach($p in $d.fields.PSObject.Properties){ $v=$p.Value; if($v.stringValue -ne $null){$o[$p.Name]=[string]$v.stringValue}elseif($v.timestampValue){$o[$p.Name]=[string]$v.timestampValue}elseif($v.booleanValue -ne $null){$o[$p.Name]=[bool]$v.booleanValue} } }
  return $o
}
function Get-NetInfo{
  # Connected SSID only: netsh wlan show interfaces reports the ONE
  # network this PC is joined to. That is why the portal used to show a
  # single name on a dual-SSID modem. Both SSIDs are discovered in
  # Get-DiscoveredSsidNetworks (modem panel / visible networks).
  $ssid='';$bssid='';$band='';$radio='';$channel=''
  foreach($line in (netsh wlan show interfaces 2>$null)){
    if($line -match '^\s*SSID\s*:\s*(.+)$' -and $line -notmatch 'BSSID'){$ssid=$Matches[1].Trim()}
    elseif($line -match '^\s*BSSID\s*:\s*([0-9a-fA-F:]{17})'){$bssid=$Matches[1].ToUpper()}
    elseif($line -match '^\s*Band\s*:\s*(.+)$'){$band=$Matches[1].Trim()}
    elseif($line -match '^\s*Radio type\s*:\s*(.+)$'){$radio=$Matches[1].Trim()}
    elseif($line -match '^\s*Channel\s*:\s*(.+)$'){$channel=$Matches[1].Trim()}
  }
  $cfg=Get-NetIPConfiguration | Where-Object {$_.IPv4DefaultGateway} | Select-Object -First 1
  $myIp='';$gateway='';$prefix=0; if($cfg){$a4=$cfg.IPv4Address|Select-Object -First 1;$myIp=$a4.IPAddress;try{$prefix=[int]$a4.PrefixLength}catch{};$gateway=($cfg.IPv4DefaultGateway|Select-Object -First 1).NextHop}
  return [PSCustomObject]@{ssid=$ssid;bssid=$bssid;band=$band;radio=$radio;channel=$channel;myIp=$myIp;gateway=$gateway;prefixLength=$prefix}
}
function Get-WlanVisibleNetworks{
  # netsh wlan show networks mode=bssid lists every visible SSID/BSSID.
  # Neighbours are visible too, so callers must filter to the modem's
  # BSSID family before anything leaves this PC.
  $out=@();$cur=$null
  foreach($line in (netsh wlan show networks mode=bssid 2>$null)){
    if($line -match '^SSID\s+\d+\s*:\s*(.*)$'){
      $cur=[PSCustomObject]@{name=$Matches[1].Trim();bssids=@()}
      if($cur.name){$out+=$cur}
    }elseif($cur -and $line -match '^\s*BSSID\s+\d+\s*:\s*([0-9a-fA-F:]{17})'){
      $cur.bssids+=@([PSCustomObject]@{bssid=$Matches[1].ToUpper();band='';radio='';channel='';signal=''})
    }elseif($cur -and $cur.bssids.Count -gt 0){
      $last=$cur.bssids[$cur.bssids.Count-1]
      if($line -match '^\s*Signal\s*:\s*(.+)$'){$last.signal=$Matches[1].Trim()}
      elseif($line -match '^\s*Radio type\s*:\s*(.+)$'){$last.radio=$Matches[1].Trim()}
      elseif($line -match '^\s*Band\s*:\s*(.+)$'){$last.band=$Matches[1].Trim()}
      elseif($line -match '^\s*Channel\s*:\s*(.+)$'){$last.channel=$Matches[1].Trim()}
    }
  }
  return $out
}
function Test-BssidFamily($a,$b){
  if(-not $a -or -not $b){return $false}
  $aa=([string]$a).ToUpper().Replace('-',':');$bb=([string]$b).ToUpper().Replace('-',':')
  if($aa -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$' -or $bb -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'){return $false}
  $pa=$aa.Split(':');$pb=$bb.Split(':')
  if(($pa[0..4] -join ':') -eq ($pb[0..4] -join ':')){return $true}
  if(($pa[0..3] -join ':') -eq ($pb[0..3] -join ':')){
    $va=[Convert]::ToInt32($pa[4]+$pa[5],16);$vb=[Convert]::ToInt32($pb[4]+$pb[5],16)
    return ([Math]::Abs($va-$vb) -le 16)
  }
  return $false
}
function Get-DiscoveredSsidNetworks($net,$gatewayMac,$panelNetworks){
  # Automatic discovery, never typed, never invented. Panel list (read
  # from the modem itself with already-saved credentials) is complete;
  # netsh visible networks are filtered to the modem BSSID family so
  # neighbours never leave this PC, and are never claimed complete.
  $networks=@();$seen=@{}
  $add={param($name,$band,$status,$source)
    $n=([string]$name).Trim();if(-not $n){return}
    $k=$n.ToLower()
    if($seen.ContainsKey($k)){
      $prev=$script:__ssidNetworks[$seen[$k]]
      if(-not $prev.band -and $band){$prev.band=[string]$band}
      if($status -eq 'connected'){$prev.status='connected'}
      return
    }
    $seen[$k]=$script:__ssidNetworks.Count
    $script:__ssidNetworks += @([PSCustomObject]@{name=$n;band=[string]$band;status=[string]$status;source=[string]$source})
  }
  $script:__ssidNetworks=@()
  $complete=$false;$source=''
  if($panelNetworks -and @($panelNetworks).Count -gt 0){
    foreach($pn in @($panelNetworks)){ & $add $pn.name $pn.band $(if($pn.status){$pn.status}else{'configured'}) 'modem-panel' }
    $networks=@($script:__ssidNetworks);$complete=$true;$source='modem-panel'
  }
  if($net.ssid){ & $add $net.ssid $net.band 'connected' 'netsh-connected' }
  $anchors=@();if($net.bssid){$anchors+=$net.bssid};if($gatewayMac){$anchors+=$gatewayMac}
  $apNodes=@()
  if($anchors.Count -gt 0){
    foreach($vis in @(Get-WlanVisibleNetworks)){
      $family=@($vis.bssids | Where-Object { $b=$_; @($anchors | Where-Object { Test-BssidFamily $b.bssid $_ }).Count -gt 0 })
      if($family.Count -eq 0){continue}
      $first=$family[0]
      & $add $vis.name $first.band $(if($vis.name -eq $net.ssid){'connected'}else{'visible'}) 'netsh-visible-bssid-family'
      # Extra BSSIDs broadcasting a modem SSID are extender/AP nodes.
      # BSSID is a radio MAC, so this is a candidate node, not proof of
      # which physical box it is; confidence says so explicitly.
      if($family.Count -gt 1){
        foreach($extra in $family[1..($family.Count-1)]){
          $apNodes+=@([PSCustomObject]@{name='';mac=$extra.bssid;ssid=$vis.name;band=$extra.band;source='netsh-visible';confidence='visible-bssid-candidate';status='visible';isExtender=$true})
        }
      }
    }
  }
  $networks=@($script:__ssidNetworks);$script:__ssidNetworks=$null
  if(-not $source){$source=if($networks.Count -gt 0){'netsh'}else{'unread'}}
  return [PSCustomObject]@{networks=@($networks);ssids=@($networks|ForEach-Object{$_.name});
    secondSsidUnread=[bool](-not $complete -and $networks.Count -lt 2);
    ssidReadComplete=[bool]$complete;source=$source;apNodes=@($apNodes)}
}
function Scan-Network([bool]$DeepPanel=$false,$KnownMacs=@(),$KnownDevices=@()){
  # home-agent-16: per-SSID Wi-Fi Filtering adapter (discovered page,
  # SSID1+SSID5 rules, triple proof per SSID, rollback before proof).
  # home-agent-15: triple block proof (fresh filter/blacklist list +
  # absent from modem clients + no reply); write success alone is
  # never proof. home-agent-13: block-state honesty (deadline cutoff, per-SSID scope
  # refusal, modem MAC-filter list read with every panel scan so the
  # portal reconciles proven/legacy block states against the modem).
  # home-agent-12 multi-source discovery. Root cause of "my phone on the
  # second SSID was not found": devices were built ONLY from arp -a rows,
  # the modem panel device map only annotated devices ARP already had,
  # the panel was cached for an hour on auto-scans, and only this PC's
  # /24 was swept. A sleeping/firewalled phone, client isolation between
  # SSIDs, an extender hop, or a different PC subnet made it vanish.
  # Now four independent sources merge by normalized MAC:
  #  1) active ping sweep of gateway /24 AND this PC /24 (if different),
  #     plus a targeted second ping for known neighbor/ARP addresses;
  #  2) Windows neighbor cache (Get-NetNeighbor) as a source, not only
  #     as confirmation; 3) arp -a; 4) the modem's own authenticated
  #     user-device pages (userdevinfo/WLAN), read fresh every scan with
  #     already-saved local credentials only.
  # Presence: 'confirmed' = answered ping / neighbor Reachable / this PC
  # or gateway answering; 'modem-panel' = listed by the modem itself in
  # this scan; 'arp-only' = cache memory without a reply (dormant).
  # Locally-administered/private MACs (iPhone private Wi-Fi address) are
  # never filtered out; only broadcast/multicast are. Identity is MAC;
  # IP/SSID/access-point are display facts that update on movement.
  $scanStart=Get-Date
  $net=Get-NetInfo; $devices=@()
  $bases=@()
  foreach($cand in @($net.gateway,$net.myIp)){
    if($cand -match '^(\d+\.\d+\.\d+)\.' -and $bases -notcontains $Matches[1]){$bases+=$Matches[1]}
  }
  $inBases={param($ip) foreach($b in $bases){if($ip -like "$b.*"){return $true}}; return $false}
  $alive=@{};$pingTried=0
  if($bases.Count -gt 0){
    $tasks=@{}
    foreach($base in $bases){foreach($i in 1..254){$ip="$base.$i";$ping=New-Object Net.NetworkInformation.Ping;$tasks[$ip]=$ping.SendPingAsync($ip,800);$pingTried++}}
    try{[Threading.Tasks.Task]::WaitAll(@($tasks.Values),7000)|Out-Null}catch{}
    foreach($ip in $tasks.Keys){try{if($tasks[$ip].IsCompleted -and $tasks[$ip].Result.Status -eq 'Success'){$alive[$ip]=$true}}catch{}}
  }
  $readNeighbor={
    $map=@{}
    try{foreach($nb in (Get-NetNeighbor -AddressFamily IPv4 -ErrorAction Stop)){
      $ip=[string]$nb.IPAddress
      if((& $inBases $ip) -and $nb.LinkLayerAddress){
        $m=([string]$nb.LinkLayerAddress).ToUpper().Replace('-',':')
        if($m -match '^([0-9A-F]{2}:){5}[0-9A-F]{2}$' -and $m -ne 'FF:FF:FF:FF:FF:FF' -and -not $m.StartsWith('01:00:5E') -and -not $m.StartsWith('33:33')){
          $map[$ip]=[PSCustomObject]@{mac=$m;state=[string]$nb.State}
        }
      }}}catch{}
    return $map
  }
  $neighbor=& $readNeighbor
  $arpRows=@{}
  foreach($line in (arp -a)){
    if($line -match '^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F-]{17})\s+'){
      $ip=$Matches[1];$mac=$Matches[2].ToUpper().Replace('-',':')
      if(-not (& $inBases $ip) -or $ip -like '*.255'){continue}
      if($mac -eq 'FF:FF:FF:FF:FF:FF' -or $mac.StartsWith('01:00:5E') -or $mac.StartsWith('33:33')){continue}
      $arpRows[$ip]=$mac
    }
  }
  # Targeted second ping: a phone that slept through the sweep often
  # answers a direct retry; only addresses already known to the caches.
  $retryIps=@(@($neighbor.Keys)+@($arpRows.Keys) | Select-Object -Unique | Where-Object { -not $alive[$_] })
  if($retryIps.Count -gt 0){
    $tasks2=@{}
    foreach($ip in $retryIps){$ping=New-Object Net.NetworkInformation.Ping;$tasks2[$ip]=$ping.SendPingAsync($ip,1200)}
    try{[Threading.Tasks.Task]::WaitAll(@($tasks2.Values),4000)|Out-Null}catch{}
    foreach($ip in $tasks2.Keys){try{if($tasks2[$ip].IsCompleted -and $tasks2[$ip].Result.Status -eq 'Success'){$alive[$ip]=$true}}catch{}}
    $neighbor2=& $readNeighbor
    foreach($k in $neighbor2.Keys){$neighbor[$k]=$neighbor2[$k]}
  }
  $byMac=@{}
  $addEntry={param($mac,$ip,$source,$confirmed,$ssid,$ap,$apMac,$apName,$devName,$panelFields)
    $m=([string]$mac).ToUpper().Replace('-',':')
    if($m -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'){return}
    if($m -eq 'FF:FF:FF:FF:FF:FF' -or $m.StartsWith('01:00:5E') -or $m.StartsWith('33:33')){return}
    if(-not $byMac.ContainsKey($m)){
      $byMac[$m]=[PSCustomObject]@{ip=[string]$ip;mac=$m;confirmed=[bool]$confirmed;panel=[bool]($source -eq 'modem-panel');sources=@($source);ssid=[string]$ssid;accessPoint=[string]$ap;accessPointMac=[string]$apMac;accessPointName=[string]$apName;panelName=[string]$devName;ssidIndex=$(if($panelFields){[string]$panelFields.ssidIndex}else{''});panelOnline=$(if($panelFields){[string]$panelFields.panelOnline}else{''});panelDuration=$(if($panelFields){[string]$panelFields.panelDuration}else{''});panelBlacklist=$(if($panelFields){[string]$panelFields.panelBlacklist}else{''})}
      return
    }
    $e=$byMac[$m]
    if($e.sources -notcontains $source){$e.sources+=@($source)}
    # Current IP wins: a confirmed/panel sighting replaces a stale
    # cache-only IP (the .73 -> .19 move); cache never overwrites proof.
    $newProof=[bool]$confirmed -or $source -eq 'modem-panel'
    $oldProof=[bool]$e.confirmed -or [bool]$e.panel
    if($ip -and ($newProof -or -not $oldProof)){$e.ip=[string]$ip}
    if($confirmed){$e.confirmed=$true}
    if($source -eq 'modem-panel'){$e.panel=$true}
    if($ssid){$e.ssid=[string]$ssid}
    if($ap){$e.accessPoint=[string]$ap}
    if($apMac){$e.accessPointMac=[string]$apMac}
    if($apName){$e.accessPointName=[string]$apName}
    if($devName -and -not $e.panelName){$e.panelName=[string]$devName}
    if($panelFields){
      if($panelFields.ssidIndex){$e.ssidIndex=[string]$panelFields.ssidIndex}
      if($panelFields.panelOnline){$e.panelOnline=[string]$panelFields.panelOnline}
      if($panelFields.panelDuration){$e.panelDuration=[string]$panelFields.panelDuration}
      if($panelFields.panelBlacklist){$e.panelBlacklist=[string]$panelFields.panelBlacklist}
    }
  }
  foreach($ip in $neighbor.Keys){
    $nb=$neighbor[$ip]
    $conf=[bool]$alive[$ip] -or $nb.state -eq 'Reachable' -or $ip -eq $net.myIp
    & $addEntry $nb.mac $ip 'neighbor' $conf '' '' '' '' ''
  }
  foreach($ip in $arpRows.Keys){
    $mac=$arpRows[$ip]
    $conf=[bool]$alive[$ip] -or $ip -eq $net.myIp -or ($neighbor.ContainsKey($ip) -and $neighbor[$ip].mac -eq $mac -and $neighbor[$ip].state -eq 'Reachable')
    & $addEntry $mac $ip 'arp' $conf '' '' '' '' ''
  }
  # Gateway/this PC must appear even if caches omitted them: MAC only
  # when actually read, never invented.
  foreach($must in @($net.gateway,$net.myIp)){
    if($must -and -not (@($byMac.Values)|Where-Object{$_.ip -eq $must})){
      $mmac='';if($neighbor.ContainsKey($must)){$mmac=$neighbor[$must].mac}
      if($mmac){& $addEntry $mmac $must 'neighbor' ([bool]($alive[$must] -or $must -eq $net.myIp)) '' '' '' '' ''}
    }
  }
  $gwEntry=@($byMac.Values)|Where-Object{$_.ip -eq $net.gateway}|Select-Object -First 1
  $gatewayMac=$(if($gwEntry){$gwEntry.mac}else{''})
  $mid=$null
  if($script:CachedModemId -and $script:CachedModemId.gateway -eq $net.gateway -and ((Get-Date)-$script:CachedModemId.at).TotalMinutes -lt 60){$mid=$script:CachedModemId.mid}
  else{$mid=Get-ModemIdentity $net.gateway;$script:CachedModemId=@{gateway=$net.gateway;at=(Get-Date);mid=$mid}}
  # Modem panel: fresh device list every scan (no hour-old cache), with
  # saved local credentials only. Failure is explicit in diag/log and
  # never silently treated as "no devices".
  $panel=$null
  $panelDiag=[PSCustomObject]@{attempted=$false;ok=$false;deviceCount=0;pages=@();error='';nextStep='';backoffMinutes=0}
  if($mid.family -eq 'OptiXstar'){
    $cred=Get-ModemCred
    if($cred){
      $panelDiag.attempted=$true
      try{$panel=Get-OptiXstarPanelNetworks $net.gateway $cred $DeepPanel}catch{ Log ('panel devices failed: '+$_.Exception.Message); $panelDiag.error=$_.Exception.Message }
      if($panel -and $panel.diag){$panelDiag=$panel.diag}
      if($panel){
        if($panel.firmware -and -not $mid.firmware){$mid.firmware=$panel.firmware}
        if($panel.provider -and -not $mid.provider){$mid.provider=$panel.provider}
        if($panel.accountRole -and -not $mid.accountRole){$mid.accountRole=$panel.accountRole}
        $mid=Complete-ModemIdentity $mid
      }
    }else{
      $panelDiag.error='no-saved-credentials'
      $panelDiag.nextStep='شغّل ملف مساعد المنزل بنقرتين مرة واحدة وأدخل بيانات دخول المودم؛ تُفحص قبل الحفظ وتُحفظ مشفرة على الكمبيوتر فقط، وبعدها تُقرأ قائمة أجهزة المودم في كل مسح.'
    }
  }else{
    $panelDiag.error='panel-unsupported-family'
    $panelDiag.nextStep='قائمة أجهزة المودم الداخلية غير مدعومة لهذا الطراز بعد؛ نعتمد مسح الشبكة المحلية وذاكرة الجيران، وإن غاب جهاز نائم أو خلف موسع فحدّث الأجهزة وهو مستيقظ على شبكة البيت.'
  }
  $panelOnly=0
  if($panel -and $panel.devices){
    foreach($pd in @($panel.devices)){
      $pm=([string]$pd.mac).ToUpper().Replace('-',':')
      if($pm -and $pm -ne $gatewayMac -and -not $byMac.ContainsKey($pm)){$panelOnly++}
      if($pd.panelOnline -eq 'offline'){
        # Listed Offline by the modem itself: record the panel facts
        # on an already-seen device, never invent presence from it.
        if($byMac.ContainsKey($pm)){ $oe=$byMac[$pm]; $oe.panelOnline='offline'
          if($pd.ssidIndex){$oe.ssidIndex=[string]$pd.ssidIndex}
          if($pd.panelBlacklist){$oe.panelBlacklist=[string]$pd.panelBlacklist} }
        continue
      }
      & $addEntry $pd.mac $pd.ip 'modem-panel' $false $pd.ssid $pd.accessPoint $pd.accessPointMac $pd.accessPointName $pd.name $pd
    }
  }
  if($panel -and $panel.deviceMap){
    foreach($k in $panel.deviceMap.Keys){
      if($byMac.ContainsKey($k)){
        $hit=$panel.deviceMap[$k];$e=$byMac[$k]
        if($hit.ssid){$e.ssid=$hit.ssid}
        if($hit.accessPoint){$e.accessPoint=$hit.accessPoint}
        if($hit.accessPointMac){$e.accessPointMac=$hit.accessPointMac}
        if($hit.accessPointName){$e.accessPointName=$hit.accessPointName}
        if($e.sources -notcontains 'modem-panel'){$e.sources+=@('modem-panel')}
      }
    }
  }
  $disc=Get-DiscoveredSsidNetworks $net $gatewayMac $(if($panel){$panel.networks}else{$null})
  $extenders=@()
  if($panel -and $panel.extenders){$extenders+=@($panel.extenders)}
  if($disc.apNodes){$extenders+=@($disc.apNodes)}
  foreach($mac in $byMac.Keys){
    $e=$byMac[$mac];$name=[string]$e.panelName
    if(-not $name){try{$t=[Net.Dns]::GetHostEntryAsync($e.ip);if($t.Wait(500)){$name=$t.Result.HostName}}catch{}}
    $role=if($e.ip -eq $net.gateway){'gateway'}elseif($e.ip -eq $net.myIp){'this-pc'}else{''}
    $presence=if($e.confirmed){'confirmed'}elseif($e.panel){'modem-panel'}else{'arp-only'}
    $ssid=[string]$e.ssid
    if($role -eq 'this-pc' -and -not $ssid){$ssid=$net.ssid}
    $dev=[PSCustomObject]@{ip=$e.ip;mac=$mac;name=$name;hostname=$name;role=$role;presence=$presence;sources=@($e.sources);ssid=$ssid;ssidIndex=[string]$e.ssidIndex;panelOnline=[string]$e.panelOnline;panelDuration=[string]$e.panelDuration;panelBlacklist=[string]$e.panelBlacklist;accessPoint=[string]$e.accessPoint;accessPointMac=[string]$e.accessPointMac;accessPointName=[string]$e.accessPointName;isExtender=$false;extenderSource='';extenderConfidence=''}
    if($role -ne 'gateway' -and $role -ne 'this-pc' -and $name -match '(?i)repeater|extender|mesh|deco|access[ -]?point|موسع'){
      $dev.isExtender=$true;$dev.role='extender';$dev.extenderSource='scan-hostname';$dev.extenderConfidence='scan-hint'
      $extenders+=@([PSCustomObject]@{name=$name;mac=$mac;ssid=$ssid;band='';source='scan-hostname';confidence='scan-hint';status='seen';isExtender=$true})
    }
    $devices+=$dev
  }
  $devices=@($devices|Sort-Object {[int](($_.ip -split '\.')[3])})
  $extSeen=@{};$extOut=@()
  foreach($e in $extenders){$k=if($e.mac){$e.mac}else{$e.name};if($k -and -not $extSeen.ContainsKey($k)){$extSeen[$k]=$true;$extOut+=$e}}
  $known=@(@($KnownMacs)|ForEach-Object{([string]$_).ToUpper().Replace('-',':')}|Where-Object{$_ -match '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'}|Select-Object -Unique)
  $knownFound=@($known|Where-Object{$byMac.ContainsKey($_)})
  $knownMissing=@($known|Where-Object{-not $byMac.ContainsKey($_)})
  $pingNoMac=@($alive.Keys|Where-Object{-not (@($byMac.Values)|Where-Object{$_.ip -eq $_})}).Count
  $diag=[PSCustomObject]@{
    scannedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    pcIp=$net.myIp;pcSsid=$net.ssid;gatewayIp=$net.gateway;prefixLength=$net.prefixLength
    subnets=@($bases|ForEach-Object{"$_.0/24"})
    lanOk=[bool]($net.myIp -and $net.gateway -and $pingTried -gt 0)
    pingTried=$pingTried;pingAlive=@($alive.Keys).Count;pingAliveNoMac=$pingNoMac
    neighborCount=$neighbor.Count;neighborReachable=@($neighbor.Values|Where-Object{$_.state -eq 'Reachable'}).Count
    arpCount=$arpRows.Count
    panel=$panelDiag
    mergedCount=$devices.Count
    confirmedCount=@($devices|Where-Object{$_.presence -eq 'confirmed'}).Count
    panelCount=@($devices|Where-Object{$_.presence -eq 'modem-panel'}).Count
    panelOnlyCount=$panelOnly
    arpOnlyCount=@($devices|Where-Object{$_.presence -eq 'arp-only'}).Count
    knownTotal=$known.Count;knownFound=$knownFound.Count;knownMissing=@($knownMissing)
    durationSec=[Math]::Round(((Get-Date)-$scanStart).TotalSeconds,1)
  }
  $knownIpChecks=@()
  foreach($kd in @($KnownDevices)){
    if(-not $kd){continue}
    $kip=[string]$kd.ip; $kmac=([string]$kd.mac).ToUpper().Replace('-',':')
    if(-not $kip -and -not $kmac){continue}
    $byIp=@($devices|Where-Object{$_.ip -eq $kip})|Select-Object -First 1
    $byMacDev=@($devices|Where-Object{$_.mac -eq $kmac})|Select-Object -First 1
    $knownIpChecks+=@([PSCustomObject]@{knownIp=$kip;knownMac=$kmac;ipPresent=[bool]$byIp;ipMac=$(if($byIp){$byIp.mac}else{''});ipPresence=$(if($byIp){$byIp.presence}else{''});macPresent=[bool]$byMacDev;macIp=$(if($byMacDev){$byMacDev.ip}else{''});macPresence=$(if($byMacDev){$byMacDev.presence}else{''});sameDevice=[bool]($byIp -and $byMacDev -and $byIp.mac -eq $byMacDev.mac)})
  }
  $diag | Add-Member -NotePropertyName knownChecks -NotePropertyValue @($knownIpChecks) -Force
  $knownCheckLog=@($knownIpChecks|ForEach-Object{'known ip='+$_.knownIp+' present='+$_.ipPresent+' ipMac='+$_.ipMac+' ipPresence='+$_.ipPresence+' knownMac='+$_.knownMac+' macPresent='+$_.macPresent+' macIp='+$_.macIp+' macPresence='+$_.macPresence+' sameDevice='+$_.sameDevice}) -join ' | '
  $pageDiag=@($panelDiag.pages|ForEach-Object{$_.path+'='+$_.status+'/len'+$_.length+'/dev'+$_.devices+$(if($_.reason){'/'+$_.reason}else{''})}) -join ','
  Log ('scan diag at='+$diag.scannedAt+' pc='+$net.myIp+' ssid='+$net.ssid+' gateway='+$net.gateway+' prefix='+$net.prefixLength+' subnets='+(@($diag.subnets) -join ',')+' pingAlive='+$diag.pingAlive+'/'+$pingTried+' pingNoMac='+$pingNoMac+' neighbor='+$neighbor.Count+'(reachable '+$diag.neighborReachable+') arp='+$arpRows.Count+' panelAttempted='+$panelDiag.attempted+' panelOk='+$panelDiag.ok+' panelDevices='+$panelDiag.deviceCount+' panelOnly='+$panelOnly+' pages=['+$pageDiag+'] panelError='+$panelDiag.error+' merged='+$devices.Count+' confirmed='+$diag.confirmedCount+' modemPanel='+$diag.panelCount+' arpOnly='+$diag.arpOnlyCount+' knownFound='+$knownFound.Count+'/'+$known.Count+$(if($knownMissing.Count -gt 0){' knownMissing='+(@($knownMissing) -join ',')}else{''})+' durationSec='+$diag.durationSec+$(if($knownCheckLog){' '+$knownCheckLog}else{''}))
  return [PSCustomObject]@{format=$Format;version=3;assistantVersion='home-agent-16';modemBrand=$mid.brand;modemModel=$mid.model;modemFamily=$mid.family;modemSupport=$mid.supportLevel;modemSupportState=$mid.supportState;modemFirmware=$mid.firmware;firmware=$mid.firmware;modemProvider=$mid.provider;provider=$mid.provider;modemAccountRole=$mid.accountRole;modemOperatingMode=$mid.operatingMode;modemLayers=@($mid.layers);adapterCapability=$mid.capability;modemReachable=$mid.reachable;scannedAt=$diag.scannedAt;ssid=$net.ssid;ssids=@($disc.ssids);ssidNetworks=@($disc.networks);secondSsidUnread=[bool]$disc.secondSsidUnread;ssidReadComplete=[bool]$disc.ssidReadComplete;ssidSource=$disc.source;extenders=@($extOut);macFilterScope=$(if($panel -and $panel.macFilterScope){$panel.macFilterScope}else{''});macFilter=$(if($panel -and $panel.macFilter -and $panelDiag.error -ne 'panel-backoff'){$panel.macFilter}else{[PSCustomObject]@{readable=$false;enabled=$false;mode='';scope='per-ssid-unproven';entries=@();perSsid=$null;checkedAt='';error=$(if($panelDiag.error){$panelDiag.error}else{'no-panel'})}});panelClients=$(if($panel -and $panel.clients -and $panelDiag.error -ne 'panel-backoff'){@($panel.clients)}else{@()});panelClientsReadable=[bool]($panel -and $panel.clientsReadable -and $panelDiag.error -ne 'panel-backoff');gatewayIp=$net.gateway;gatewayMac=$gatewayMac;myIp=$net.myIp;scanDiag=$diag;devices=@($devices)}
}

$CredFile=Join-Path $InstallDir 'modem-cred.txt'
function Save-ModemCred($user,$pass){
  try{ New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    $sec=ConvertTo-SecureString $pass -AsPlainText -Force
    $enc=ConvertFrom-SecureString $sec
    Set-Content -LiteralPath $CredFile -Encoding UTF8 -Value ($user+"`n"+$enc)
    return $true }catch{ Log ('save modem cred error: '+$_.Exception.Message); return $false }
}
function Get-ModemCred{
  try{ if(-not (Test-Path $CredFile)){return $null}
    $lines=@(Get-Content -LiteralPath $CredFile -Encoding UTF8)
    if($lines.Count -lt 2){return $null}
    $sec=ConvertTo-SecureString $lines[1]
    $plain=[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    return [PSCustomObject]@{user=$lines[0];pass=$plain} }catch{ return $null }
}
function Prompt-ModemCred{
  # One-time local setup only. The entered modem password is verified by a
  # real login attempt BEFORE anything is saved: a wrong password is never
  # saved and never replaces a previously saved correct one, and the dialog
  # stays open with the result so the user can correct it immediately.
  # Password stays on this PC, DPAPI-encrypted, never sent to the cloud.
  # Skipping is allowed; blocking then fails honestly.
  try{
    Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing
    $state=@{verified=$false}
    $f=New-Object System.Windows.Forms.Form
    $f.Text='تهيئة التحكم بالمودم — مرة واحدة'; $f.Width=460; $f.Height=345; $f.RightToLeft='Yes'; $f.RightToLeftLayout=$true; $f.StartPosition='CenterScreen'; $f.TopMost=$true
    $lbl=New-Object System.Windows.Forms.Label; $lbl.Text='لتنفيذ الحظر فعلياً على المودم، أدخل اسم مستخدم المودم وكلمة مروره مرة واحدة. سنفحص الدخول إلى المودم فوراً قبل الحفظ، وتُحفظ مشفرة على هذا الكمبيوتر فقط ولا تُرسل للسحابة. يمكنك التخطي الآن وإدخالها لاحقاً بإعادة تشغيل الملف. لمودم LG8245X6-10 اسم المستخدم غالباً user كما يظهر في لوحته.'; $lbl.Width=420; $lbl.Height=70; $lbl.Left=15; $lbl.Top=10; $f.Controls.Add($lbl)
    $lu=New-Object System.Windows.Forms.Label; $lu.Text='اسم المستخدم'; $lu.Left=320; $lu.Top=90; $lu.Width=110; $f.Controls.Add($lu)
    $savedCred=Get-ModemCred; $detectedModel=''; $defaultUser='admin'; try{ $preNet=Get-NetInfo; if($preNet.gateway){ $preFp=Get-OptiXstarFingerprint $preNet.gateway; if($preFp.isOptix){ $detectedModel=$(if($preFp.model){$preFp.model}else{'OptiXstar'}); $defaultUser='user'; Log ('modem prompt fingerprint model='+$detectedModel+' diag='+($preFp.diagnostics -join ' | ')) }; Close-RawHttpSession $preFp.session } }catch{}; if($detectedModel){ $lbl.Text=$lbl.Text+' تعرّفنا على مودمك '+$detectedModel+'، واسم المستخدم له user.' }; $tu=New-Object System.Windows.Forms.TextBox; $tu.Text=$(if($savedCred -and $savedCred.user -and -not ($detectedModel -and $savedCred.user -eq 'admin')){$savedCred.user}else{$defaultUser}); $tu.Left=15; $tu.Top=88; $tu.Width=290; $f.Controls.Add($tu)
    $lp=New-Object System.Windows.Forms.Label; $lp.Text='كلمة مرور المودم'; $lp.Left=320; $lp.Top=130; $lp.Width=110; $f.Controls.Add($lp)
    $tp=New-Object System.Windows.Forms.TextBox; $tp.UseSystemPasswordChar=$true; $tp.Left=15; $tp.Top=128; $tp.Width=290; $f.Controls.Add($tp)
    $eye=New-Object System.Windows.Forms.CheckBox; $eye.Text='إظهار'; $eye.Left=15; $eye.Top=160; $eye.Width=80
    $eye.Add_CheckedChanged({ $tp.UseSystemPasswordChar = -not $eye.Checked }); $f.Controls.Add($eye)
    $status=New-Object System.Windows.Forms.Label; $status.Text=''; $status.Width=420; $status.Height=48; $status.Left=15; $status.Top=188; $f.Controls.Add($status)
    $ok=New-Object System.Windows.Forms.Button; $ok.Text='فحص وحفظ وتفعيل الحظر'; $ok.Left=240; $ok.Top=245; $ok.Width=190; $f.Controls.Add($ok); $f.AcceptButton=$ok
    $skip=New-Object System.Windows.Forms.Button; $skip.Text='إبقاء الحالي / تخطي'; $skip.Left=15; $skip.Top=245; $skip.Width=110; $skip.DialogResult='Cancel'; $f.Controls.Add($skip); $f.CancelButton=$skip
    $ok.Add_Click({
      if(-not $tp.Text){ $status.ForeColor=[System.Drawing.Color]::DarkRed; $status.Text='أدخل كلمة مرور المودم أولاً، ثم اضغط «فحص وحفظ وتفعيل الحظر».'; return }
      $ok.Enabled=$false; $skip.Enabled=$false
      $status.ForeColor=[System.Drawing.Color]::DarkBlue; $status.Text='جارٍ فحص الدخول إلى المودم الآن...'; $f.Refresh()
      try{
        $cred=[PSCustomObject]@{user=$tu.Text.Trim();pass=$tp.Text}
        $check=Test-ModemLogin $cred
        if($check.ok){
          if(Save-ModemCred $cred.user $cred.pass){
            $state.verified=$true
            $status.ForeColor=[System.Drawing.Color]::DarkGreen; $status.Text=$(if($check.message){$check.message}else{'✅ نجح الدخول إلى المودم، كلمة المرور صحيحة وحُفظت مشفرة على هذا الكمبيوتر فقط.'})
            Show-ArabicDialog $status.Text 'Information'
            $f.DialogResult='OK'; $f.Close()
          }else{
            $status.ForeColor=[System.Drawing.Color]::DarkRed; $status.Text='نجح الدخول إلى المودم، لكن تعذر حفظ كلمة المرور مشفرة على هذا الكمبيوتر. لم يُفعَّل الحظر بعد؛ أعد المحاولة.'
            $ok.Enabled=$true; $skip.Enabled=$true
          }
        }elseif($check.kind -eq 'wrong-username'){
          $status.ForeColor=[System.Drawing.Color]::DarkOrange; $status.Text=$check.message; $tu.Text='user'; $ok.Enabled=$true; $skip.Enabled=$true; $tp.Focus(); $tp.SelectAll()
        }elseif($check.kind -eq 'rejected'){
          $status.ForeColor=[System.Drawing.Color]::DarkRed; $status.Text='❌ كلمة مرور المودم غير صحيحة أو اسم المستخدم غير صحيح. لم تُحفظ الكلمة الخاطئة ولم تتغير المحفوظة الحالية. صحّحها ثم اضغط «فحص وحفظ وتفعيل الحظر» مرة أخرى. انتبه: تكرار الخطأ قد يقفل المودم الدخول نحو دقيقة.'
          $ok.Enabled=$true; $skip.Enabled=$true; $tp.Focus(); $tp.SelectAll()
        }else{
          $status.ForeColor=[System.Drawing.Color]::DarkOrange; $status.Text=$check.message
          $ok.Enabled=$true; $skip.Enabled=$true
        }
      }catch{
        $status.ForeColor=[System.Drawing.Color]::DarkRed; $status.Text=('تعذر فحص الدخول إلى المودم الآن. لم تُحفظ كلمة المرور. السبب: '+$_.Exception.Message)
        $ok.Enabled=$true; $skip.Enabled=$true
      }
    })
    $f.ShowDialog() | Out-Null
    return $state.verified
  }catch{ Log ('prompt modem cred error: '+$_.Exception.Message); return $false }
}
function Sha256Hex($s){ $h=[Security.Cryptography.SHA256]::Create(); $b=$h.ComputeHash([Text.Encoding]::UTF8.GetBytes($s)); return (($b|ForEach-Object{$_.ToString('x2')}) -join '') }
function B64($s){ return [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s)) }
function New-RawHttpSession($gateway){
  # Huawei OptiXstar/ONT binds the one-time login token to the TCP
  # connection that requested it on X6 firmware, so the fingerprint,
  # GetRandCount, login.cgi and the authenticated re-read MUST share
  # one socket. Invoke-WebRequest may silently open a new connection
  # between calls and the modem then rejects a correct password.
  $client=New-Object Net.Sockets.TcpClient
  $client.ReceiveTimeout=6000; $client.SendTimeout=6000
  $iar=$client.BeginConnect($gateway,80,$null,$null)
  if(-not $iar.AsyncWaitHandle.WaitOne(6000)){ try{$client.Close()}catch{}; throw 'timeout connecting to modem' }
  $client.EndConnect($iar)
  $stream=$client.GetStream(); $stream.ReadTimeout=6000; $stream.WriteTimeout=6000
  return [PSCustomObject]@{client=$client;stream=$stream;gateway=$gateway;cookie=''}
}
function Close-RawHttpSession($sess){ if($sess){ try{$sess.stream.Close()}catch{}; try{$sess.client.Close()}catch{} } }
function Read-RawHttpLine($stream){
  $bytes=New-Object Collections.Generic.List[byte]
  while($true){ $b=$stream.ReadByte(); if($b -lt 0){ break }; if($b -eq 10){ break }; if($b -ne 13){ $bytes.Add([byte]$b) } }
  return [Text.Encoding]::UTF8.GetString($bytes.ToArray())
}
function Read-RawHttpExact($stream,[int]$count){
  $buf=New-Object byte[] $count; $off=0
  while($off -lt $count){ $n=$stream.Read($buf,$off,$count-$off); if($n -le 0){ throw 'modem closed connection mid-response' }; $off+=$n }
  return ,$buf
}
function Invoke-RawHttp($sess,$method,$path,$body,$cookie,$referer,$extraHeaders){
  $bodyBytes=New-Object byte[] 0; if($null -ne $body){ $bodyBytes=[Text.Encoding]::UTF8.GetBytes([string]$body) }
  $lines=@(($method+' '+$path+' HTTP/1.1'),('Host: '+$sess.gateway),'Connection: keep-alive','User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36','Accept: text/html,application/xhtml+xml,*/*;q=0.8','Accept-Language: en','Accept-Encoding: gzip, deflate','Pragma: no-cache','Cache-Control: no-cache')
  if($referer){ $lines+=('Referer: '+$referer); $lines+=('Origin: http://'+$sess.gateway) }
  if($cookie){ $lines+=('Cookie: '+$cookie) }
  if($extraHeaders){ foreach($hk in $extraHeaders.Keys){ $lines+=($hk+': '+$extraHeaders[$hk]) } }
  if($method -eq 'POST'){ $lines+='Content-Type: application/x-www-form-urlencoded'; $lines+=('Content-Length: '+$bodyBytes.Length) }
  $head=[Text.Encoding]::ASCII.GetBytes((($lines -join "`r`n")+"`r`n`r`n"))
  $sess.stream.Write($head,0,$head.Length)
  if($bodyBytes.Length -gt 0){ $sess.stream.Write($bodyBytes,0,$bodyBytes.Length) }
  $sess.stream.Flush()
  $statusLine=Read-RawHttpLine $sess.stream
  if($statusLine -notmatch '^HTTP/\d\.\d\s+(\d{3})'){ throw ('unexpected modem HTTP response: '+$statusLine) }
  $status=[int]$Matches[1]; $headers=@{}
  while($true){ $line=Read-RawHttpLine $sess.stream; if(-not $line){ break }
    $i=$line.IndexOf(':'); if($i -gt 0){ $k=$line.Substring(0,$i).Trim().ToLower(); $v=$line.Substring($i+1).Trim()
      if($headers.ContainsKey($k)){ $headers[$k]=$headers[$k]+'; '+$v }else{ $headers[$k]=$v } } }
  $bodyBytes=New-Object byte[] 0
  if($headers['transfer-encoding'] -and $headers['transfer-encoding'] -match 'chunked'){
    $all=New-Object Collections.Generic.List[byte]
    while($true){ $sizeLine=(Read-RawHttpLine $sess.stream).Trim(); $size=0
      try{ $size=[Convert]::ToInt32(($sizeLine -split ';')[0],16) }catch{ throw 'bad chunked modem response' }
      if($size -eq 0){ while($true){ $t=Read-RawHttpLine $sess.stream; if(-not $t){break} }; break }
      $chunk=Read-RawHttpExact $sess.stream $size; $all.AddRange($chunk)
      $crlf=Read-RawHttpExact $sess.stream 2 }
    $bodyBytes=$all.ToArray()
  }elseif($headers['content-length']){
    $len=[int]$headers['content-length']
    if($len -gt 0){ $bodyBytes=Read-RawHttpExact $sess.stream $len }
  }
  $rawLen=$bodyBytes.Length
  if($bodyBytes.Length -gt 0 -and $headers['content-encoding'] -match 'gzip|deflate'){
    try{
      $ms=New-Object IO.MemoryStream(,$bodyBytes)
      $zs=if($headers['content-encoding'] -match 'gzip'){ New-Object IO.Compression.GZipStream($ms,[IO.Compression.CompressionMode]::Decompress) }else{ New-Object IO.Compression.DeflateStream($ms,[IO.Compression.CompressionMode]::Decompress) }
      $out=New-Object IO.MemoryStream; $zs.CopyTo($out); $bodyBytes=$out.ToArray(); $zs.Close(); $ms.Close()
    }catch{ Log ('modem body decompress failed: '+$_.Exception.Message) }
  }
  $bodyOut=[Text.Encoding]::UTF8.GetString($bodyBytes)
  $setCookie=''; if($headers['set-cookie']){ $setCookie=[string]$headers['set-cookie'] }
  if($setCookie -match '(Cookie=[^;]+)'){ $sess.cookie=$Matches[1] }
  return [PSCustomObject]@{status=$status;headers=$headers;body=$bodyOut;bodyLength=$bodyBytes.Length;rawLength=$rawLen;contentType=[string]$headers['content-type'];server=[string]$headers['server'];setCookie=$setCookie}
}
function Resolve-ModemPath($current,$href,$gateway){
  # Same-gateway relative/absolute links only; never follow off-box.
  if(-not $href){ return '' }
  $h=([string]$href).Trim().Trim('"').Trim("'")
  if(-not $h -or $h -match '^(?i)(javascript:|data:|mailto:|#)'){ return '' }
  $h=($h -split '#')[0]
  if($h -match '^https?://([^/]+)(/.*)?$'){
    if($Matches[1] -ne $gateway){ return '' }
    $h=if($Matches[2]){$Matches[2]}else{'/'}
  }elseif($h.StartsWith('//')){ return '' }
  elseif(-not $h.StartsWith('/')){
    $dir=$current.Substring(0,$current.LastIndexOf('/')+1); $h=$dir+$h
  }
  # Normalise ./ and ../ segments without leaving the gateway root.
  $parts=@(); foreach($seg in ($h -split '/')){ if($seg -eq '' -or $seg -eq '.'){continue}; if($seg -eq '..'){ if($parts.Count -gt 0){$parts=$parts[0..($parts.Count-2)]}; continue }; $parts+=$seg }
  $path='/'+($parts -join '/')
  if($h.EndsWith('/') -and -not $path.EndsWith('/')){ $path+='/' }
  return $path
}
function Get-ModemPageLinks($body,$current,$gateway){
  $links=@()
  foreach($m in [regex]::Matches([string]$body,'(?is)<meta[^>]+http-equiv\s*=\s*["'']?refresh["'']?[^>]+content\s*=\s*["''][^"'']*?url\s*=\s*([^"''\s>]+)')){ $links+=$m.Groups[1].Value }
  foreach($m in [regex]::Matches([string]$body,'(?is)<(?:frame|iframe)[^>]+src\s*=\s*["'']([^"'']+)["'']')){ $links+=$m.Groups[1].Value }
  foreach($m in [regex]::Matches([string]$body,'(?is)(?:window\.location(?:\.href)?|location\.href|location\.replace|document\.location)\s*(?:=|\()\s*["'']([^"'']+)["'']')){ $links+=$m.Groups[1].Value }
  foreach($m in [regex]::Matches([string]$body,'(?is)<a[^>]+href\s*=\s*["'']([^"'']+)["'']')){ $links+=$m.Groups[1].Value }
  $out=@(); foreach($l in $links){ $p=Resolve-ModemPath $current $l $gateway; if($p -and $out -notcontains $p){ $out+=$p } }
  return $out
}
function Get-OptiXstarMarkers($body,$headers){
  $hay=[string]$body; $found=@()
  $defs=@(
    @('model','(?i)(LG8245X6-10|LG8245X6|HG8245X6|EG8145X6|HG8145X6|HN8145X6)'),
    @('optixstar','(?i)optixstar'),@('echolife','(?i)echolife'),
    @('txt_Username','txt_Username'),@('txt_Password','txt_Password'),
    @('GetRandCount','GetRandCount'),@('safelogin','(?i)safelogin'),
    @('login.cgi','login\.cgi'),@('login.asp','login\.asp'),
    @('errlogin','(?i)errlogin'),@('hwonttoken','hwonttoken'),
    @('X_HW_Token','X_HW_Token'),@('RndSecurityFormat','RndSecurityFormat'),
    @('frameset','(?i)<frameset'),@('meta-refresh','(?i)http-equiv\s*=\s*["'']?refresh'))
  foreach($d in $defs){ if($hay -match $d[1]){ $found+=$d[0] } }
  if($headers -and [string]$headers['server'] -match '(?i)huawei|optixstar|echolife'){ $found+='server-huawei' }
  if($headers -and [string]$headers['set-cookie'] -match '(?i)Cookie=sid=|Language:'){ $found+='cookie-optixstar' }
  return $found
}
function Get-OptiXstarModel($body){
  # Live evidence: the / page (80501 bytes) carries the model with the
  # suffix encoded/split (e.g. LG8245X6\x2d10), so a plain regex lost
  # the -10 and the portal showed LG8245X6. Decode common encodings and
  # allow a separator before the suffix; never invent a suffix that is
  # not present in the page in some form.
  $t=[string]$body
  $t=$t -replace '(?i)\\x2d','-' -replace '(?i)&#0*45;','-' -replace '(?i)&#x0*2d;','-' -replace '(?i)%2d','-'
  if($t -match '(?i)(LG8245X6|HG8245X6|EG8145X6|HG8145X6|HN8145X6)\s*[-_ ]\s*(\d{1,2})\b'){ return ($Matches[1].ToUpper()+'-'+$Matches[2]) }
  if($t -match '(?i)(LG8245X6|HG8245X6|EG8145X6|HG8145X6|HN8145X6)'){ return $Matches[1].ToUpper() }
  return ''
}
function Get-OptiXstarFingerprint($gateway){
  # Read-only fingerprint of the Huawei OptiXstar/ONT .asp interface.
  # Live log 2026-12-17T19:49:17 (home-agent-9): unauthenticated
  # /index.asp answered 403 (602 bytes, no markers) and the modem then
  # CLOSED the shared TCP connection, so the next probe on the same
  # socket failed on Write and the old catch broke the loop before
  # /login.asp was ever tried. Fix: login paths first, a FRESH TCP
  # session per probe path, and no break on a single path error - every
  # remaining path and discovered link is still tried. Only the session
  # whose page carries a strong fingerprint is kept, so GetRandCount /
  # login.cgi / authenticated re-read still share that one connection
  # as X6 firmware requires. No password is sent here.
  $diag=@(); $allBody=''; $markers=@(); $model=''; $reachable=$false
  $forbidden=0; $responses=0; $attempted=@()
  $queue=@('/login.asp','/html/login.asp','/asp/login.asp','/index.asp','/')
  $visited=@{}; $requests=0
  while($queue.Count -gt 0 -and $requests -lt 12){
    $path=$queue[0]; if($queue.Count -gt 1){$queue=$queue[1..($queue.Count-1)]}else{$queue=@()}
    if($visited.ContainsKey($path)){ continue }; $visited[$path]=$true; $attempted+=$path
    $sess=$null; $keep=$false
    try{
      $sess=New-RawHttpSession $gateway
      $r=Invoke-RawHttp $sess 'GET' $path $null $sess.cookie ('http://'+$gateway+'/')
      $reachable=$true; $requests++; $responses++
      $hops=0
      while(($r.status -in @(301,302,303,307,308)) -and $r.headers['location'] -and $hops -lt 3 -and $requests -lt 12){
        $loc=Resolve-ModemPath $path ([string]$r.headers['location']) $gateway
        if(-not $loc){ break }
        $diag+=($path+' -> '+$loc+' status='+$r.status)
        $path=$loc; $visited[$path]=$true
        $r=Invoke-RawHttp $sess 'GET' $path $null $sess.cookie ('http://'+$gateway+'/')
        $requests++; $responses++; $hops++
      }
      if($r.status -eq 403){ $forbidden++ }
      $body=[string]$r.body; $allBody+=("`n<!-- "+$path+" -->`n"+$body)
      $found=@(Get-OptiXstarMarkers $body $r.headers)
      foreach($f in $found){ if($markers -notcontains $f){ $markers+=$f } }
      if(-not $model){ $model=Get-OptiXstarModel $body }
      $cookieNames=@(); if($r.setCookie){ foreach($m in [regex]::Matches([string]$r.setCookie,'([A-Za-z0-9_-]+)=')){ if($cookieNames -notcontains $m.Groups[1].Value){$cookieNames+=$m.Groups[1].Value} } }
      $diag+=($path+' status='+$r.status+' type='+$r.contentType+' len='+$r.bodyLength+' raw='+$r.rawLength+' server='+$r.server+' cookies='+($cookieNames -join ',')+' markers='+($found -join ','))
      $strong=($model -or ($markers -contains 'txt_Username') -or ($markers -contains 'GetRandCount') -or ($markers -contains 'safelogin') -or ($markers -contains 'login.cgi') -or ($markers -contains 'optixstar') -or (($markers -contains 'login.asp') -and ($markers -contains 'txt_Password')))
      if($strong){
        $keep=$true
        return [PSCustomObject]@{reachable=$true;isOptix=$true;refused=$false;forbiddenCount=$forbidden;attemptedPaths=$attempted;model=$model;session=$sess;body=$allBody;markers=$markers;diagnostics=$diag;detail='OptiXstar fingerprint markers='+($markers -join ',')}
      }
      # Inspect even a 403 body for same-gateway links before moving on;
      # a 403 alone never proves the model.
      $links=@(Get-ModemPageLinks $body $path $gateway)
      $queue=@($links | Where-Object { -not $visited.ContainsKey($_) }) + @($queue | Where-Object { $links -notcontains $_ })
    }catch{
      $diag+=($path+' error='+($_.Exception.Message -replace '\s+',' '))
      # One dead path/connection never stops the remaining probes.
      continue
    }finally{
      if(-not $keep){ Close-RawHttpSession $sess }
    }
  }
  $refused=[bool]($reachable -and $responses -gt 0 -and $forbidden -eq $responses)
  $detail=if($refused){'modem refused every fingerprint page with 403: '+($diag -join ' | ')}else{'no OptiXstar fingerprint: '+($diag -join ' | ')}
  return [PSCustomObject]@{reachable=$reachable;isOptix=$false;refused=$refused;forbiddenCount=$forbidden;attemptedPaths=$attempted;model='';session=$null;body=$allBody;markers=$markers;diagnostics=$diag;detail=$detail}
}
function Disconnect-OptiXstar($sess,$indexBody){
  # Best-effort logout so the check does not hold the modem session
  # (or kick the owner's browser session) until the idle timeout.
  try{
    $tok=''
    if($indexBody -match 'id="hwonttoken"\s+value="([0-9a-fA-F]+)"'){ $tok=$Matches[1] }
    elseif($indexBody -match 'id="onttoken"\s+value="([0-9a-fA-F]+)"'){ $tok=$Matches[1] }
    if($tok){ Invoke-RawHttp $sess 'POST' '/logout.cgi?RequestFile=html/logout.html' ('x.X_HW_Token='+$tok) $sess.cookie ('http://'+$sess.gateway+'/index.asp') | Out-Null }
    else{ Invoke-RawHttp $sess 'GET' '/asp/Logout.asp' $null $sess.cookie ('http://'+$sess.gateway+'/index.asp') | Out-Null }
  }catch{}
  Close-RawHttpSession $sess
}
function Connect-OptiXstar($gateway,$cred,$sess){
  # One real login attempt only (repeated failures lock the panel for
  # about a minute). Changes no modem setting. Success is proven by
  # re-reading /index.asp authenticated on the same connection.
  $base='http://'+$gateway
  try{
    $tokResp=Invoke-RawHttp $sess 'POST' '/asp/GetRandCount.asp' '' $null ($base+'/')
    $tokText=([string]$tokResp.body).Trim([char]0xFEFF,' ',"`r","`n","`t")
    $token=''
    if($tokText -match '([0-9a-fA-F]{16,})'){ $token=$Matches[1] }
    if(-not $token){ return [PSCustomObject]@{ok=$false;kind='unsupported';detail='OptiXstar token endpoint unrecognised';session=$sess;indexBody='';model=''} }
    $form='UserName='+[Uri]::EscapeDataString($cred.user)+'&PassWord='+[Uri]::EscapeDataString((B64 $cred.pass))+'&Language=english&x.X_HW_Token='+[Uri]::EscapeDataString($token)
    $login=Invoke-RawHttp $sess 'POST' '/login.cgi' $form 'Cookie=body:Language:english:id=-1' ($base+'/')
    $sid=''
    if($login.setCookie -match 'sid=([^;:]+)'){ $sid=$Matches[1] }
    elseif($sess.cookie -match 'sid=([^;:]+)'){ $sid=$Matches[1] }
    $cookie=if($sid){'Cookie=sid='+$sid+':Language:english:id=1'}else{$sess.cookie}
    $idx=Invoke-RawHttp $sess 'GET' '/index.asp' $null $cookie ($base+'/')
    $body=[string]$idx.body
    $model=Get-OptiXstarModel $body
    $isLoginPage=($body -match 'txt_Username|txt_Password|errlogin|Login failed|incorrect')
    $isAuthed=(-not $isLoginPage) -and ($body -match 'Logout') -and ($body -match 'LG8245X6|Network connection status|Fast Setting|Overview|OptiXstar')
    if($isAuthed){ $sess.cookie=$cookie; return [PSCustomObject]@{ok=$true;kind='ok';detail='OptiXstar login verified by authenticated index.asp re-read';session=$sess;indexBody=$body;model=$model} }
    if($isLoginPage -or -not $sid){ return [PSCustomObject]@{ok=$false;kind='rejected';detail='OptiXstar login rejected (login page returned, no session)';session=$sess;indexBody=$body;model=$model} }
    return [PSCustomObject]@{ok=$false;kind='unsupported';detail='OptiXstar login response unrecognised; authenticated state unproven';session=$sess;indexBody=$body;model=$model}
  }catch{
    return [PSCustomObject]@{ok=$false;kind='unreachable';detail=$_.Exception.Message;session=$sess;indexBody='';model=''}
  }
}
function Test-OptiXstarLogin($gateway,$cred,$fp){
  $conn=Connect-OptiXstar $gateway $cred $fp.session
  $model=if($conn.model){$conn.model}elseif($fp.model){$fp.model}else{'LG8245X6-10'}
  if($conn.ok){
    Disconnect-OptiXstar $conn.session $conn.indexBody
    return [PSCustomObject]@{ok=$true;kind='ok';model=$model;detail=$conn.detail;message=('✅ نجح الدخول إلى مودم '+$model+'، كلمة المرور صحيحة وحُفظت مشفرة على هذا الكمبيوتر فقط. الحظر لهذا الطراز لا يُعلن ناجحاً إلا بعد إعادة قراءة قائمة فلترة MAC من المودم نفسه عند أول أمر حظر؛ إن لم تتحها صلاحية حسابك فسنعلن ذلك صراحة دون ادعاء نجاح.')}
  }
  Close-RawHttpSession $conn.session
  return [PSCustomObject]@{ok=$false;kind=$conn.kind;model=$model;detail=$conn.detail}
}
function Test-HuaweiLogin($gateway,$cred){
  # Real login attempt only; changes no modem setting. 'rejected' is returned
  # only when the Huawei HiLink endpoint recognised the request and refused
  # the credentials, so a wrong password is reported as wrong, not unknown.
  $base='http://'+$gateway; $sess=New-Object Microsoft.PowerShell.Commands.WebRequestSession
  try{ $tokInfo=Invoke-RestMethod -Uri ($base+'/api/webserver/SesTokInfo') -WebSession $sess -TimeoutSec 6 -ErrorAction Stop }catch{ return [PSCustomObject]@{ok=$false;kind='unknown';detail=$_.Exception.Message} }
  $token=[string]$tokInfo.response.TokInfo
  if(-not $token){ return [PSCustomObject]@{ok=$false;kind='unknown';detail='no Huawei token'} }
  $pwd=B64 (Sha256Hex ($cred.user + (B64 (Sha256Hex $cred.pass)) + $token))
  $userXml=[Security.SecurityElement]::Escape($cred.user)
  $loginXml='<?xml version="1.0" encoding="UTF-8"?><request><Username>'+$userXml+'</Username><Password>'+$pwd+'</Password><password_type>4</password_type></request>'
  try{ $lr=Invoke-RestMethod -Method Post -Uri ($base+'/api/user/login') -Body $loginXml -ContentType 'text/xml' -WebSession $sess -Headers @{'__RequestVerificationToken'=$token} -TimeoutSec 6 -ErrorAction Stop }catch{ return [PSCustomObject]@{ok=$false;kind='unknown';detail=$_.Exception.Message} }
  if([string]$lr.response -eq 'OK'){ return [PSCustomObject]@{ok=$true;kind='ok';detail='Huawei HiLink login verified'} }
  return [PSCustomObject]@{ok=$false;kind='rejected';detail='Huawei login rejected'}
}
function Test-ZteLogin($gateway,$cred){
  # Real login attempt only; changes no modem setting. 'rejected' only when
  # the ZTE goform endpoint answered with a login result refusing entry.
  $base='http://'+$gateway; $sess=New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $headers=@{Referer=($base+'/')}
  $ld=''; $ldSeen=$false
  try{ $g=Invoke-RestMethod -Uri ($base+'/goform/goform_get_cmd_process?isTest=false&cmd=LD') -WebSession $sess -Headers $headers -TimeoutSec 6 -ErrorAction Stop; $ld=[string]$g.LD; $ldSeen=($null -ne $g.PSObject.Properties['LD']) }catch{}
  $passEnc=if($ld){ Sha256Hex ((Sha256Hex $cred.pass)+$ld) }else{ B64 $cred.pass }
  try{ $login=Invoke-RestMethod -Method Post -Uri ($base+'/goform/goform_set_cmd_process') -Body @{isTest='false';goformId='LOGIN';password=$passEnc} -WebSession $sess -Headers $headers -TimeoutSec 6 -ErrorAction Stop }catch{ return [PSCustomObject]@{ok=$false;kind='unknown';detail=$_.Exception.Message} }
  if($null -eq $login.PSObject.Properties['result']){ return [PSCustomObject]@{ok=$false;kind='unknown';detail='no ZTE login result'} }
  if([string]$login.result -eq '0' -or [string]$login.result -eq 'success'){ return [PSCustomObject]@{ok=$true;kind='ok';detail='ZTE login verified'} }
  if($ldSeen -or [string]$login.result){ return [PSCustomObject]@{ok=$false;kind='rejected';detail='ZTE login rejected'} }
  return [PSCustomObject]@{ok=$false;kind='unknown';detail='ZTE login unrecognised'}
}
function Test-ModemLogin($cred){
  $net=Get-NetInfo
  if(-not $net.gateway){ return [PSCustomObject]@{ok=$false;kind='unreachable';message='⚠️ تعذر الوصول إلى المودم: لم يُعرف عنوان بوابته من الشبكة الحالية، فلم نتحقق من كلمة المرور ولم تُحفظ. يبدو أن الكمبيوتر على شبكة أخرى أو غير متصل بشبكة البيت؛ اتصل بشبكة البيت نفسها ثم أعد المحاولة، أو تخطَّ الآن.'} }
  $fp=Get-OptiXstarFingerprint $net.gateway
  Log ('optixstar fingerprint diag: '+($fp.diagnostics -join ' | '))
  if(-not $fp.reachable){
    Log ('modem fingerprint unreachable: '+$fp.detail)
    return [PSCustomObject]@{ok=$false;kind='unreachable';message=('⚠️ المودم لا يستجب على عنوان بوابته ('+$net.gateway+') من هذا الكمبيوتر، فلم نتحقق من كلمة المرور ولم تُحفظ ولا نقول إنها خاطئة. تأكد أن الكمبيوتر متصل بشبكة البيت نفسها لا بشبكة أخرى، وأن المودم مشغّل، ثم أعد المحاولة، أو تخطَّ الآن.')}
  }
  if($fp.refused){
    Log ('modem fingerprint refused 403 on all paths: '+($fp.attemptedPaths -join ','))
    return [PSCustomObject]@{ok=$false;kind='unsupported';message=('⚠️ استجاب مودمك على عنوان بوابته ('+$net.gateway+') لكنه رفض صفحات التعرّف من مساعد المنزل (403) وأغلق الاتصال، فلم نتحقق من كلمة المرور ولم تُحفظ ولا نقول إنها خاطئة، ولن نطلب منك اسم الطراز. سيُرسل طلب دعم تقني تلقائياً من فحص الشبكة ببيانات تقنية فقط دون أي كلمة مرور. الخطوة التالية: افتح لوحة المودم من متصفح هذا الكمبيوتر وتأكد أن صفحة الدخول تظهر، ثم أعد المحاولة مرة واحدة؛ إن تكرر الرفض أرسل لقطة صفحة الدخول فقط دون أي كلمة مرور، أو تخطَّ الآن.')}
  }
  if($fp.isOptix){
    $knownModel=$(if($fp.model){$fp.model}else{'OptiXstar'})
    if($cred.user -eq 'admin'){
      Close-RawHttpSession $fp.session
      return [PSCustomObject]@{ok=$false;kind='wrong-username';model=$knownModel;message=('⚠️ تعرّفنا على مودم '+$knownModel+'، وحساب دخول لوحته الظاهر هو user لا admin، فلم نجرّب الدخول حتى لا تُستهلك محاولة وقد تقفل اللوحة. غيّرنا اسم المستخدم إلى user؛ اضغط «فحص وحفظ وتفعيل الحظر» مرة أخرى بنفس كلمة المرور.')}
    }
    $o=Test-OptiXstarLogin $net.gateway $cred $fp
    if($o.ok -or $o.kind -eq 'rejected'){ return $o }
    Log ('optixstar login check '+$o.kind+': '+$o.detail)
    if($o.kind -eq 'unreachable'){ return [PSCustomObject]@{ok=$false;kind='unreachable';message=('⚠️ تعرّفنا على مودم '+$o.model+' لكنه توقف عن الاستجابة أثناء فحص الدخول، فلم تُحفظ كلمة المرور ولا نقول إنها خاطئة. تأكد أن الكمبيوتر على شبكة البيت نفسها ثم أعد المحاولة، أو تخطَّ الآن.')} }
    return [PSCustomObject]@{ok=$false;kind='unsupported';message=('⚠️ تعرّفنا على مودم '+$o.model+' لكن واجهة دخوله في هذه النسخة غير مدعومة بعد، فلم نتحقق من كلمة المرور ولم تُحفظ ولا نقول إنها خاطئة. أرسل لقطة صفحة دخول المودم دون أي كلمة مرور لنضيف دعمها، أو تخطَّ الآن.')}
  }
  $h=Test-HuaweiLogin $net.gateway $cred
  if($h.ok -or $h.kind -eq 'rejected'){ return $h }
  $z=Test-ZteLogin $net.gateway $cred
  if($z.ok -or $z.kind -eq 'rejected'){ return $z }
  Log ('modem login check unknown: huawei='+$h.detail+' zte='+$z.detail)
  return [PSCustomObject]@{ok=$false;kind='unsupported';message=('⚠️ استجاب جهاز البوابة ('+$net.gateway+') لكن طرازه غير مدعوم بعد في مساعد المنزل، فلم نتحقق من كلمة المرور ولم تُحفظ ولا نقول إنها خاطئة. أرسل اسم الطراز كما يظهر في لوحة المودم أو ملصقه دون أي كلمة مرور لنضيف دعمه، أو تخطَّ الآن.')}
}
function New-AdapterCapability($vendor,$interfaceFamily,$model,$firmware,$provider,$accountRole,$operatingMode,$scope,$effect,$coverage,$listLimit,$disconnect,$supportState,$provenScope,$note){
  # home-agent-16 / v2.1.48 Saudi-Gulf phase 1: ONE capability contract.
  # supportState has exactly three values; no full/partial claim.
  if(@('supported-proven','known-unsupported','unknown') -notcontains $supportState){ $supportState='unknown' }
  if(@('per-ssid','band','global','parental') -notcontains $scope){ $scope='per-ssid' }
  if(@('association-denied','internet-only','unproven') -notcontains $effect){ $effect='unproven' }
  if(@('immediate','reconnect','unproven') -notcontains $disconnect){ $disconnect='unproven' }
  $cov=[ordered]@{}
  foreach($k in @('2.4','5','6','guest','ethernet','mesh-extender','ipv6')){
    $v=$null; if($coverage -and $coverage.ContainsKey($k)){ $v=$coverage[$k] }
    $cov[$k]=$(if($v -eq $true -or $v -eq 'proven'){'proven'}else{'unproven'})
  }
  return [PSCustomObject]@{
    vendor=[string]$vendor;interfaceFamily=[string]$interfaceFamily
    model=[string]$model;firmware=[string]$firmware;provider=[string]$provider
    accountRole=[string]$accountRole;operatingMode=[string]$operatingMode
    scope=$scope;effect=$effect;coverage=$cov
    listLimit=$(if($listLimit -and [int]$listLimit -gt 0){[int]$listLimit}else{$null})
    disconnect=$disconnect;supportState=$supportState
    provenScope=[string]$provenScope;comprehensiveProven=$false
    note=[string]$note}
}
function Get-P0SupportMatrix{
  $rows=@()
  $rows+=New-AdapterCapability 'Huawei' 'OptiXstar ONT .asp' 'LG8245X6-10' 'V500R022C10SPC200' 'Zain' 'user' 'ont-router' 'per-ssid' 'association-denied' @{'5'='proven'} $null 'unproven' 'supported-proven' 'SSID5 association only' 'Proven partially only: per-SSID Wi-Fi Filtering made the device Offline on SSID5, then it joined the second SSID. SSID1/extender/guest/ethernet/IPv6 unproven; not comprehensive.'
  $rows+=New-AdapterCapability 'Huawei' 'OptiXstar ONT .asp' 'LG8245X6-10' 'V500R022C10SPC200' 'Zain' 'user' 'ont-router' 'global' 'unproven' @{} $null 'unproven' 'known-unsupported' '' 'Global X_HW_Security.MacFilter listed the device but it stayed Online on SSID5 with working internet; never used by home-agent-16.'
  $rows+=New-AdapterCapability 'Huawei' 'OptiXstar ONT .asp' 'LG8245X6-10' 'V500R022C10SPC200' 'Zain' 'user' 'ont-router' 'per-ssid' 'unproven' @{} $null 'unproven' 'unknown' '' 'Comprehensive SSID1+SSID5+extender: per-SSID adapter implemented, unproven until live test on both SSIDs and extender.'
  foreach($m in @('LG8245X6','DG8245W2','DG8245V','HG8245Q','HG8245T','HG8245W5')){
    $rows+=New-AdapterCapability 'Huawei' 'OptiXstar/EchoLife ONT' $m '' '' '' 'ont-router' 'per-ssid' 'unproven' @{} $null 'unproven' 'known-unsupported' '' 'Saudi/Gulf P0: recognised, no proven control adapter yet; shared services work.'
  }
  foreach($m in @('G-240W-B','I-240W-A')){
    $rows+=New-AdapterCapability 'Nokia' 'Nokia ONT' $m '' '' '' 'ont-router' 'per-ssid' 'unproven' @{} $null 'unproven' 'known-unsupported' '' 'Saudi/Gulf P0: recognised, no proven control adapter yet; shared services work.'
  }
  foreach($m in @('H155-381','H155-382','H155-383')){
    $rows+=New-AdapterCapability 'Huawei' 'HiLink CPE' $m '' '' '' 'router' 'per-ssid' 'unproven' @{} $null 'unproven' 'known-unsupported' '' 'Saudi/Gulf P0: recognised, no proven control adapter yet (former full claim corrected); shared services work.'
  }
  return $rows
}
function Resolve-AdapterCapability($brand,$model,$family,$firmware,$provider,$accountRole,$operatingMode){
  $m=([string]$model).ToUpper().Trim()
  $fw=([string]$firmware).ToUpper().Trim()
  if($m -eq 'LG8245X6-10' -and $fw -eq 'V500R022C10SPC200'){
    return (Get-P0SupportMatrix)[0]
  }
  if($m -eq 'LG8245X6-10'){
    return New-AdapterCapability 'Huawei' 'OptiXstar ONT .asp' $m $fw $provider $accountRole 'ont-router' 'per-ssid' 'unproven' @{} $null 'unproven' 'unknown' '' 'Exact firmware unread or different from V500R022C10SPC200; SSID5 proof is not attributed to this unit.'
  }
  foreach($row in @(Get-P0SupportMatrix)){
    if($row.model -eq $m -and $m){ return $row }
  }
  if($m){
    return New-AdapterCapability $brand $family $model $fw $provider $accountRole $operatingMode 'per-ssid' 'unproven' @{} $null 'unproven' 'known-unsupported' '' 'Recognised model, no proven control adapter yet.'
  }
  return New-AdapterCapability $brand $family '' $fw $provider $accountRole $operatingMode 'per-ssid' 'unproven' @{} $null 'unproven' 'unknown' '' 'Model not identified.'
}
function Get-FirmwareFromBody($body){
  $t=[string]$body -replace '(?i)\\x2d','-' -replace '(?i)%2d','-'
  if($t -match '(V\d{3}R\d{3}C\d{2}SPC\d{3})'){ return $Matches[1].ToUpper() }
  return ''
}
function Get-ProviderFromBody($body){
  $t=[string]$body
  if($t -match '(?i)\bzain\b'){ return 'Zain' }
  if($t -match '(?i)\bstc\b'){ return 'STC' }
  if($t -match '(?i)mobily'){ return 'Mobily' }
  if($t -match '(?i)ooredoo'){ return 'Ooredoo' }
  if($t -match '(?i)etisalat'){ return 'e&' }
  return ''
}
function Get-ModemLayers($brand,$model,$operatingMode){
  if($operatingMode -eq 'ont-router'){
    return @([PSCustomObject]@{role='ont-router';vendor=[string]$brand;model=[string]$model;evidence='ONT and router combined by model family; extenders behind it are not read without sign-in'})
  }
  if($operatingMode -eq 'mesh'){
    return @([PSCustomObject]@{role='mesh';vendor=[string]$brand;model=[string]$model;evidence='Mesh node by model; other nodes are not read without sign-in'})
  }
  if($operatingMode -eq 'router'){
    return @([PSCustomObject]@{role='router';vendor=[string]$brand;model=[string]$model;evidence='Router/gateway by model; any ONT behind it is not read without sign-in'})
  }
  return @([PSCustomObject]@{role='unknown';vendor='';model='';evidence='ONT/router/Mesh layers not read without sign-in'})
}
function Complete-ModemIdentity($id){
  $cap=Resolve-AdapterCapability $id.brand $id.model $id.family $id.firmware $id.provider $id.accountRole $id.operatingMode
  $id | Add-Member -NotePropertyName supportState -NotePropertyValue $cap.supportState -Force
  $id | Add-Member -NotePropertyName capability -NotePropertyValue $cap -Force
  $id | Add-Member -NotePropertyName layers -NotePropertyValue @(Get-ModemLayers $id.brand $id.model $id.operatingMode) -Force
  # Legacy supportLevel only routes a support request; never 'full'.
  $id.supportLevel=$(if($cap.supportState -eq 'known-unsupported'){'unsupported'}elseif($id.model){'partial'}else{'unknown'})
  return $id
}
function Get-ModemIdentity($gateway){
  # Read-only modem identity for the support loop: brand/model/family/gateway
  # and support level only. Never sends or returns a username or password,
  # SSID, MAC address, or browsing content.
  $id=[PSCustomObject]@{brand='';model='';family='';gateway=[string]$gateway;supportLevel='unknown';supportState='unknown';firmware='';provider='';accountRole='';operatingMode='';layers=@();capability=$null;reachable=$false}
  if(-not $gateway){ $id.supportLevel='unreachable'; return (Complete-ModemIdentity $id) }
  $fp=Get-OptiXstarFingerprint $gateway
  Log ('modem identity fingerprint diag: '+($fp.diagnostics -join ' | '))
  if($fp.isOptix){
    $id.brand='Huawei'; $id.model=$(if($fp.model){$fp.model}else{'OptiXstar'})
    $id.family='OptiXstar ONT .asp'; $id.operatingMode='ont-router'
    $id.firmware=Get-FirmwareFromBody $fp.body
    $id.provider=Get-ProviderFromBody $fp.body
    $id.reachable=$true
    Close-RawHttpSession $fp.session; return (Complete-ModemIdentity $id)
  }
  if($fp.refused){ $id.supportLevel='refused'; $id.reachable=$true; $done=Complete-ModemIdentity $id; $done.supportLevel='refused'; return $done }
  if(-not $fp.reachable){ $id.supportLevel='unreachable'; $done=Complete-ModemIdentity $id; $done.supportLevel='unreachable'; return $done }
  $id.reachable=$true; $body=[string]$fp.body
  $modelRe='(LG8245X6-10|LG8245X6|DG8245W2|DG8245V|HG8245Q|HG8245T|HG8245W5|G-240W-B|I-240W-A|H155-381|H155-382|H155-383|H122-373|H112-372|H158-381|B535-235|B618s-22d|MC888|MC801A|F660|NX510v|Archer [A-Z0-9]+|Deco [A-Z0-9]+|G-2425G-A|Beacon 3|RT-AX[0-9]+U)'
  foreach($path in @('/','/html/home.html')){
    if($body -match $modelRe){ $id.model=$Matches[1]; break }
    try{ $r=Invoke-WebRequest -Uri ('http://'+$gateway+$path) -UseBasicParsing -TimeoutSec 4 -MaximumRedirection 3; $body=[string]$r.Content }catch{ continue }
  }
  if($body -match $modelRe){ $id.model=$Matches[1] }
  $id.firmware=Get-FirmwareFromBody $body
  $id.provider=Get-ProviderFromBody $body
  if($id.model -match '^(LG8245|DG8245|HG8245)'){ $id.brand='Huawei'; $id.family='OptiXstar ONT .asp'; $id.operatingMode='ont-router' }
  elseif($id.model -match '^(G-240W|I-240W|G-2425)'){ $id.brand='Nokia'; $id.family='Nokia ONT'; $id.operatingMode='ont-router' }
  elseif($body -match '(?i)huawei|brovi|hilink'){ $id.brand='Huawei'; $id.family='HiLink CPE'; $id.operatingMode='router' }
  elseif($body -match '(?i)zte|goform'){ $id.brand='ZTE'; $id.family='ZTE goform'; $id.operatingMode='router' }
  elseif($body -match '(?i)tp-link|tplink'){ $id.brand='TP-Link'; $id.operatingMode=$(if($id.model -match '^Deco'){'mesh'}else{'router'}) }
  elseif($body -match '(?i)nokia'){ $id.brand='Nokia'; $id.operatingMode=$(if($id.model -match '^Beacon'){'mesh'}else{'router'}) }
  elseif($body -match '(?i)netgear'){ $id.brand='Netgear'; $id.operatingMode='router' }
  elseif($body -match '(?i)asus'){ $id.brand='ASUS'; $id.operatingMode='router' }
  return (Complete-ModemIdentity $id)
}

function Get-SsidNamesFromModemPage($body){
  # SSID values actually present in an authenticated modem page only.
  # No name is guessed from model, band, or the connected network.
  $names=@();$seen=@{}
  $patterns=@(
    '(?is)<input[^>]+(?:name|id)\s*=\s*["''][^"'']*SSID[^"'']*["''][^>]*value\s*=\s*["'']([^"'']{1,32})["'']',
    '(?is)<input[^>]+value\s*=\s*["'']([^"'']{1,32})["''][^>]*(?:name|id)\s*=\s*["''][^"'']*SSID[^"'']*["'']',
    '(?i)(?:var\s+)?[A-Za-z0-9_]*(?:SSID|Ssid)[A-Za-z0-9_]*\s*=\s*["'']([^"'']{1,32})["'']',
    '(?i)"SSID"\s*:\s*"([^"]{1,32})"',
    '(?i)(?:WlanSsid|ssidName|WiFiName|wlan_name)\s*[:=]\s*["'']([^"'']{1,32})["'']',
    '(?is)<input[^>]+(?:name|id)\s*=\s*["''][^"'']*(?:wlan|wifi)[^"'']*["''][^>]*value\s*=\s*["'']([^"'']{1,32})["'']'
  )
  $decodedBody=([string]$body) -replace '(?i)\\x2d','-' -replace '(?i)\\x20',' '
  foreach($pat in $patterns){
    foreach($m in [regex]::Matches($decodedBody,$pat)){
      $v=$m.Groups[1].Value.Trim()
      if(-not $v -or $v -match '[<>{}\\]|function|undefined|null|SSID' -or $v.Length -gt 32){continue}
      $k=$v.ToLower();if($seen.ContainsKey($k)){continue};$seen[$k]=$true;$names+=$v
    }
  }
  return @($names | Select-Object -First 4)
}
function Get-ExtendersFromModemPage($body,$ssidNames){
  $out=@();$seen=@{}
  $segments=@()
  foreach($m in [regex]::Matches([string]$body,'(?is)st[A-Za-z0-9_]+\([^)]*\)')){$segments+=$m.Value}
  foreach($m in [regex]::Matches([string]$body,'(?is)<tr[^>]*>.*?</tr>')){$segments+=$m.Value}
  foreach($seg in $segments){
    if($seg -notmatch '(?i)repeater|extender|mesh|access[ -]?point|موسع'){continue}
    $mac='';if($seg -match '([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}'){$mac=$Matches[0].ToUpper().Replace('-',':')}
    if(-not $mac -or $seen.ContainsKey($mac)){continue};$seen[$mac]=$true
    $ssid='';foreach($n in @($ssidNames)){if($n -and $seg.Contains($n)){$ssid=$n;break}}
    $out+=@([PSCustomObject]@{name='موسع شبكة';mac=$mac;ssid=$ssid;band='';source='modem-panel';confidence='modem-panel';status='configured';isExtender=$true})
  }
  return $out
}
function Get-DeviceAccessFromModemPage($body,$ssidNames,$extenders){
  # Device -> SSID/access-point only when one modem-page record carries
  # both the device MAC and the SSID/extender it is attached to.
  $map=@{}
  $segments=@()
  foreach($m in [regex]::Matches([string]$body,'(?is)st[A-Za-z0-9_]+\([^)]*\)')){$segments+=$m.Value}
  foreach($m in [regex]::Matches([string]$body,'(?is)<tr[^>]*>.*?</tr>')){$segments+=$m.Value}
  foreach($seg in $segments){
    $macs=@([regex]::Matches($seg,'([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}') | ForEach-Object { $_.Value.ToUpper().Replace('-',':') })
    if($macs.Count -eq 0){continue}
    $ssid='';foreach($n in @($ssidNames)){if($n -and $seg.Contains($n)){$ssid=$n;break}}
    $apMac='';$apName='';$ap=''
    foreach($e in @($extenders)){
      if($e.mac -and $macs -contains $e.mac){$apMac=$e.mac;$apName=$e.name;$ap='extender';break}
    }
    if(-not $ssid -and -not $ap){continue}
    foreach($mac in $macs){
      if($apMac -and $mac -eq $apMac){continue}
      if(-not $map.ContainsKey($mac)){
        $map[$mac]=[PSCustomObject]@{ssid=$ssid;accessPoint=$ap;accessPointMac=$apMac;accessPointName=$apName}
      }
    }
  }
  return $map
}

function Get-PanelRecordFields($seg){
  # LG8245X6-10 (V500R022C10SPC200, Zain) index.asp client table shows
  # per device: SSID1/SSID5, Online/Offline, connection duration and an
  # «Add to Blacklist» button. Read those facts from the SAME record
  # that carries the MAC; never guess any of them.
  $f=[PSCustomObject]@{ssidIndex='';online='';duration='';blacklist=''}
  if($seg -match '(?i)\bSSID\s*([1-9])\b'){ $f.ssidIndex='SSID'+$Matches[1] }
  if($seg -match '(?i)\bOffline\b|\bDisconnected\b'){ $f.online='offline' }
  elseif($seg -match '(?i)\bOnline\b|\bConnected\b'){ $f.online='online' }
  if($seg -match '(?i)Add\s+to\s+Blacklist'){ $f.blacklist='not-listed' }
  elseif($seg -match '(?i)(Remove|Delete)\s+from\s+Blacklist|\bBlacklisted\b'){ $f.blacklist='listed' }
  if($seg -match '(\d+\s*(?:h|hour|hours|ساعة|ساعات)\s*\d*\s*(?:m|min|minute|minutes|دقيقة|دقائق)?|\d{1,3}:\d{2}:\d{2})'){ $f.duration=$Matches[1].Trim() }
  return $f
}
function Get-UserDeviceFields($seg){
  # Positional USERDevice record from GetLanUserDevInfo (Huawei ONT
  # family, panel index.asp table): 0 domain, 1 IP, 2 MAC, 3 PortID
  # (SSID1/SSID5/LANn), 6 Status (Online/Offline), 8 duration,
  # 9 hostname. Used ONLY when fields 1/2 really are this record's
  # IP/MAC; otherwise nothing is inferred from position.
  $f=[PSCustomObject]@{ssidIndex='';online='';duration='';blacklist=''}
  $parts=@([regex]::Matches([string]$seg,'"((?:[^"\\]|\\.)*)"') | ForEach-Object { $_.Groups[1].Value })
  if($parts.Count -ge 7 -and $parts[1] -match '^\d+\.\d+\.\d+\.\d+$' -and $parts[2] -match '^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$'){
    if($parts[3] -match '^SSID([1-9])$'){ $f.ssidIndex='SSID'+$Matches[1] }
    if($parts[6] -match '^(?i)Online$'){ $f.online='online' }
    elseif($parts[6] -match '^(?i)Offline$'){ $f.online='offline' }
    if($parts.Count -ge 9 -and $parts[8]){ $f.duration=[string]$parts[8] }
  }
  return $f
}
function Get-SsidIndexMapFromModemPage($body){
  # Explicit SSID index -> name pairing only: a WLAN config record
  # whose domain is ...WLANConfiguration.N and whose SSID field is the
  # name (stWlan*(domain,?,ssid,...) on this firmware family), or an
  # input named SSIDN carrying the name as its value. No pairing in
  # the page = no mapping; the portal then shows SSID5 as-is.
  $map=@{}
  $decoded=([string]$body) -replace '(?i)\\x2d','-' -replace '(?i)\\x20',' '
  foreach($m in [regex]::Matches($decoded,'(?is)stWlan\w*\(([^)]*)\)')){
    $parts=@([regex]::Matches($m.Groups[1].Value,'"((?:[^"\\]|\\.)*)"') | ForEach-Object { $_.Groups[1].Value })
    if($parts.Count -ge 3 -and $parts[0] -match 'WLANConfiguration\.(\d+)'){
      $idx='SSID'+$Matches[1]; $name=([string]$parts[2]).Trim()
      if($name -and $name.Length -le 32 -and $name -notmatch '[<>{}\\]|^SSID\d+$' -and -not $map.ContainsKey($idx)){ $map[$idx]=$name }
    }
  }
  foreach($m in [regex]::Matches($decoded,'(?is)<input[^>]+(?:name|id)\s*=\s*["'']SSID([1-9])["''][^>]*value\s*=\s*["'']([^"'']{1,32})["'']')){
    $idx='SSID'+$m.Groups[1].Value; $name=$m.Groups[2].Value.Trim()
    if($name -and -not $map.ContainsKey($idx)){ $map[$idx]=$name }
  }
  return $map
}
function Get-DevicesFromModemPage($body,$ssidNames,$extenders,$gatewayIp){
  # Authenticated modem user-device records: one segment (stXxx(...) call
  # or table row) carrying BOTH a device MAC and its current IP. This is
  # the source that finds a phone ARP missed (sleeping, client isolation
  # between SSIDs, behind an extender). SSID/access-point only when the
  # same record actually carries them; nothing is guessed. BSSID-only
  # config segments have no client IP and are skipped. Private/locally
  # administered MACs are kept; broadcast/multicast are dropped.
  $out=@();$seen=@{}
  $decoded=([string]$body) -replace '(?i)\\x3a',':' -replace '(?i)\\x2d','-' -replace '(?i)&#0*58;',':' -replace '(?i)&#0*45;','-'
  $segments=@()
  # USERDevice records split on the constructor itself: a hostname
  # containing ')' used to truncate the regex segment before the
  # Status/PortID fields were ever seen (home-agent-15).
  $udParts=[regex]::Split($decoded,'new\s+USERDevice\(')
  for($ui=1;$ui -lt $udParts.Count;$ui++){
    $useg='USERDevice('+$udParts[$ui]
    $uend=$useg.IndexOf('),')
    if($uend -gt 0){ $useg=$useg.Substring(0,$uend+1) }
    $segments+=$useg
  }
  foreach($m in [regex]::Matches($decoded,'(?is)(?:st[A-Za-z0-9_]+|USERDeviceNew)\([^)]*\)')){$segments+=$m.Value}
  foreach($m in [regex]::Matches($decoded,'(?is)<tr[^>]*>.*?</tr>')){$segments+=$m.Value}
  $extMacs=@(@($extenders)|ForEach-Object{([string]$_.mac).ToUpper().Replace('-',':')})
  foreach($seg in $segments){
    $macs=@([regex]::Matches($seg,'([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}') | ForEach-Object { $_.Value.ToUpper().Replace('-',':') } | Select-Object -Unique)
    $ips=@([regex]::Matches($seg,'\b(?:\d{1,3}\.){3}\d{1,3}\b') | ForEach-Object { $_.Value } | Where-Object { $_ -notlike '*.0' -and $_ -notlike '*.255' -and $_ -ne '0.0.0.0' } | Select-Object -Unique)
    if($macs.Count -eq 0 -or $ips.Count -eq 0){continue}
    $ssid='';foreach($n in @($ssidNames)){if($n -and $seg.Contains($n)){$ssid=$n;break}}
    $apMac='';$apName='';$ap=''
    foreach($e in @($extenders)){
      $em=([string]$e.mac).ToUpper().Replace('-',':')
      if($em -and $macs -contains $em){$apMac=$em;$apName=$e.name;$ap='extender';break}
    }
    $pf=Get-PanelRecordFields $seg
    $uf=Get-UserDeviceFields $seg
    if($uf.ssidIndex){$pf.ssidIndex=$uf.ssidIndex}
    if($uf.online){$pf.online=$uf.online}
    if($uf.duration -and -not $pf.duration){$pf.duration=$uf.duration}
    $devName=''
    foreach($qm in [regex]::Matches($seg,'"([^"]{2,40})"')){
      $v=$qm.Groups[1].Value.Trim()
      if($v -match '^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$' -or $v -match '^\d+\.\d+\.\d+\.\d+$'){continue}
      if($v -match '(?i)internetgatewaydevice|domain|ssid|wlan|ethernet|online|offline|active|inactive|connected|disconnected|blacklist'){continue}
      if($ssidNames -contains $v){continue}
      if($v -match '[<>{}\\]'){continue}
      $devName=$v;break
    }
    foreach($mac in $macs){
      if($mac -eq 'FF:FF:FF:FF:FF:FF' -or $mac.StartsWith('01:00:5E') -or $mac.StartsWith('33:33')){continue}
      if($apMac -and $mac -eq $apMac){continue}
      if($extMacs -contains $mac){continue}
      $ip=$ips[0]
      if($seen.ContainsKey($mac)){
        $prev=$out[$seen[$mac]]
        if(-not $prev.ssid -and $ssid){$prev.ssid=$ssid}
        if(-not $prev.accessPoint -and $ap){$prev.accessPoint=$ap;$prev.accessPointMac=$apMac;$prev.accessPointName=$apName}
        if(-not $prev.name -and $devName){$prev.name=$devName}
        if(-not $prev.ssidIndex -and $pf.ssidIndex){$prev.ssidIndex=$pf.ssidIndex}
        if($pf.online){$prev.panelOnline=$pf.online}
        if(-not $prev.panelDuration -and $pf.duration){$prev.panelDuration=$pf.duration}
        if($pf.blacklist){$prev.panelBlacklist=$pf.blacklist}
        continue
      }
      $seen[$mac]=$out.Count
      $out+=@([PSCustomObject]@{mac=$mac;ip=$ip;name=$devName;ssid=$ssid;accessPoint=$ap;accessPointMac=$apMac;accessPointName=$apName;source='modem-panel';ssidIndex=$pf.ssidIndex;panelOnline=$pf.online;panelDuration=$pf.duration;panelBlacklist=$pf.blacklist})
    }
  }
  return $out
}
function Get-OptiXstarPanelNetworks($gateway,$cred,$deep){
  # Authenticated read of the modem's own WLAN/user-device pages using
  # ONLY the already-saved local credentials. Never asks for a new
  # password. home-agent-13: the DEVICE list is read fresh on every
  # scan (the old hour-long cache hid a phone that joined the second
  # SSID after the cached read). Only a REJECTED login backs off for an
  # hour, so wrong saved credentials are never hammered into a lockout;
  # page/network errors retry on the next 3-minute scan and are
  # reported explicitly in diag (path + HTTP status + device count),
  # never as an empty-but-successful list. No password is ever logged.
  if($script:CachedPanelNetworks -and $script:CachedPanelNetworks.gateway -eq $gateway -and $script:CachedPanelNetworks.failed -and ((Get-Date)-$script:CachedPanelNetworks.at).TotalMinutes -lt 60){
    return $script:CachedPanelNetworks.data
  }
  # Backoff on repeated zero/failure (live log: panel read every ~28s).
  # Panel reads ride the 3-minute scan only; consecutive failures wait
  # 3 -> 6 -> 12 -> 24 minutes (cap 30). A user-pressed refresh ($deep)
  # bypasses backoff once, except a rejected login (lockout risk).
  if(-not $deep -and $script:PanelBackoffUntil -and (Get-Date) -lt $script:PanelBackoffUntil -and $script:CachedPanelNetworks){
    $cached=$script:CachedPanelNetworks.data
    if($cached.diag){$cached.diag.error='panel-backoff';$cached.diag.nextStep='قراءة قائمة أجهزة المودم أرجعت صفراً/فشلت مراراً، فأوقفناها مؤقتاً حتى لا نزعج المودم، ومسح الشبكة المحلية مستمر كل 3 دقائق. اضغط «تحديث الأجهزة الآن» لمحاولة فورية واحدة.'}
    Log ('panel devices backoff until '+$script:PanelBackoffUntil.ToString('s')+' failures='+$script:PanelFailStreak)
    return $cached
  }
  $diag=[PSCustomObject]@{attempted=$true;ok=$false;deviceCount=0;pages=@();error='';nextStep='';backoffMinutes=0}
  $empty=[PSCustomObject]@{networks=@();extenders=@();deviceMap=@{};devices=@();clients=@();clientsReadable=$false;ssidIndexMap=@{};macFilterScope='';macFilter=[PSCustomObject]@{readable=$false;enabled=$false;mode='';scope='';entries=@();checkedAt='';error='panel-unread'};diag=$diag}
  $fp=Get-OptiXstarFingerprint $gateway
  if(-not $fp.isOptix){
    $diag.error='fingerprint-not-optixstar'
    $diag.nextStep='تعذر إثبات أن بوابة الشبكة الحالية هي مودم OptiXstar، فلم تُقرأ قائمة أجهزته. تأكد أن كمبيوتر البيت على شبكة البيت نفسها ثم اضغط «تحديث الأجهزة الآن».'
    return $empty
  }
  $conn=Connect-OptiXstar $gateway $cred $fp.session
  if(-not $conn.ok){
    Close-RawHttpSession $conn.session
    $diag.error='login-'+$conn.kind
    if($conn.kind -eq 'rejected'){
      $diag.nextStep='بيانات دخول المودم المحفوظة لم تعد مقبولة، فلم تُقرأ قائمة أجهزة المودم ولن نكرر المحاولة كل مسح حتى لا تُقفل اللوحة. شغّل ملف مساعد المنزل بنقرتين وأدخل كلمة المرور الصحيحة؛ تُفحص قبل الحفظ.'
      $script:CachedPanelNetworks=@{gateway=$gateway;at=(Get-Date);failed=$true;data=$empty}
    }else{
      $diag.nextStep='تعذر إثبات الدخول إلى لوحة المودم في هذا المسح، فلم تُقرأ قائمة أجهزته. تأكد أن كمبيوتر البيت على شبكة البيت نفسها ثم اضغط «تحديث الأجهزة الآن»؛ سنعيد المحاولة في المسح التالي تلقائياً.'
    }
    Log ('panel devices login not proven: '+$conn.kind)
    return $empty
  }
  $sess=$conn.session
  try{
    $ssidNames=@();$bodies=@();$pageRows=@();$ssidIndexMap=@{};$clientsReadableFlag=$false
    # Authenticated / and /index.asp first: on this firmware / is the
    # 80KB app shell and /index.asp 403s unauthenticated, so the data
    # pages may need the authenticated frame established, and the shell
    # itself may carry SSID/device data after login. Referer is / (the
    # old /index.asp referer pointed at a 403 page). Every path logs
    # status + body length + extracted counts + zero reason; no raw
    # page content and no password ever reach the log.
    # home-agent-14 / LG8245X6-10 V500R022C10SPC200 (Zain): the client
    # table behind index.asp (SSID1/SSID5, Online/Offline, duration,
    # Add to Blacklist) is fed by POST-only user-device endpoints; a
    # plain GET of userdevinfo answers 403 even authenticated, which
    # is why the list stayed unread. WLAN basic pages (2.4/5GHz)
    # carry the SSID index->name pairing. Same authenticated session,
    # saved local credentials only; every page diagnosed, no content
    # or password logged.
    $panelPages=@(
      [PSCustomObject]@{path='/';method='GET';referer=('/')}
      [PSCustomObject]@{path='/index.asp';method='GET';referer=('/')}
      [PSCustomObject]@{path='/html/bbsp/common/GetLanUserDevInfo.asp';method='POST';referer=('/CustomApp/mainpage.asp')}
      [PSCustomObject]@{path='/html/bbsp/userdevinfo/getuserdevinfo.asp';method='POST';referer=('/html/bbsp/userdevinfo/userdevinfo1.asp')}
      [PSCustomObject]@{path='/html/bbsp/userdevinfo/userdevinfo.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/bbsp/userdevinfo/userdevinfo1.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/userdevinfo/userdevinfo.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/wlanbasic/WlanBasic.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/wlanbasic/WlanBasic5G.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/wlanbasic/wlanbasic.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/wlaninfo/WlanInfo.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/bbsp/wlanbasic/wlanbasic.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/wlan/wlan.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/bbsp/wlan/wlan.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/amp/wlanadv/wlanadv.asp';method='GET';referer=('/index.asp')}
      [PSCustomObject]@{path='/html/bbsp/wlan/wlanbasic.asp';method='GET';referer=('/index.asp')})
    foreach($pg in $panelPages){
      $path=$pg.path
      $row=[PSCustomObject]@{path=$path;status=0;length=0;devices=0;ssids=0;error='';reason=''}
      try{
        $r=Invoke-RawHttp $sess $pg.method $path $(if($pg.method -eq 'POST'){''}else{$null}) $sess.cookie ('http://'+$gateway+$pg.referer) $(if($pg.method -eq 'POST'){@{'X-Requested-With'='XMLHttpRequest'}}else{$null})
        $row.status=[int]$r.status; $row.length=[int]$r.bodyLength
        if($r.status -eq 200 -and [string]$r.body -notmatch 'txt_Username|txt_Password'){
          if($pg.method -eq 'POST' -and [string]$r.body -match 'USERDevice'){$clientsReadableFlag=$true}
          $bodies+=@([PSCustomObject]@{path=$path;body=[string]$r.body})
          $foundSsids=@(Get-SsidNamesFromModemPage $r.body)
          $row.ssids=$foundSsids.Count
          foreach($n in $foundSsids){if($ssidNames -notcontains $n){$ssidNames+=$n}}
          $idxMap=Get-SsidIndexMapFromModemPage $r.body
          foreach($k in $idxMap.Keys){
            if(-not $ssidIndexMap.ContainsKey($k)){$ssidIndexMap[$k]=$idxMap[$k]}
            if($ssidNames -notcontains $idxMap[$k]){$ssidNames+=$idxMap[$k]}
          }
          if($foundSsids.Count -eq 0){$row.reason='no-ssid-pattern-match'}
        }elseif($r.status -eq 200){$row.error='login-page-returned';$row.reason='session-not-authenticated-on-this-path'}
        else{$row.reason='http-'+$r.status}
      }catch{ $row.error=$_.Exception.Message; $row.reason='request-error'; Log ('panel page '+$path+' failed: '+$_.Exception.Message) }
      $pageRows+=$row
    }
    $networks=@($ssidNames | ForEach-Object { [PSCustomObject]@{name=$_;band='';status='configured';source='modem-panel'} })
    $extenders=@();$deviceMap=@{};$panelDevices=@();$devSeen=@{}
    foreach($b in $bodies){
      foreach($e in @(Get-ExtendersFromModemPage $b.body $ssidNames)){
        if(-not ($extenders | Where-Object { $_.mac -eq $e.mac })){$extenders+=$e}
      }
    }
    foreach($b in $bodies){
      $m=Get-DeviceAccessFromModemPage $b.body $ssidNames $extenders
      foreach($k in $m.Keys){if(-not $deviceMap.ContainsKey($k)){$deviceMap[$k]=$m[$k]}}
      $found=@(Get-DevicesFromModemPage $b.body $ssidNames $extenders $gateway)
      $row=$pageRows|Where-Object{$_.path -eq $b.path}|Select-Object -First 1
      if($row){$row.devices=$found.Count}
      foreach($d in $found){
        if($devSeen.ContainsKey($d.mac)){
          $prev=$panelDevices[$devSeen[$d.mac]]
          if(-not $prev.ssid -and $d.ssid){$prev.ssid=$d.ssid}
          if(-not $prev.accessPoint -and $d.accessPoint){$prev.accessPoint=$d.accessPoint;$prev.accessPointMac=$d.accessPointMac;$prev.accessPointName=$d.accessPointName}
          if(-not $prev.name -and $d.name){$prev.name=$d.name}
          if(-not $prev.ssidIndex -and $d.ssidIndex){$prev.ssidIndex=$d.ssidIndex}
          if($d.panelOnline){$prev.panelOnline=$d.panelOnline}
          if(-not $prev.panelDuration -and $d.panelDuration){$prev.panelDuration=$d.panelDuration}
          if($d.panelBlacklist){$prev.panelBlacklist=$d.panelBlacklist}
          continue
        }
        $devSeen[$d.mac]=$panelDevices.Count;$panelDevices+=$d
      }
    }
    foreach($d in $panelDevices){
      if(-not $d.ssid -and $d.ssidIndex -and $ssidIndexMap.ContainsKey($d.ssidIndex)){$d.ssid=$ssidIndexMap[$d.ssidIndex]}
    }
    $networks=@($ssidNames | ForEach-Object { [PSCustomObject]@{name=$_;band='';status='configured';source='modem-panel'} })
    $userDevOk=@($pageRows|Where-Object{$_.path -match 'userdevinfo|GetLanUserDevInfo' -and $_.status -eq 200 -and -not $_.error}).Count -gt 0
    $diag.pages=@($pageRows);$diag.deviceCount=$panelDevices.Count
    $diag.ok=[bool]($userDevOk -or $panelDevices.Count -gt 0)
    if(-not $diag.ok){
      $diag.error='userdevinfo-unread'
      $diag.nextStep='دخلنا لوحة المودم لكن صفحة أجهزة المستخدم لم تُقرأ بحسابك الحالي، فاعتمدنا مسح الشبكة المحلية فقط وقد يغيب جهاز نائم أو خلف موسع. إن استمر ذلك أرسل لقطة صفحة أجهزة المتصلين في لوحة المودم فقط دون أي كلمة مرور.'
    }
    foreach($row in $pageRows){
      if($row.status -eq 200 -and -not $row.error -and $row.devices -eq 0 -and $row.ssids -eq 0 -and -not $row.reason){$row.reason='no-device-or-ssid-pattern-match'}
      elseif($row.status -eq 200 -and -not $row.error -and $row.devices -eq 0 -and $row.path -match 'userdevinfo'){$row.reason='userdevinfo-no-mac-ip-records'}
    }
    # home-agent-16: read per-SSID Wi-Fi Filtering in this same
    # authenticated session, discovered from session links (cached
    # discovered path reused). The global filter list is never read as
    # proof: it listed a device that stayed Online on SSID5.
    $macFilter=[PSCustomObject]@{readable=$false;enabled=$false;mode='';scope='per-ssid-unproven';entries=@();perSsid=$null;checkedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ');error=''}
    try{
      $wfPage=Discover-WifiFilteringPage $sess $gateway $conn.indexBody
      if(-not $wfPage.found){ throw 'wifi-filtering-page-not-proven-from-session-links' }
      $mf=Read-WifiFilteringState $sess $gateway $wfPage
      $macFilter=[PSCustomObject]@{readable=$true;enabled=[bool]$mf.enabled;mode=[string]$mf.mode;scope='per-ssid';entries=@($mf.entries);perSsid=$mf.perSsid;checkedAt=$mf.checkedAt;error=''}
      Log ('wifi filtering list read enabled='+$mf.enabled+' scope=per-ssid entries='+@($mf.entries).Count)
    }catch{ $macFilter.error=$_.Exception.Message; Log ('wifi filtering list unread: '+$_.Exception.Message) }
    $panelClients=@($panelDevices | ForEach-Object { [PSCustomObject]@{mac=$_.mac;ip=$_.ip;ssid=$_.ssid;ssidIndex=$_.ssidIndex;online=$(if($_.panelOnline -eq 'online'){$true}elseif($_.panelOnline -eq 'offline'){$false}else{$null});duration=$_.panelDuration;blacklist=$_.panelBlacklist} })
    $data=[PSCustomObject]@{firmware=(Get-FirmwareFromBody $conn.indexBody);provider=(Get-ProviderFromBody $conn.indexBody);accountRole=[string]$cred.user;networks=@($networks);extenders=@($extenders);deviceMap=$deviceMap;devices=@($panelDevices);clients=@($panelClients);clientsReadable=[bool]($clientsReadableFlag -or $panelDevices.Count -gt 0);ssidIndexMap=$ssidIndexMap;macFilterScope=[string]$macFilter.scope;macFilter=$macFilter;diag=$diag}
    $script:CachedPanelNetworks=@{gateway=$gateway;at=(Get-Date);failed=$false;data=$data}
    if($diag.ok -and ($panelDevices.Count -gt 0 -or $networks.Count -gt 0)){
      $script:PanelFailStreak=0; $script:PanelBackoffUntil=$null
    }else{
      $script:PanelFailStreak=[int]$script:PanelFailStreak+1
      $waitMin=[Math]::Min(30,3*[Math]::Pow(2,[Math]::Min(3,$script:PanelFailStreak-1)))
      $script:PanelBackoffUntil=(Get-Date).AddMinutes($waitMin)
      $diag.backoffMinutes=$waitMin
    }
    $pageLog=@($pageRows|ForEach-Object{$_.path+' status='+$_.status+' len='+$_.length+' ssids='+$_.ssids+' devices='+$_.devices+$(if($_.reason){' reason='+$_.reason}else{''})+$(if($_.error){' error='+$_.error}else{''})}) -join ' | '
    Log ('panel devices read ssids='+$networks.Count+' extenders='+$extenders.Count+' deviceAccess='+$deviceMap.Count+' devices='+$panelDevices.Count+' ok='+$diag.ok+' failStreak='+$script:PanelFailStreak+' pages: '+$pageLog)
    return $data
  }finally{
    Disconnect-OptiXstar $sess $conn.indexBody
  }
}
function Get-OptiXstarPanelClients($sess,$gateway){
  # Fresh modem client list in an authenticated session: the POST
  # user-device endpoints behind index.asp plus the info pages.
  # home-agent-15: readable ONLY when a POST endpoint answered 200
  # with actual USERDevice records (or devices were parsed) — a bare
  # 200 shell/redirect used to count as "readable", and every failure
  # collapsed to clientAbsent=unknown with no page diagnosis. Each
  # page now logs status/length/clients/reason; no content/password.
  $clients=@();$seen=@{};$readable=$false;$diag=@();$lastReason='clients-endpoint-unread'
  $pages=@(
    [PSCustomObject]@{path='/html/bbsp/common/GetLanUserDevInfo.asp';method='POST';referer=('/CustomApp/mainpage.asp')}
    [PSCustomObject]@{path='/html/bbsp/userdevinfo/getuserdevinfo.asp';method='POST';referer=('/html/bbsp/userdevinfo/userdevinfo1.asp')}
    [PSCustomObject]@{path='/index.asp';method='GET';referer=('/')}
    [PSCustomObject]@{path='/html/bbsp/userdevinfo/userdevinfo.asp';method='GET';referer=('/index.asp')}
    [PSCustomObject]@{path='/html/bbsp/userdevinfo/userdevinfo1.asp';method='GET';referer=('/index.asp')})
  foreach($pg in $pages){
    $status=0;$len=0;$foundHere=0;$pageReason=''
    try{
      $r=Invoke-RawHttp $sess $pg.method $pg.path $(if($pg.method -eq 'POST'){''}else{$null}) $sess.cookie ('http://'+$gateway+$pg.referer) $(if($pg.method -eq 'POST'){@{'X-Requested-With'='XMLHttpRequest'}}else{$null})
      $status=[int]$r.status; $len=[int]$r.bodyLength
      if($r.status -ne 200){ $pageReason='http-'+$r.status }
      elseif([string]$r.body -match 'txt_Username|txt_Password'){ $pageReason='login-page-returned' }
      else{
        if($pg.method -eq 'POST' -and [string]$r.body -match 'USERDevice'){ $readable=$true }
        elseif($pg.method -eq 'POST'){ $pageReason='no-userdevice-records' }
        foreach($d in @(Get-DevicesFromModemPage $r.body @() @() $gateway)){
          $foundHere++
          if($seen.ContainsKey($d.mac)){
            $prev=$clients[$seen[$d.mac]]
            if($d.panelOnline){$prev.panelOnline=$d.panelOnline}
            if($d.ssidIndex -and -not $prev.ssidIndex){$prev.ssidIndex=$d.ssidIndex}
            if($d.panelBlacklist){$prev.panelBlacklist=$d.panelBlacklist}
            if($d.ip -and -not $prev.ip){$prev.ip=$d.ip}
            continue
          }
          $seen[$d.mac]=$clients.Count;$clients+=$d
          $readable=$true
        }
      }
    }catch{ $pageReason='request-error'; Log ('panel clients page '+$pg.path+' failed: '+$_.Exception.Message) }
    if($pageReason){ $lastReason=$pageReason }
    $diag+=($pg.path+' status='+$status+' len='+$len+' clients='+$foundHere+$(if($pageReason){' reason='+$pageReason}else{''}))
    if($readable -and $clients.Count -gt 0 -and $pg.method -eq 'POST'){ break }
  }
  Log ('panel clients read readable='+$readable+' clients='+$clients.Count+' pages: '+($diag -join ' | '))
  return [PSCustomObject]@{readable=[bool]$readable;clients=@($clients);diag=@($diag);reason=$(if($readable){''}else{$lastReason})}
}
function Get-NeighborMacForIp($ip){
  try{
    $n=Get-NetNeighbor -IPAddress $ip -ErrorAction Stop | Select-Object -First 1
    if($n -and $n.LinkLayerAddress){ return ([string]$n.LinkLayerAddress).ToUpper().Replace('-',':') }
  }catch{}
  try{
    $a=(arp -a $ip 2>$null | Out-String)
    if($a -match '([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}'){ return $Matches[0].ToUpper().Replace('-',':') }
  }catch{}
  return ''
}
function Get-NeighborIpForMac($mac){
  try{
    $n=Get-NetNeighbor -ErrorAction Stop | Where-Object { ([string]$_.LinkLayerAddress).ToUpper().Replace('-',':') -eq $mac -and [string]$_.IPAddress -match '^\d+\.\d+\.\d+\.\d+$' } | Select-Object -First 1
    if($n){ return [string]$n.IPAddress }
  }catch{}
  return ''
}
function Test-DeviceReplyMac($ip,$mac){
  # Reply test bound to the target MAC, never IP alone (home-agent-15):
  # ping answers count only when the neighbor table maps that IP to
  # this MAC; an IP now held by another MAC, or a reply that cannot
  # be bound to the MAC (proxy/isolation), is 'unknown', not proof
  # either way. No ping + no reachable neighbor entry = 'no-reply'.
  if(-not $ip){ $ip=Get-NeighborIpForMac $mac }
  if(-not $ip -or $ip -notmatch '^\d+\.\d+\.\d+\.\d+$'){
    return [PSCustomObject]@{verdict='unknown';ip='';reason='no-ip-for-mac'}
  }
  $pingOk=$false
  for($i=0;$i -lt 2;$i++){
    try{
      $ping=New-Object Net.NetworkInformation.Ping
      $r=$ping.Send($ip,900)
      if($r -and $r.Status -eq 'Success'){ $pingOk=$true; break }
    }catch{}
    if($i -eq 0){ Start-Sleep -Milliseconds 400 }
  }
  $nMac=Get-NeighborMacForIp $ip
  if($pingOk -and $nMac -eq $mac){
    return [PSCustomObject]@{verdict='replies';ip=$ip;reason='ping+neighbor-mac'}
  }
  if($pingOk -and $nMac -and $nMac -ne $mac){
    return [PSCustomObject]@{verdict='unknown';ip=$ip;reason='ip-now-other-mac'}
  }
  if($pingOk){
    return [PSCustomObject]@{verdict='unknown';ip=$ip;reason='reply-unbound-to-mac'}
  }
  try{
    $n=Get-NetNeighbor -IPAddress $ip -ErrorAction Stop | Select-Object -First 1
    if($n -and ([string]$n.LinkLayerAddress).ToUpper().Replace('-',':') -eq $mac -and [string]$n.State -eq 'Reachable'){
      return [PSCustomObject]@{verdict='replies';ip=$ip;reason='neighbor-reachable-mac'}
    }
  }catch{}
  return [PSCustomObject]@{verdict='no-reply';ip=$ip;reason='ping-no-answer'}
}
function Test-DeviceReply($ip){
  if(-not $ip -or $ip -notmatch '^\d+\.\d+\.\d+\.\d+$'){ return $null }
  try{
    $ping=New-Object Net.NetworkInformation.Ping
    $r=$ping.Send($ip,1200)
    return [bool]($r -and $r.Status -eq 'Success')
  }catch{ return $null }
}
function Get-ModemMenuLinks($body,$current,$gateway){
  # Links + labels from the AUTHENTICATED session page itself (anchors,
  # frames, meta/JS redirects, menu script paths, option values).
  # Discovery never blind-guesses a Wi-Fi Filtering path.
  $out=@(); $seen=@{}
  $addLink={
    param($href,$label)
    $p=Resolve-ModemPath $current ([string]$href) $gateway
    if(-not $p){ return }
    $lab=([string]$label -replace '<[^>]+>',' ' -replace '\s+',' ').Trim()
    if($seen.ContainsKey($p)){
      $prev=$script:__menuLinks[$seen[$p]]
      if($lab -and $prev.label -notlike ('*'+$lab+'*')){ $prev.label=($prev.label+' '+$lab).Trim() }
      return
    }
    $seen[$p]=$script:__menuLinks.Count
    $script:__menuLinks+=@([PSCustomObject]@{path=$p;label=$lab})
  }
  $script:__menuLinks=@()
  $text=[string]$body
  foreach($m in [regex]::Matches($text,'(?is)<a[^>]+href\s*=\s*["'']([^"'']+)["''][^>]*>(.*?)</a>')){
    & $addLink $m.Groups[1].Value $m.Groups[2].Value
  }
  foreach($m in [regex]::Matches($text,'(?is)<(?:frame|iframe|script)[^>]+src\s*=\s*["'']([^"'']+)["'']')){
    & $addLink $m.Groups[1].Value ''
  }
  foreach($m in [regex]::Matches($text,'(?is)<meta[^>]+http-equiv\s*=\s*["'']?refresh["'']?[^>]+content\s*=\s*["''][^"'']*?url\s*=\s*([^"''\s>]+)')){
    & $addLink $m.Groups[1].Value ''
  }
  foreach($m in [regex]::Matches($text,'(?is)(?:window\.location(?:\.href)?|location\.href|location\.replace|document\.location)\s*(?:=|\()\s*["'']([^"'']+)["'']')){
    & $addLink $m.Groups[1].Value ''
  }
  foreach($m in [regex]::Matches($text,'(?is)<option[^>]+value\s*=\s*["'']([^"'']+\.(?:asp|html?)(?:\?[^"'']*)?)["''][^>]*>(.*?)</option>')){
    & $addLink $m.Groups[1].Value $m.Groups[2].Value
  }
  # Quoted .asp/.html paths in menu scripts, with a label window around
  # each occurrence so scoring uses the menu's own words.
  foreach($m in [regex]::Matches($text,'(?is)["'']([^"'']+\.(?:asp|html?)(?:\?[^"'']*)?)["'']')){
    $start=[Math]::Max(0,$m.Index-160)
    $len=[Math]::Min(320,$text.Length-$start)
    $window=$text.Substring($start,$len)
    & $addLink $m.Groups[1].Value $window
  }
  $links=@($script:__menuLinks); $script:__menuLinks=$null
  return $links
}
function Get-WifiFilterLinkScore($link){
  $hay=([string]$link.path+' '+[string]$link.label).ToLower()
  if($hay -match 'logout|delete|reboot|restart|factory|reset|upgrade|backup|restore'){ return -1 }
  $score=0
  if($hay -match 'wi-?fi|wlan'){ $score+=4 }
  if($hay -match 'filter'){ $score+=5 }
  if($hay -match 'mac'){ $score+=4 }
  if($hay -match 'security|parental|access control'){ $score+=3 }
  if($hay -match 'advanced|network|lan'){ $score+=1 }
  if($hay -match 'menu|main|index|status|device info|version'){ $score+=1 }
  if($link.path -match '\.js(\?|$)'){ $score+=1 }
  return $score
}
function Get-WifiFilterFormModel($body,$path){
  # Prove the per-SSID form from the page itself. Anything missing =
  # unproven and the caller must not write. The global MacFilter page
  # (no SSID selector / no WLANConfiguration entries) is rejected here.
  $text=[string]$body
  $token=''
  if($text -match 'id="hwonttoken"\s+value="([0-9a-fA-F]+)"'){ $token=$Matches[1] }
  elseif($text -match 'name="x\.X_HW_Token"\s+value="([0-9a-fA-F]+)"'){ $token=$Matches[1] }
  elseif($text -match 'X_HW_Token[^0-9a-fA-F]{0,40}([0-9a-fA-F]{16,})'){ $token=$Matches[1] }
  $inputs=@()
  foreach($m in [regex]::Matches($text,'(?is)<input[^>]*>')){
    $tag=$m.Value; $name=''; $value=''; $type=''
    if($tag -match '(?is)name\s*=\s*["'']([^"'']+)["'']'){ $name=$Matches[1] }
    if($tag -match '(?is)value\s*=\s*["'']([^"'']*)["'']'){ $value=$Matches[1] }
    if($tag -match '(?is)type\s*=\s*["'']([^"'']+)["'']'){ $type=$Matches[1] }
    if($name){ $inputs+=@([PSCustomObject]@{name=$name;value=$value;type=$type}) }
  }
  $selects=@()
  foreach($m in [regex]::Matches($text,'(?is)<select[^>]*name\s*=\s*["'']([^"'']+)["''][^>]*>(.*?)</select>')){
    $opts=@()
    foreach($o in [regex]::Matches($m.Groups[2].Value,'(?is)<option[^>]+value\s*=\s*["'']([^"'']*)["''][^>]*>(.*?)</option>')){
      $opts+=@([PSCustomObject]@{value=$o.Groups[1].Value;label=(($o.Groups[2].Value -replace '<[^>]+>',' ').Trim())})
    }
    $selects+=@([PSCustomObject]@{name=$m.Groups[1].Value;options=@($opts)})
  }
  $actions=@()
  foreach($m in [regex]::Matches($text,'(?is)<form[^>]+action\s*=\s*["'']([^"'']+)["'']')){
    if($actions -notcontains $m.Groups[1].Value){ $actions+=$m.Groups[1].Value }
  }
  foreach($m in [regex]::Matches($text,'(?is)["'']([^"'']+\.cgi(?:\?[^"'']*)?)["'']')){
    if($actions -notcontains $m.Groups[1].Value){ $actions+=$m.Groups[1].Value }
  }
  $entries=@()
  foreach($m in [regex]::Matches($text,'(?is)st[A-Za-z0-9_]+\(([^)]*)\)')){
    $parts=@([regex]::Matches($m.Groups[1].Value,'"((?:[^"\\]|\\.)*)"') | ForEach-Object { $_.Groups[1].Value -replace '\\x2d','-' -replace '\\x3a',':' })
    if($parts.Count -lt 2){ continue }
    $domain=[string]$parts[0]
    $mac=''
    foreach($part in $parts){ if([string]$part -match '^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$'){ $mac=([string]$part).ToUpper().Replace('-',':') } }
    if(-not $mac){ continue }
    $ssidIndex=''
    if($domain -match 'WLANConfiguration\.(\d+)'){ $ssidIndex='SSID'+$Matches[1] }
    elseif($domain -match '(SSID\d+)'){ $ssidIndex=$Matches[1].ToUpper() }
    $entries+=@([PSCustomObject]@{domain=$domain;mac=$mac;ssidIndex=$ssidIndex})
  }
  $ssidIndexes=@()
  foreach($m in [regex]::Matches($text,'(?i)WLANConfiguration\.(\d+)')){
    $v='SSID'+$m.Groups[1].Value; if($ssidIndexes -notcontains $v){ $ssidIndexes+=$v }
  }
  foreach($m in [regex]::Matches($text,'(?i)\b(SSID[15])\b')){
    $v=$m.Groups[1].Value.ToUpper(); if($ssidIndexes -notcontains $v){ $ssidIndexes+=$v }
  }
  $macField=''
  foreach($inp in $inputs){
    if($inp.name -match '(?i)SourceMACAddress|MacAddress|MACAddress|FilterMac'){ $macField=$inp.name; break }
  }
  $selector=$null
  foreach($sel in $selects){
    $hay=($sel.name+' '+(($sel.options | ForEach-Object { $_.value+' '+$_.label }) -join ' '))
    if($hay -match '(?i)ssid|wlan'){ $selector=$sel; break }
  }
  $addAction=''; $setAction=''; $delAction=''
  foreach($a in $actions){
    if($a -match '(?i)add\.cgi' -and -not $addAction){ $addAction=$a }
    elseif($a -match '(?i)set\.cgi' -and -not $setAction){ $setAction=$a }
    elseif($a -match '(?i)del\.cgi' -and -not $delAction){ $delAction=$a }
  }
  if(-not $addAction -and $actions.Count -gt 0){ $addAction=$actions[0] }
  $enabled=$null; $mode=''
  if($text -match "var enableFilter\s*=\s*'(\d)'"){ $enabled=($Matches[1] -eq '1') }
  if($text -match "var Mode\s*=\s*'(\d)'"){ $mode=$Matches[1] }
  $perSsid=@{}
  foreach($idx in @('SSID1','SSID5')){
    $num=$idx.Substring(4)
    $en=$enabled; $md=$mode
    foreach($inp in $inputs){
      if($inp.name -match ('WLANConfiguration\.'+$num) -and $inp.name -match '(?i)MacFilterRight|FilterEnable|Enable'){
        $en=($inp.value -eq '1')
      }
      if($inp.name -match ('WLANConfiguration\.'+$num) -and $inp.name -match '(?i)MacFilterPolicy|FilterMode|Mode'){
        $md=[string]$inp.value
      }
    }
    $perSsid[$idx]=[PSCustomObject]@{enabled=$en;mode=$md}
  }
  $hasPerSsidEntries=@($entries | Where-Object { $_.ssidIndex }).Count -gt 0
  $actionPerSsid=[bool](($addAction+' '+$setAction+' '+$delAction) -match 'WLANConfiguration')
  $selectorBoth=$false
  if($selector){
    $vals=(($selector.options | ForEach-Object { $_.value+' '+$_.label }) -join ' ')
    $selectorBoth=[bool]($vals -match '(?i)SSID1|WLANConfiguration\.1' -and $vals -match '(?i)SSID5|WLANConfiguration\.5')
  }
  $bothIndexes=[bool](($ssidIndexes -contains 'SSID1') -and ($ssidIndexes -contains 'SSID5'))
  $proven=[bool]($token -and $macField -and $addAction -and $bothIndexes -and ($hasPerSsidEntries -or $actionPerSsid -or $selectorBoth))
  $reason=''
  if(-not $proven){
    $missing=@()
    if(-not $token){ $missing+='token' }
    if(-not $macField){ $missing+='mac-field' }
    if(-not $addAction){ $missing+='add-action' }
    if(-not $bothIndexes){ $missing+='ssid1-ssid5-indexes' }
    if(-not ($hasPerSsidEntries -or $actionPerSsid -or $selectorBoth)){ $missing+='per-ssid-evidence' }
    $reason='unproven-form:'+($missing -join ',')
  }
  return [PSCustomObject]@{
    path=[string]$path;proven=$proven;reason=$reason;token=$token
    inputs=@($inputs);selects=@($selects);selector=$selector
    actions=@($actions);addAction=$addAction;setAction=$setAction;delAction=$delAction
    entries=@($entries);ssidIndexes=@($ssidIndexes);macField=$macField
    enabled=$enabled;mode=$mode;perSsid=$perSsid
    listLimit=$null}
}
function Discover-WifiFilteringPage($sess,$gateway,$indexBody){
  # BFS over candidate links from the authenticated session only.
  # GET only, same gateway, max 40 pages, dangerous actions excluded.
  $visited=@{}; $queue=@(); $firmware=''; $provider=''
  $seedBody=[string]$indexBody
  $seedModel=Get-WifiFilterFormModel $seedBody '/index.asp'
  if($seedModel.proven){
    return [PSCustomObject]@{found=$true;path='/index.asp';body=$seedBody;model=$seedModel;visited=0;firmware=(Get-FirmwareFromBody $seedBody);provider=(Get-ProviderFromBody $seedBody);reason=''}
  }
  $seedLinks=@(Get-ModemMenuLinks $seedBody '/index.asp' $gateway |
    ForEach-Object { [PSCustomObject]@{path=$_.path;label=$_.label;score=(Get-WifiFilterLinkScore $_)} } |
    Where-Object { $_.score -gt 0 } | Sort-Object score -Descending)
  foreach($l in $seedLinks){ $queue+=@($l) }
  if($script:WifiFilterPath){
    $queue=@([PSCustomObject]@{path=$script:WifiFilterPath;label='cached-discovered';score=99})+@($queue)
  }
  $count=0
  while($queue.Count -gt 0 -and $count -lt 40){
    $link=$queue[0]
    if($queue.Count -gt 1){ $queue=@($queue[1..($queue.Count-1)]) }else{ $queue=@() }
    if($visited.ContainsKey($link.path)){ continue }
    $visited[$link.path]=$true; $count++
    try{
      $r=Invoke-RawHttp $sess 'GET' $link.path $null $sess.cookie ('http://'+$gateway+'/index.asp')
      $body=[string]$r.body
      if(-not $firmware){ $firmware=Get-FirmwareFromBody $body }
      if(-not $provider){ $provider=Get-ProviderFromBody $body }
      $isLogin=[bool]($body -match 'txt_Username|txt_Password')
      $model=Get-WifiFilterFormModel $body $link.path
      Log ('wifi-filter discovery path='+$link.path+' status='+$r.status+' len='+$r.bodyLength+' score='+$link.score+' proven='+$model.proven+' reason='+$model.reason)
      if($r.status -eq 200 -and -not $isLogin -and $model.proven){
        $script:WifiFilterPath=$link.path
        return [PSCustomObject]@{found=$true;path=$link.path;body=$body;model=$model;visited=$count;firmware=$firmware;provider=$provider;reason=''}
      }
      if($r.status -eq 200 -and -not $isLogin){
        $next=@(Get-ModemMenuLinks $body $link.path $gateway |
          ForEach-Object { [PSCustomObject]@{path=$_.path;label=$_.label;score=(Get-WifiFilterLinkScore $_)} } |
          Where-Object { $_.score -gt 0 -and -not $visited.ContainsKey($_.path) } |
          Sort-Object score -Descending)
        $queue=@($next)+@($queue)
      }
    }catch{
      Log ('wifi-filter discovery path='+$link.path+' error='+$_.Exception.Message)
    }
  }
  return [PSCustomObject]@{found=$false;path='';body='';model=$null;visited=$count;firmware=$firmware;provider=$provider;reason='wifi-filtering-page-not-proven-from-session-links'}
}
function Read-WifiFilteringState($sess,$gateway,$page){
  $r=Invoke-RawHttp $sess 'GET' $page.path $null $sess.cookie ('http://'+$gateway+'/index.asp')
  $body=[string]$r.body
  if($r.status -ne 200 -or $body -match 'txt_Username|txt_Password'){
    throw ('تعذرت إعادة قراءة صفحة Wi-Fi Filtering المكتشفة من جلسة المودم (HTTP '+$r.status+')، فلا إثبات ولا كتابة إضافية')
  }
  $model=Get-WifiFilterFormModel $body $page.path
  if(-not $model.proven){
    throw ('صفحة Wi-Fi Filtering المكتشفة لم تعد تثبت نموذجاً لكل SSID ('+$model.reason+')، فتوقفنا دون كتابة إضافية')
  }
  $anyEnabled=$false
  foreach($idx in @('SSID1','SSID5')){
    if($model.perSsid[$idx].enabled -eq $true){ $anyEnabled=$true }
  }
  return [PSCustomObject]@{
    readable=$true;enabled=$anyEnabled;mode=[string]$model.mode
    scope='per-ssid';entries=@($model.entries | ForEach-Object {
      [PSCustomObject]@{mac=$_.mac;domain=$_.domain;ssidIndex=$_.ssidIndex} })
    perSsid=$model.perSsid;checkedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    error='';model=$model;path=$page.path;body=$body}
}
function Resolve-WifiFilterAction($action,$ssidIndex,$gateway){
  $num=$ssidIndex.Substring(4)
  $a=[string]$action
  $a=$a -replace 'WLANConfiguration\.\d+',('WLANConfiguration.'+$num)
  $a=$a -replace 'SSID[15]',$ssidIndex
  if($a -match '^https?://'){ return $a }
  if(-not $a.StartsWith('/')){ $a='/'+$a }
  return $a
}
function Build-WifiFilterForm($model,$ssidIndex,$mac,$kind,$entryDomain){
  # Form fields come from the discovered page inputs only.
  $fields=[ordered]@{}
  foreach($inp in @($model.inputs)){
    if($inp.type -eq 'hidden' -and $inp.name -notmatch '(?i)token'){
      $fields[$inp.name]=[string]$inp.value
    }
  }
  $num=$ssidIndex.Substring(4)
  if($kind -eq 'add'){
    $fields[$model.macField]=[string]$mac
    foreach($inp in @($model.inputs)){
      if($inp.name -match '(?i)DeviceAlias|Alias|Remark'){ $fields[$inp.name]='' }
    }
  }
  if($kind -eq 'del' -and $entryDomain){
    $fields[[string]$entryDomain]=''
  }
  if($kind -eq 'enable' -or $kind -eq 'disable'){
    $rightName=''; $policyName=''
    foreach($inp in @($model.inputs)){
      if($inp.name -match '(?i)MacFilterRight'){ $rightName=$inp.name }
      if($inp.name -match '(?i)MacFilterPolicy'){ $policyName=$inp.name }
    }
    if(-not $rightName){ $rightName='x.MacFilterRight' }
    if(-not $policyName){ $policyName='x.MacFilterPolicy' }
    $rightName=$rightName -replace 'WLANConfiguration\.\d+',('WLANConfiguration.'+$num)
    $policyName=$policyName -replace 'WLANConfiguration\.\d+',('WLANConfiguration.'+$num)
    $fields[$rightName]=$(if($kind -eq 'enable'){'1'}else{'0'})
    $fields[$policyName]='0'
  }
  if($model.selector){
    $selValue=''
    foreach($opt in @($model.selector.options)){
      $hay=([string]$opt.value+' '+[string]$opt.label)
      if($hay -match ('(?i)'+$ssidIndex+'|WLANConfiguration\.'+$num+'\b')){
        $selValue=[string]$opt.value; break
      }
    }
    if($selValue){ $fields[$model.selector.name]=$selValue }
  }
  $tokenName='x.X_HW_Token'
  foreach($inp in @($model.inputs)){
    if($inp.name -match '(?i)X_HW_Token|hwonttoken'){ $tokenName=$inp.name; break }
  }
  $fields[$tokenName]=[string]$model.token
  $pairs=@()
  foreach($k in $fields.Keys){
    $pairs+=([Uri]::EscapeDataString([string]$k)+'='+[Uri]::EscapeDataString([string]$fields[$k]))
  }
  return ($pairs -join '&')
}
function Invoke-OptiXstarWifiFiltering($net,$cred,$mac,$unblock,$payload){
  # home-agent-16 / v2.1.48: ONLY LG8245X6-10 + V500R022C10SPC200 +
  # user account, ONLY per-SSID Wi-Fi Filtering discovered from the
  # authenticated session links. The global MacFilter path listed the
  # device but did not disconnect SSID5, so it is never used here.
  # SSID5 association is proven partially; comprehensive SSID1+SSID5+
  # extender stays unproven until the live test on both SSIDs/extender.
  $fp=Get-OptiXstarFingerprint $net.gateway
  if(-not $fp.isOptix -or $fp.model -ne 'LG8245X6-10'){
    $m=$(if($fp.model){$fp.model}else{'غير معروف'})
    throw ('لا محول تحكم مثبتاً لهذا المودم ('+$m+') اليوم: الحالة known-unsupported أو unknown، والخدمات المشتركة تعمل. لم نكتب شيئاً في المودم. blockProof=v1;adapterScope=per-ssid;supportState=unknown;comprehensive=0;rollback=not-needed;reason=no-proven-adapter')
  }
  if([string]$cred.user -ne 'user'){
    throw ('محول LG8245X6-10 مثبت جزئياً بحساب user فقط، والحساب المحفوظ مختلف، فالحالة unknown ولا نعمم ولا نكتب. احفظ بيانات حساب user محلياً ثم أعد المحاولة. blockProof=v1;adapterScope=per-ssid;supportState=unknown;comprehensive=0;rollback=not-needed;reason=account-role-unproven')
  }
  $conn=Connect-OptiXstar $net.gateway $cred $fp.session
  if(-not $conn.ok){
    Close-RawHttpSession $conn.session
    if($conn.kind -eq 'rejected'){ throw 'كلمة مرور المودم المحفوظة لم تعد صحيحة لمودم LG8245X6-10، فلم يُنفذ الحظر ولم نكتب شيئاً. الخطوة التالية: شغّل ملف مساعد المنزل بنقرتين وأدخل اسم المستخدم user وكلمة المرور الصحيحة؛ ستُفحص قبل الحفظ' }
    throw 'تعذر إثبات الدخول إلى مودم LG8245X6-10، فلم يُنفذ الحظر ولم يتغير أي إعداد'
  }
  $sess=$conn.session
  try{
    $page=Discover-WifiFilteringPage $sess $net.gateway $conn.indexBody
    $firmware=Get-FirmwareFromBody $conn.indexBody
    if(-not $firmware){ $firmware=[string]$page.firmware }
    if($firmware -ne 'V500R022C10SPC200'){
      $shown=$(if($firmware){$firmware}else{'--'})
      throw ('برنامج المودم المقروء '+$shown+' لا يطابق V500R022C10SPC200 المثبت جزئياً على SSID5، فالحالة unknown ولا ننسب الإثبات لهذا الجهاز ولا نكتب. blockProof=v1;adapterScope=per-ssid;supportState=unknown;comprehensive=0;rollback=not-needed;reason=firmware-unproven')
    }
    if(-not $page.found){
      throw ('تعذر إثبات صفحة Wi-Fi Filtering لكل SSID من روابط وقوائم جلسة المودم المصادقة، فتوقفنا دون أي كتابة ودون تخمين مسار. الخطوة التالية: افتح لوحة المودم بنفسك وتأكد أن قائمة Wi-Fi Filtering ظاهرة لحساب user، ثم حدّث المساعد وأعد المحاولة. blockProof=v1;adapterScope=per-ssid;supportState=unknown;comprehensive=0;rollback=not-needed;reason=wifi-filtering-page-unproven')
    }
    $macsBySsid=@{}
    if($payload -and $payload.macsBySsid){
      foreach($idx in @('SSID1','SSID5')){
        $v=[string]$payload.macsBySsid.$idx
        if($v -match '^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$'){
          $macsBySsid[$idx]=$v.ToUpper().Replace('-',':')
        }
      }
    }
    $preClients=Get-OptiXstarPanelClients $sess $net.gateway
    if($preClients.readable){
      foreach($c in @($preClients.clients)){
        if($c.ssidIndex -in @('SSID1','SSID5') -and [string]$c.mac -eq [string]$mac){
          $macsBySsid[[string]$c.ssidIndex]=[string]$mac
        }
      }
    }
    $knownMacs=@()
    foreach($idx in @('SSID1','SSID5')){
      if($macsBySsid.ContainsKey($idx) -and $knownMacs -notcontains $macsBySsid[$idx]){
        $knownMacs+=$macsBySsid[$idx]
      }
    }
    if($knownMacs -notcontains [string]$mac){ $knownMacs+=@([string]$mac) }
    $state=Read-WifiFilteringState $sess $net.gateway $page
    if($unblock){
      $targets=@($state.entries | Where-Object { $knownMacs -contains $_.mac })
      if($targets.Count -eq 0){
        return ('الجهاز غير مدرج في Wi-Fi Filtering لكل SSID أصلاً، فلا حظر قائماً بهذا المسار. أي إدراج عام قديم إن وجد لا يفصل الجهاز ولا يزيله هذا المحول. unblockProof=v1;adapterScope=per-ssid;supportState=supported-proven;inList=0;reason=not-listed-per-ssid')
      }
      if(-not $state.model.delAction){
        throw ('الجهاز مدرج لكل SSID لكن نموذج الحذف غير مثبت في الصفحة المكتشفة، فتوقفنا دون كتابة. blockProof=v1;adapterScope=per-ssid;supportState=unknown;comprehensive=0;rollback=not-needed;reason=del-form-unproven')
      }
      foreach($entry in $targets){
        $action=Resolve-WifiFilterAction $state.model.delAction $entry.ssidIndex $net.gateway
        $form=Build-WifiFilterForm $state.model $entry.ssidIndex $entry.mac 'del' $entry.domain
        $r=Invoke-RawHttp $sess 'POST' $action $form $sess.cookie ('http://'+$net.gateway+$page.path)
        Log ('wifi-filter del ssid='+$entry.ssidIndex+' status='+$r.status+' len='+$r.bodyLength)
      }
      $after=Read-WifiFilteringState $sess $net.gateway $page
      $left=@($after.entries | Where-Object { $knownMacs -contains $_.mac })
      if($left.Count -gt 0){
        throw ('طلب إلغاء الحظر أُرسل لكن الجهاز ما زال مدرجاً في Wi-Fi Filtering عند إعادة القراءة، فلا ندعي الإلغاء. أعد المحاولة أو أزله من لوحة المودم. blockProof=v1;adapterScope=per-ssid;supportState=supported-proven;comprehensive=0;rollback=not-needed;inList=1;reason=unblock-unproven')
      }
      return ('أُلغي حظر الجهاز من Wi-Fi Filtering لكل SSID وتأكد غيابه عند إعادة القراءة. صل الجهاز بالواي فاي من جديد إن لم يتصل تلقائياً. unblockProof=v1;adapterScope=per-ssid;supportState=supported-proven;inList=0;reason=removed-per-ssid')
    }
    $targetSsids=@()
    foreach($idx in @('SSID1','SSID5')){
      if($macsBySsid.ContainsKey($idx)){ $targetSsids+=$idx }
    }
    if($targetSsids.Count -eq 0){
      throw ('لا نعرف على أي SSID ظهر هذا الجهاز، فلا نكتب قاعدة على شبكة مخمنة. صل الجهاز بإحدى الشبكتين ثم حدّث الأجهزة في البوابة ليتعلم النظام MAC كل شبكة، ثم أعد الحظر لكل SSID. blockProof=v1;adapterScope=per-ssid;supportState=supported-proven;comprehensive=0;rollback=not-needed;reason=ssid-mac-unknown')
    }
    foreach($idx in $targetSsids){
      if([string]$state.perSsid[$idx].mode -eq '1'){
        throw ('فلترة '+$idx+' في وضع القائمة البيضاء، وتغييرها قد يفصل كل أجهزة البيت، فتوقفنا دون أي كتابة. راجع وضع الفلترة في لوحة المودم بنفسك. blockProof=v1;adapterScope=per-ssid;supportState=supported-proven;comprehensive=0;rollback=not-needed;reason=whitelist-mode')
      }
    }
    $added=@(); $enabledByUs=@(); $originalEnabled=@{}
    try{
      foreach($idx in $targetSsids){
        $originalEnabled[$idx]=$state.perSsid[$idx].enabled
        if($state.perSsid[$idx].enabled -ne $true){
          if(-not $state.model.setAction){
            throw ('فلترة '+$idx+' مطفأة ونموذج تفعيلها غير مثبت في الصفحة المكتشفة، فلا نكتب قاعدة لا تعمل. blockProof=v1;adapterScope=per-ssid;supportState=unknown;comprehensive=0;rollback=not-needed;reason=enable-form-unproven')
          }
          $action=Resolve-WifiFilterAction $state.model.setAction $idx $net.gateway
          $form=Build-WifiFilterForm $state.model $idx $macsBySsid[$idx] 'enable' ''
          $r=Invoke-RawHttp $sess 'POST' $action $form $sess.cookie ('http://'+$net.gateway+$page.path)
          Log ('wifi-filter enable ssid='+$idx+' status='+$r.status+' len='+$r.bodyLength)
          $enabledByUs+=$idx
          $state=Read-WifiFilteringState $sess $net.gateway $page
          if($state.perSsid[$idx].enabled -ne $true){
            throw ('طلب تفعيل فلترة '+$idx+' أُرسل لكن إعادة القراءة لا تثبت التفعيل، فرجعنا عما أضفناه. blockProof=v1;adapterScope=per-ssid;supportState=supported-proven;comprehensive=0;reason=enable-unproven')
          }
        }
        $exists=@($state.entries | Where-Object { $_.ssidIndex -eq $idx -and $_.mac -eq $macsBySsid[$idx] }).Count -gt 0
        if(-not $exists){
          $action=Resolve-WifiFilterAction $state.model.addAction $idx $net.gateway
          $form=Build-WifiFilterForm $state.model $idx $macsBySsid[$idx] 'add' ''
          $r=Invoke-RawHttp $sess 'POST' $action $form $sess.cookie ('http://'+$net.gateway+$page.path)
          Log ('wifi-filter add ssid='+$idx+' status='+$r.status+' len='+$r.bodyLength)
          $added+=@([PSCustomObject]@{ssidIndex=$idx;mac=$macsBySsid[$idx]})
          $state=Read-WifiFilteringState $sess $net.gateway $page
        }
      }
    }catch{
      $msg=$_.Exception.Message
      $rb=Invoke-WifiFilterRollback $sess $net.gateway $page $added $enabledByUs $originalEnabled
      if($msg -notmatch 'blockProof=v1'){
        $msg=$msg+' blockProof=v1;adapterScope=per-ssid;supportState=supported-proven;comprehensive=0;reason=write-failed'
      }
      throw ($msg+';rollback='+$rb)
    }
    $legs=@{}
    foreach($idx in @('SSID1','SSID5')){
      $legs[$idx]=[PSCustomObject]@{list=$false;absent=$false;noReply=$false;online=$false}
    }
    $replyByMac=@{}
    for($i=0;$i -lt 6;$i++){
      if($i -gt 0){ Start-Sleep -Seconds 5 }
      $state=Read-WifiFilteringState $sess $net.gateway $page
      $clientsNow=Get-OptiXstarPanelClients $sess $net.gateway
      foreach($idx in $targetSsids){
        $m=$macsBySsid[$idx]
        $legs[$idx].list=[bool](@($state.entries | Where-Object { $_.ssidIndex -eq $idx -and $_.mac -eq $m }).Count -gt 0 -and $state.perSsid[$idx].enabled -eq $true)
        if($clientsNow.readable){
          $onlineHere=@($clientsNow.clients | Where-Object {
            $_.mac -eq $m -and $_.ssidIndex -eq $idx -and $_.panelOnline -eq 'online' })
          $legs[$idx].online=[bool]($onlineHere.Count -gt 0)
          $legs[$idx].absent=[bool]($onlineHere.Count -eq 0)
        }
        if(-not $replyByMac.ContainsKey($m)){
          $devIp=''
          $rec=@($clientsNow.clients | Where-Object { $_.mac -eq $m }) | Select-Object -First 1
          if($rec -and $rec.ip){ $devIp=[string]$rec.ip }
          $replyByMac[$m]=Test-DeviceReplyMac $devIp $m
        }
        $legs[$idx].noReply=[bool]($replyByMac[$m].verdict -eq 'no-reply')
      }
      $allProven=$true
      foreach($idx in $targetSsids){
        if(-not ($legs[$idx].list -and $legs[$idx].absent -and $legs[$idx].noReply)){ $allProven=$false }
      }
      Log ('wifi-filter proof poll='+$i+' targets='+($targetSsids -join ',')+' allProven='+$allProven)
      if($allProven){ break }
      $replyByMac=@{}
    }
    $markerParts=@('blockProof=v1','adapterScope=per-ssid','supportState=supported-proven')
    foreach($idx in @('SSID1','SSID5')){
      $num=$idx.Substring(4)
      $markerParts+=('ssid'+$num+'List='+$(if($legs[$idx].list){'1'}else{'0'}))
      $markerParts+=('ssid'+$num+'Absent='+$(if($legs[$idx].absent){'1'}else{'0'}))
      $markerParts+=('ssid'+$num+'NoReply='+$(if($legs[$idx].noReply){'1'}else{'0'}))
      $markerParts+=('ssid'+$num+'Online='+$(if($legs[$idx].online){'1'}else{'0'}))
    }
    $provenSsids=@()
    foreach($idx in $targetSsids){
      if($legs[$idx].list -and $legs[$idx].absent -and $legs[$idx].noReply){ $provenSsids+=$idx }
    }
    if($targetSsids.Count -eq 2 -and $provenSsids.Count -eq 2){
      $markerParts+=@('comprehensive=1','inList=1','list=readable','filterEnabled=1','clientsReadable=1','clientAbsent=1','noReply=1','online=0','rollback=not-needed','reason=per-ssid-triple-proof')
      return ('ممنوع من SSID1 وSSID5 بإثبات ثلاثي لكل شبكة: القاعدة مقروءة ومفعلة، والجهاز غائب من عملاء اللوحة على الشبكتين، ولا رد منه. خلف الموسع ما زال غير مثبت حتى اختباره حياً، والشمول لا يُدعى قبل ذلك. '+($markerParts -join ';'))
    }
    if($provenSsids.Count -eq 1){
      $one=$provenSsids[0]
      $other=$(if($one -eq 'SSID1'){'SSID5'}else{'SSID1'})
      $markerParts+=@('comprehensive=0',('singleSsid='+$one),'inList=1','list=readable','filterEnabled=1','clientsReadable=1','clientAbsent=1','noReply=1','rollback=not-needed','reason=single-ssid-only')
      throw ('الجهاز ممنوع من '+$one+' فقط بإثبات ثلاثي عليها، وغير مؤكد على '+$other+' والموسع. الخطوة التالية: صل الجهاز بشبكة '+$other+' مرة واحدة ثم حدّث الأجهزة ليتعلم النظام MAC تلك الشبكة، ثم أعد «حظر لكل SSID»؛ أو ألغِ الحظر. '+($markerParts -join ';'))
    }
    $rb=Invoke-WifiFilterRollback $sess $net.gateway $page $added $enabledByUs $originalEnabled
    $markerParts+=@('comprehensive=0','rollback='+$rb,'reason=listed-but-working-or-unproven')
    if($rb -eq 'done'){ $markerParts+='inList=0' }else{ $markerParts+='inList=1' }
    throw ('أُدرج الجهاز في Wi-Fi Filtering لكن الإثبات الثلاثي لكل SSID لم يكتمل: بقي ظاهراً متصلاً أو يرد أو تعذرت قراءة العملاء، فلا ندعي الحظر. رجعنا تلقائياً عما أضافه هذا الأمر ('+$rb+'). أعد المحاولة بعد تحديث الأجهزة، وإن تكرر فهذا النطاق غير مثبت على جهازك. '+($markerParts -join ';'))
  }finally{
    if($sess){ Disconnect-OptiXstar $sess $conn.indexBody }
  }
}
function Invoke-WifiFilterRollback($sess,$gateway,$page,$added,$enabledByUs,$originalEnabled){
  # Undo only what this command added/enabled, then re-read to verify.
  try{
    $state=Read-WifiFilteringState $sess $gateway $page
    foreach($a in @($added)){
      $entry=@($state.entries | Where-Object { $_.ssidIndex -eq $a.ssidIndex -and $_.mac -eq $a.mac }) | Select-Object -First 1
      if($entry -and $state.model.delAction){
        $action=Resolve-WifiFilterAction $state.model.delAction $a.ssidIndex $gateway
        $form=Build-WifiFilterForm $state.model $a.ssidIndex $a.mac 'del' $entry.domain
        $r=Invoke-RawHttp $sess 'POST' $action $form $sess.cookie ('http://'+$gateway+$page.path)
        Log ('wifi-filter rollback del ssid='+$a.ssidIndex+' status='+$r.status)
      }
    }
    foreach($idx in @($enabledByUs)){
      if($originalEnabled[$idx] -ne $true -and $state.model.setAction){
        $action=Resolve-WifiFilterAction $state.model.setAction $idx $gateway
        $form=Build-WifiFilterForm $state.model $idx '' 'disable' ''
        $r=Invoke-RawHttp $sess 'POST' $action $form $sess.cookie ('http://'+$gateway+$page.path)
        Log ('wifi-filter rollback disable ssid='+$idx+' status='+$r.status)
      }
    }
    $after=Read-WifiFilteringState $sess $gateway $page
    foreach($a in @($added)){
      if(@($after.entries | Where-Object { $_.ssidIndex -eq $a.ssidIndex -and $_.mac -eq $a.mac }).Count -gt 0){
        return 'failed'
      }
    }
    return 'done'
  }catch{
    Log ('wifi-filter rollback error='+$_.Exception.Message)
    return 'failed'
  }
}
function Invoke-ModemBlock($cmd,$block){
  $mac=''; if($cmd.payload -and $cmd.payload.mac){ $mac=([string]$cmd.payload.mac).ToUpper().Replace('-',':') }
  if($mac -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'){ throw 'لا نعرف عنوان MAC لهذا الجهاز بعد، والحظر على MAC فقط لا على IP لأن IP يتغير بين شبكتي المودم والموسع، فلم ننفذ أي حظر على IP. الخطوة التالية: حدّث الأجهزة من المنصة وكمبيوتر البيت مشغّل على شبكة البيت؛ إن ظهر MAC أعد الحظر' }
  $cred=Get-ModemCred
  if(-not $cred){ throw 'بيانات دخول المودم غير مهيأة محلياً بعد. الخطوة التالية: شغّل ملف مساعد المنزل بنقرتين مرة واحدة وأدخل اسم مستخدم المودم وكلمة مروره في النافذة العربية؛ تُحفظ مشفرة على الكمبيوتر فقط ولا تُرسل للسحابة، ثم أعد ضغط الحظر' }
  $net=Get-NetInfo; if(-not $net.gateway){ throw 'لم يُعرف عنوان بوابة المودم من الشبكة الحالية؛ تأكد أن الكمبيوتر متصل بشبكة البيت نفسها' }
  $fp=Get-OptiXstarFingerprint $net.gateway
  if(-not $fp.reachable -and -not $fp.isOptix){ throw ('المودم لا يستجب على عنوان بوابته ('+$net.gateway+') من هذا الكمبيوتر، فلم يُنفذ الحظر. تأكد أن الكمبيوتر متصل بشبكة البيت نفسها لا بشبكة أخرى، وأن المودم مشغّل، ثم أعد المحاولة') }
  # home-agent-16: one proven-scope adapter only. Every other model is
  # known-unsupported/unknown for control today; no blind attempts on
  # unproven Huawei HiLink/ZTE paths and no global-filter fallback.
  return (Invoke-OptiXstarWifiFiltering $net $cred $mac (-not $block) $cmd.payload)
}

function Execute-Command($cmd){
  $type=[string]$cmd.type; $now=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
  if($type -eq 'discover_router'){
    $knownMacs=@(); if($cmd.payload -and $cmd.payload.knownMacs){$knownMacs=@($cmd.payload.knownMacs)}
    $knownDevices=@(); if($cmd.payload -and $cmd.payload.knownDevices){$knownDevices=@($cmd.payload.knownDevices)}
    Log ('discover command id='+[string]$cmd.id+' knownMacs='+$knownMacs.Count+' knownDevices='+$knownDevices.Count)
    $scan=Scan-Network $true $knownMacs $knownDevices; $script:LastScanAt=Get-Date
    return [PSCustomObject]@{id=[string]$cmd.id;status='succeeded';finishedAt=$now;result='اكتمل اكتشاف الراوتر والأجهزة بدليل فحص فعلي من مساعد المنزل المخفي.';evidence=('شبكتا المودم «'+(@($scan.ssids) -join ' + ')+'»'+$(if($scan.secondSsidUnread){' (الثانية غير مقروءة بعد)'}else{''})+'، '+@($scan.devices).Count+' جهازاً'+$(if(@($scan.extenders).Count -gt 0){'، '+@($scan.extenders).Count+' موسع مكشوف'}else{''})+'، وقت الفحص '+$scan.scannedAt+'.');scan=($scan|ConvertTo-Json -Depth 6 -Compress)}
  }
  if($type -eq 'check_modem_support'){
    $net=Get-NetInfo; $mid=Get-ModemIdentity $net.gateway
    $disc=Get-DiscoveredSsidNetworks $net '' $null
    $scan=[PSCustomObject]@{format=$Format;version=3;assistantVersion='home-agent-16';scannedAt=$now;ssid=$net.ssid;ssids=@($disc.ssids);ssidNetworks=@($disc.networks);secondSsidUnread=[bool]$disc.secondSsidUnread;ssidReadComplete=[bool]$disc.ssidReadComplete;extenders=@($disc.apNodes);gatewayIp=$net.gateway;modemBrand=$mid.brand;modemModel=$mid.model;modemFamily=$mid.family;modemSupport=$mid.supportLevel;modemSupportState=$mid.supportState;modemFirmware=$mid.firmware;firmware=$mid.firmware;modemProvider=$mid.provider;provider=$mid.provider;modemAccountRole=$mid.accountRole;modemOperatingMode=$mid.operatingMode;modemLayers=@($mid.layers);adapterCapability=$mid.capability;modemReachable=$mid.reachable;devices=@()}
    $label=($mid.brand+' '+$mid.model).Trim()
    return [PSCustomObject]@{id=[string]$cmd.id;status='succeeded';finishedAt=$now;result=$(if($label){'تعرّف مساعد المنزل على مودمك: '+$label+' (دون أي كلمة مرور).'}else{'تعذر تعرف مساعد المنزل على طراز المودم من هذا الكمبيوتر، دون أي كلمة مرور.'});evidence=('بصمة لوحة المودم قراءة فقط على بوابة '+$net.gateway+'، حالة الدعم '+$mid.supportState+' في نطاقها فقط، دون كلمة مرور.');scan=($scan|ConvertTo-Json -Depth 6 -Compress)}
  }
  if($type -eq 'ping_agent' -or $type -eq 'heartbeat'){
    $net=Get-NetInfo
    return [PSCustomObject]@{id=[string]$cmd.id;status='succeeded';finishedAt=$now;result='مساعد المنزل يعمل مخفياً ووصلته الأوامر.';evidence=('نبضة من شبكة «'+$net.ssid+'» وبوابة '+$net.gateway+' في '+$now+'.')}
  }
  if($type -eq 'block_device' -or $type -eq 'unblock_device'){
    try{
      $ev=Invoke-ModemBlock $cmd ($type -eq 'block_device')
      $verb=if($type -eq 'block_device'){'حُظر الجهاز فعلياً على المودم'}else{'أُلغي حظر الجهاز فعلياً على المودم'}
      return [PSCustomObject]@{id=[string]$cmd.id;status='succeeded';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result=($verb+' وتم التحقق من قائمة المودم بعد التنفيذ.');evidence=$ev}
    }catch{
      $msg=[string]$_.Exception.Message; $proofEv='استلم المساعد الأمر ونبضته حية في '+$now+'.'
      if($msg -match '(blockProof=v1[^\s]*)'){ $proofEv=$Matches[1]; $msg=($msg -replace '\s*blockProof=v1[^\s]*','').Trim() }
      return [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result=('وصل الأمر إلى مساعد المنزل وهو يعمل، لكن الحظر لم يُثبت على المودم. السبب: '+$msg);evidence=$proofEv}
    }
  }
  return [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=$now;result='وصل الأمر إلى مساعد المنزل المخفي وهو يعمل، لكن هذا النوع من الأوامر غير مدعوم بعد في محول المودم المحلي. لن ندعي تنفيذاً لم يحدث.';evidence=('استلم المساعد الأمر ونبضته حية في '+$now+'.')}
}
if($env:HOME_AGENT_MODE -ne 'hidden'){
  Write-Host 'Installing home assistant...' -ForegroundColor Cyan
  if($AgentId -like '*__AGENT*'){ Write-Host 'Not ready for an account yet.' -ForegroundColor Red; Show-ArabicDialog "هذه النسخة غير مهيأة لحسابك بعد.`n`nالخطوة التالية: نزّل الملف من زر «تشغيل مساعد المنزل» داخل المنصة وافتحه بنقرتين." 'Warning'; exit 2 }
  try{
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    Stop-OldAgent
    Copy-Item -LiteralPath $env:HA_SELF -Destination $InstalledBat -Force
    Ensure-Autostart
    Prompt-ModemCred | Out-Null
    $env:HOME_AGENT_MODE='hidden'; $env:HA_SELF=$InstalledBat
    Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-Command',"$env:HOME_AGENT_MODE='hidden'; & '$InstalledBat'") -WindowStyle Hidden | Out-Null
    Write-Host '[OK] Installed and started hidden. Checking connection...' -ForegroundColor Green
    $connected=$false
    $waitDeadline=(Get-Date).AddSeconds(25)
    while((Get-Date) -lt $waitDeadline){
      $remaining=[int][Math]::Ceiling(($waitDeadline-(Get-Date)).TotalSeconds)
      Write-Host ("Checking connection... "+$remaining+"s") -ForegroundColor DarkGray
      try{ $d=Get-Agent 3; if($d.agentStatus -eq 'running' -and $d.heartbeatAt){ $connected=$true; break } }catch{}
      $left=($waitDeadline-(Get-Date)).TotalSeconds
      if($left -gt 0){ Start-Sleep -Milliseconds ([int]([Math]::Min(2,$left)*1000)) }
    }
    if(-not $connected){
      Show-ArabicDialog "ثُبّت مساعد المنزل وسيعمل تلقائياً مع ويندوز ✅`n`nلكن لم يصل اتصاله بالنظام بعد. تأكد أن الكمبيوتر متصل بالإنترنت، وستظهر علامة «🟢 متصل بالنظام الآن» في المنصة عند وصول نبضته." 'Warning'
      exit 0
    }
    Show-ArabicDialog "تم تثبيت مساعد المنزل وهو متصل بالنظام الآن 🟢`n`nسيعمل وحده مخفياً، ويبدأ تلقائياً مع ويندوز كل مرة — لا حاجة لتشغيله من جديد.`nإيقافه يكون من زر «إيقاف المساعد» داخل المنصة.`nكلمة مرور المودم إن أدخلتها تُحفظ مشفرة على هذا الكمبيوتر فقط ولا تُرسل للسحابة، ولا يجمع محتوى تصفح." 'Information'
    exit 0
  }catch{ Write-Host ('Install failed: '+$_.Exception.Message) -ForegroundColor Red; Show-ArabicDialog ("لم يكتمل تثبيت مساعد المنزل ❌`n`nالسبب: "+$_.Exception.Message+"`n`nالخطوة التالية: نزّل نسخة جديدة من زر «تشغيل مساعد المنزل» داخل المنصة وافتحها بنقرتين.") 'Error'; exit 1 }
}
# Hidden background loop. No window, no tray icon; stop only from platform.
$created=$false
$mutex=New-Object Threading.Mutex($true,('Local\'+$InstallName+'HomeAgent-v8'),[ref]$created)
if(-not $created){ Log 'another copy already running; exiting'; exit 0 }
Log 'started hidden'
$script:LastScanAt=$null
while($true){
  try{
    $hbNow=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    try{ Patch-Agent @{agentStatus=(FsStr 'running');heartbeatAt=(FsTs $hbNow);lastSeenAt=(FsTs $hbNow)} 5 }catch{ Log ('heartbeat error: '+$_.Exception.Message) }
    $doc=Get-Agent 5
    if($doc.desiredState -eq 'stopped' -or $doc.status -eq 'revoked'){
      Remove-Autostart
      $now=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
      try{ Patch-Agent @{agentStatus=(FsStr 'stopped');lastSeenAt=(FsTs $now);heartbeatAt=(FsTs $now)} }catch{}
      Log 'stopped from platform; startup shortcut removed'
      break
    }
    Ensure-Autostart
    $commands=@(); if($doc.commandsJson){ try{$commands=@($doc.commandsJson|ConvertFrom-Json)}catch{} }
    $results=@(); if($doc.resultsJson){ try{$results=@($doc.resultsJson|ConvertFrom-Json)}catch{} }
    $done=@{}; foreach($r in $results){ if($r.id){$done[[string]$r.id]=$true} }
    if(-not $script:DoneCmdIds){$script:DoneCmdIds=@{}}
    foreach($k in @($script:DoneCmdIds.Keys)){$done[$k]=$true}
    $changed=$false
    foreach($cmd in $commands){
      if($cmd.id -and -not $done.ContainsKey([string]$cmd.id)){
        # home-agent-13: NEVER execute after the portal deadline. The
        # old 15-minute window let the agent block a device after the
        # portal had declared failure and reverted its state.
        $deadlineMs=0; try{ if($cmd.deadlineAt){ $deadlineMs=[long]$cmd.deadlineAt } }catch{}
        $ageMin=0; try{ if($cmd.createdAt){ $ct=[DateTimeOffset]::FromUnixTimeMilliseconds([long]$cmd.createdAt); $ageMin=((Get-Date).ToUniversalTime()-$ct.UtcDateTime).TotalMinutes } }catch{ try{ $ageMin=((Get-Date).ToUniversalTime()-[DateTime]::Parse([string]$cmd.createdAt).ToUniversalTime()).TotalMinutes }catch{} }
        $nowMs=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        if(($deadlineMs -gt 0 -and $nowMs -gt $deadlineMs) -or ($deadlineMs -le 0 -and $ageMin -gt 3)){ $results += [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result='انتهت مهلة هذا الأمر قبل تنفيذه، فلم يُنفَّذ على المودم ولم ندّعِ نجاحه، ولن ينفّذه المساعد بعد المهلة. أعد المحاولة من المنصة وكمبيوتر البيت مشغّل.';evidence='أمر وصل/بقي بعد مهلته المعلنة.'} }
        else{ $script:DoneCmdIds[[string]$cmd.id]=$true; try{ $results += Execute-Command $cmd }
        catch{ Log ('command '+[string]$cmd.id+' failed: '+$_.Exception.Message); $results += [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result=('وصل الأمر إلى مساعد المنزل وهو يعمل، لكن تنفيذه تعثر. السبب: '+$_.Exception.Message);evidence='استلم المساعد الأمر ونبضته حية.'} } }
        $changed=$true
      }
    }
    # home-agent-13: scan immediately on the first cycle after start/update
    # (a fresh install used to heartbeat forever without ever scanning, so
    # the portal kept yesterday's pre-reset device list), then every
    # 3 minutes (unified policy with home-net). The scan rides resultsJson; no new Firestore fields.
    $scanDue=(-not $script:LastScanAt) -or (((Get-Date)-$script:LastScanAt).TotalMinutes -ge 3)
    if($scanDue){
      try{
        $autoScan=Scan-Network; $script:LastScanAt=Get-Date
        $results += [PSCustomObject]@{id=('autoscan-'+(Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss'));status='succeeded';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result='مسح تلقائي دوري من مساعد المنزل: حدّثنا قائمة الأجهزة العاملة والساكنة.';evidence=('شبكتا المودم «'+(@($autoScan.ssids) -join ' + ')+'»'+$(if($autoScan.secondSsidUnread){' (الثانية غير مقروءة بعد)'}else{''})+'، '+@($autoScan.devices).Count+' جهازاً في المسح، وقت الفحص '+$autoScan.scannedAt+'.');scan=($autoScan|ConvertTo-Json -Depth 6 -Compress)}
        $changed=$true; Log ('autoscan ok devices='+@($autoScan.devices).Count)
      }catch{ $script:LastScanAt=(Get-Date).AddMinutes(-2); Log ('autoscan failed: '+$_.Exception.Message) }
    }
    if($results.Count -gt 30){ $results=@($results|Select-Object -Last 30) }
    while($results.Count -gt 1 -and (($results|ConvertTo-Json -Depth 8 -Compress).Length -gt 55000)){
      $dropIdx=-1
      for($ri=0;$ri -lt ($results.Count-1);$ri++){ if([string]$results[$ri].id -like 'autoscan-*'){$dropIdx=$ri;break} }
      if($dropIdx -lt 0){$dropIdx=0}
      $kept=@(); for($ri=0;$ri -lt $results.Count;$ri++){ if($ri -ne $dropIdx){$kept+=$results[$ri]} }; $results=$kept
    }
    $net=Get-NetInfo; $now=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    $fields=@{agentStatus=(FsStr 'running');lastSeenAt=(FsTs $now);heartbeatAt=(FsTs $now);ssid=(FsStr $net.ssid);gatewayIp=(FsStr $net.gateway);agentVersion=(FsStr 'home-agent-16')}
    if($changed){ $fields.resultsJson=FsStr ($results|ConvertTo-Json -Depth 8 -Compress) }
    Patch-Agent $fields
  }catch{ Log ('loop error: '+$_.Exception.Message) }
  Start-Sleep -Seconds 20
}
exit 0
