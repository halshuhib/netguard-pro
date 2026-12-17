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
  $myIp='';$gateway=''; if($cfg){$myIp=($cfg.IPv4Address|Select-Object -First 1).IPAddress;$gateway=($cfg.IPv4DefaultGateway|Select-Object -First 1).NextHop}
  return [PSCustomObject]@{ssid=$ssid;bssid=$bssid;band=$band;radio=$radio;channel=$channel;myIp=$myIp;gateway=$gateway}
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
function Scan-Network([bool]$DeepPanel=$false){
  # home-agent-11: presence is honest. A device is 'confirmed' only when it
  # answered the ping sweep (or Windows neighbor cache says Reachable, or it
  # is this PC / the gateway answering). ARP-cache-only entries are reported
  # as 'arp-only' so the portal files them as dormant/unconfirmed, never as
  # working now. Same MAC on an old stale IP + a new live IP: the live IP
  # wins (pre-reset ARP rows used to shadow the device's current IP).
  $net=Get-NetInfo; $devices=@()
  if($net.myIp -match '^(\d+\.\d+\.\d+)\.'){
    $base=$Matches[1];$alive=@{};$tasks=@{}
    foreach($i in 1..254){$ip="$base.$i";$ping=New-Object Net.NetworkInformation.Ping;$tasks[$ip]=$ping.SendPingAsync($ip,600)}
    try{[Threading.Tasks.Task]::WaitAll(@($tasks.Values),5000)|Out-Null}catch{}
    foreach($ip in $tasks.Keys){try{if($tasks[$ip].IsCompleted -and $tasks[$ip].Result.Status -eq 'Success'){$alive[$ip]=$true}}catch{}}
    $neighbor=@{}
    try{foreach($nb in (Get-NetNeighbor -AddressFamily IPv4 -ErrorAction Stop)){
      if($nb.IPAddress -like "$base.*" -and $nb.LinkLayerAddress){
        $neighbor[[string]$nb.IPAddress]=[PSCustomObject]@{mac=([string]$nb.LinkLayerAddress).ToUpper().Replace('-',':');state=[string]$nb.State}
      }}}catch{}
    $byMac=@{}
    foreach($line in (arp -a)){
      if($line -match '^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F-]{17})\s+'){
        $ip=$Matches[1];$mac=$Matches[2].ToUpper().Replace('-',':')
        if($ip -notlike "$base.*" -or $ip -like '*.255'){continue}
        if($mac -eq 'FF:FF:FF:FF:FF:FF' -or $mac.StartsWith('01:00:5E') -or $mac.StartsWith('33:33')){continue}
        $confirmed=[bool]$alive[$ip]
        if(-not $confirmed -and $neighbor.ContainsKey($ip) -and $neighbor[$ip].mac -eq $mac -and $neighbor[$ip].state -eq 'Reachable'){$confirmed=$true}
        if($ip -eq $net.myIp){$confirmed=$true}
        $entry=[PSCustomObject]@{ip=$ip;mac=$mac;confirmed=$confirmed}
        if(-not $byMac.ContainsKey($mac)){$byMac[$mac]=$entry}
        elseif($confirmed -and -not $byMac[$mac].confirmed){$byMac[$mac]=$entry}
        elseif($confirmed -and $ip -eq $net.gateway){$byMac[$mac]=$entry}
      }
    }
    # Gateway/this PC must appear even if ARP omitted them: MAC only when
    # actually read from the neighbor cache, never invented.
    foreach($must in @($net.gateway,$net.myIp)){
      if($must -and -not (@($byMac.Values)|Where-Object{$_.ip -eq $must})){
        $mmac='';if($neighbor.ContainsKey($must)){$mmac=$neighbor[$must].mac}
        if($mmac -and -not $byMac.ContainsKey($mmac)){
          $byMac[$mmac]=[PSCustomObject]@{ip=$must;mac=$mmac;confirmed=[bool]($alive[$must] -or $must -eq $net.myIp)}
        }
      }
    }
    foreach($mac in $byMac.Keys){
      $e=$byMac[$mac];$name=''
      try{$t=[Net.Dns]::GetHostEntryAsync($e.ip);if($t.Wait(500)){$name=$t.Result.HostName}}catch{}
      $role=if($e.ip -eq $net.gateway){'gateway'}elseif($e.ip -eq $net.myIp){'this-pc'}else{''}
      $presence=if($e.confirmed){'confirmed'}else{'arp-only'}
      $devices += [PSCustomObject]@{ip=$e.ip;mac=$mac;name=$name;hostname=$name;role=$role;presence=$presence;ssid='';accessPoint='';accessPointMac='';accessPointName='';isExtender=$false;extenderSource='';extenderConfidence=''}
    }
    $devices=@($devices|Sort-Object {[int]($_.ip.Split('.')[3])})
  }
  $gw=$devices|Where-Object{$_.role -eq 'gateway'}|Select-Object -First 1
  $gatewayMac=$(if($gw){$gw.mac}else{''})
  # Modem identity fingerprint is cached for an hour per gateway so the
  # 3-minute auto-scan does not probe the modem panel every cycle.
  $mid=$null
  if($script:CachedModemId -and $script:CachedModemId.gateway -eq $net.gateway -and ((Get-Date)-$script:CachedModemId.at).TotalMinutes -lt 60){$mid=$script:CachedModemId.mid}
  else{$mid=Get-ModemIdentity $net.gateway;$script:CachedModemId=@{gateway=$net.gateway;at=(Get-Date);mid=$mid}}
  # Dual-SSID + extender discovery (home-agent-11). LAN scan coverage:
  # ping/ARP sweep of this PC's /24 only. If both SSIDs and extenders
  # are bridged onto that subnet their devices appear (but which SSID/AP
  # a device is on is known only from modem-panel data); a guest/
  # isolated SSID or another subnet is NOT covered and is never claimed.
  $panel=$null
  if($mid.family -eq 'OptiXstar'){
    $cred=Get-ModemCred
    if($cred){ try{$panel=Get-OptiXstarPanelNetworks $net.gateway $cred $DeepPanel}catch{ Log ('panel networks failed: '+$_.Exception.Message) } }
  }
  $disc=Get-DiscoveredSsidNetworks $net $gatewayMac $(if($panel){$panel.networks}else{$null})
  $extenders=@()
  if($panel -and $panel.extenders){$extenders+=@($panel.extenders)}
  if($disc.apNodes){$extenders+=@($disc.apNodes)}
  foreach($d in $devices){
    if($d.role -eq 'this-pc'){$d.ssid=$net.ssid}
    if($panel -and $panel.deviceMap -and $panel.deviceMap.ContainsKey($d.mac)){
      $hit=$panel.deviceMap[$d.mac]
      if($hit.ssid){$d.ssid=$hit.ssid}
      if($hit.accessPoint){$d.accessPoint=$hit.accessPoint}
      if($hit.accessPointMac){$d.accessPointMac=$hit.accessPointMac}
      if($hit.accessPointName){$d.accessPointName=$hit.accessPointName}
    }
    if($d.role -ne 'gateway' -and $d.role -ne 'this-pc' -and ([string]$d.name) -match '(?i)repeater|extender|mesh|deco|access[ -]?point|موسع'){
      $d.isExtender=$true;$d.role='extender';$d.extenderSource='scan-hostname';$d.extenderConfidence='scan-hint'
      $extenders+=@([PSCustomObject]@{name=$d.name;mac=$d.mac;ssid=$d.ssid;band='';source='scan-hostname';confidence='scan-hint';status='seen';isExtender=$true})
    }
  }
  $extSeen=@{};$extOut=@()
  foreach($e in $extenders){$k=if($e.mac){$e.mac}else{$e.name};if($k -and -not $extSeen.ContainsKey($k)){$extSeen[$k]=$true;$extOut+=$e}}
  return [PSCustomObject]@{format=$Format;version=3;assistantVersion='home-agent-11';modemBrand=$mid.brand;modemModel=$mid.model;modemFamily=$mid.family;modemSupport=$mid.supportLevel;modemReachable=$mid.reachable;scannedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ');ssid=$net.ssid;ssids=@($disc.ssids);ssidNetworks=@($disc.networks);secondSsidUnread=[bool]$disc.secondSsidUnread;ssidReadComplete=[bool]$disc.ssidReadComplete;ssidSource=$disc.source;extenders=@($extOut);macFilterScope=$(if($panel -and $panel.macFilterScope){$panel.macFilterScope}else{''});gatewayIp=$net.gateway;gatewayMac=$gatewayMac;myIp=$net.myIp;devices=@($devices)}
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
function Invoke-RawHttp($sess,$method,$path,$body,$cookie,$referer){
  $bodyBytes=New-Object byte[] 0; if($null -ne $body){ $bodyBytes=[Text.Encoding]::UTF8.GetBytes([string]$body) }
  $lines=@(($method+' '+$path+' HTTP/1.1'),('Host: '+$sess.gateway),'Connection: keep-alive','User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36','Accept: text/html,application/xhtml+xml,*/*;q=0.8','Accept-Language: en','Accept-Encoding: gzip, deflate','Pragma: no-cache','Cache-Control: no-cache')
  if($referer){ $lines+=('Referer: '+$referer); $lines+=('Origin: http://'+$sess.gateway) }
  if($cookie){ $lines+=('Cookie: '+$cookie) }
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
      if(-not $model -and $body -match '(?i)(LG8245X6-10|LG8245X6|HG8245X6|EG8145X6|HG8145X6|HN8145X6)'){ $model=$Matches[1].ToUpper() }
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
    $model=''; if($body -match '(LG8245X6-10|LG8245X6|HG8245X6|EG8145X6|HG8145X6)'){ $model=$Matches[1] }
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
function Get-ModemIdentity($gateway){
  # Read-only modem identity for the support loop: brand/model/family/gateway
  # and support level only. Never sends or returns a username or password,
  # SSID, MAC address, or browsing content.
  $id=[PSCustomObject]@{brand='';model='';family='';gateway=[string]$gateway;supportLevel='unknown';reachable=$false}
  if(-not $gateway){ $id.supportLevel='unreachable'; return $id }
  $fp=Get-OptiXstarFingerprint $gateway
  Log ('modem identity fingerprint diag: '+($fp.diagnostics -join ' | '))
  if($fp.isOptix){
    $id.brand='Huawei'; $id.model=$(if($fp.model){$fp.model}else{'OptiXstar'})
    $id.family='OptiXstar'; $id.supportLevel='partial'; $id.reachable=$true
    Close-RawHttpSession $fp.session; return $id
  }
  if($fp.refused){ $id.supportLevel='refused'; $id.reachable=$true; return $id }
  if(-not $fp.reachable){ $id.supportLevel='unreachable'; return $id }
  $id.reachable=$true; $body=[string]$fp.body
  foreach($path in @('/','/html/home.html')){
    if($body -match '(H155-381|H122-373|H112-372|H158-381|B535-235|B618s-22d|MC888|MC801A|F660|NX510v|Archer [A-Z0-9]+|Deco [A-Z0-9]+|G-2425G-A|Beacon 3|RT-AX[0-9]+U)'){ $id.model=$Matches[1]; break }
    try{ $r=Invoke-WebRequest -Uri ('http://'+$gateway+$path) -UseBasicParsing -TimeoutSec 4 -MaximumRedirection 3; $body=[string]$r.Content }catch{ continue }
  }
  if($body -match '(H155-381|H122-373|H112-372|H158-381|B535-235|B618s-22d|MC888|MC801A|F660|NX510v|Archer [A-Z0-9]+|Deco [A-Z0-9]+|G-2425G-A|Beacon 3|RT-AX[0-9]+U)'){ $id.model=$Matches[1] }
  if($body -match '(?i)huawei|brovi|hilink'){ $id.brand='Huawei'; $id.family='HiLink' }
  elseif($body -match '(?i)zte|goform'){ $id.brand='ZTE'; $id.family='ZTE goform' }
  elseif($body -match '(?i)tp-link|tplink'){ $id.brand='TP-Link' }
  elseif($body -match '(?i)nokia'){ $id.brand='Nokia' }
  elseif($body -match '(?i)netgear'){ $id.brand='Netgear' }
  elseif($body -match '(?i)asus'){ $id.brand='ASUS' }
  if($id.model -in @('H155-381','H122-373','H112-372')){ $id.supportLevel='full' }
  elseif($id.model){ $id.supportLevel='unsupported' }
  return $id
}

function Get-SsidNamesFromModemPage($body){
  # SSID values actually present in an authenticated modem page only.
  # No name is guessed from model, band, or the connected network.
  $names=@();$seen=@{}
  $patterns=@(
    '(?is)<input[^>]+(?:name|id)\s*=\s*["''][^"'']*SSID[^"'']*["''][^>]*value\s*=\s*["'']([^"'']{1,32})["'']',
    '(?is)<input[^>]+value\s*=\s*["'']([^"'']{1,32})["''][^>]*(?:name|id)\s*=\s*["''][^"'']*SSID[^"'']*["'']',
    '(?i)(?:var\s+)?[A-Za-z0-9_]*(?:SSID|Ssid)[A-Za-z0-9_]*\s*=\s*["'']([^"'']{1,32})["'']',
    '(?i)"SSID"\s*:\s*"([^"]{1,32})"'
  )
  foreach($pat in $patterns){
    foreach($m in [regex]::Matches([string]$body,$pat)){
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
function Get-OptiXstarPanelNetworks($gateway,$cred,$deep){
  # Authenticated read of the modem's own WLAN/user-device pages using
  # ONLY the already-saved local credentials. Never asks for a new
  # password. SSID/extender list is cached for an hour so the 3-minute
  # auto-scan does not log in repeatedly (which could kick the owner's
  # panel session); a user-pressed refresh ($deep) re-reads device
  # attachment. A rejected login backs off for an hour instead of
  # hammering the panel every scan.
  if($script:CachedPanelNetworks -and $script:CachedPanelNetworks.gateway -eq $gateway -and ((Get-Date)-$script:CachedPanelNetworks.at).TotalMinutes -lt 60 -and -not $deep){
    return $script:CachedPanelNetworks.data
  }
  if($script:CachedPanelNetworks -and $script:CachedPanelNetworks.gateway -eq $gateway -and $script:CachedPanelNetworks.failed -and ((Get-Date)-$script:CachedPanelNetworks.at).TotalMinutes -lt 60){
    return $script:CachedPanelNetworks.data
  }
  $empty=[PSCustomObject]@{networks=@();extenders=@();deviceMap=@{};macFilterScope=''}
  $fp=Get-OptiXstarFingerprint $gateway
  if(-not $fp.isOptix){return $empty}
  $conn=Connect-OptiXstar $gateway $cred $fp.session
  if(-not $conn.ok){
    Close-RawHttpSession $conn.session
    $script:CachedPanelNetworks=@{gateway=$gateway;at=(Get-Date);failed=$true;data=$empty}
    Log ('panel networks login not proven: '+$conn.kind)
    return $empty
  }
  $sess=$conn.session
  try{
    $ssidNames=@();$bodies=@()
    foreach($path in @('/html/amp/wlanbasic/wlanbasic.asp','/html/amp/wlan/wlan.asp','/html/bbsp/wlan/wlan.asp','/html/amp/wlanadv/wlanadv.asp','/html/bbsp/userdevinfo/userdevinfo.asp','/html/amp/userdevinfo/userdevinfo.asp')){
      try{
        $r=Invoke-RawHttp $sess 'GET' $path $null $sess.cookie ('http://'+$gateway+'/index.asp')
        if($r.status -eq 200 -and [string]$r.body -notmatch 'txt_Username|txt_Password'){
          $bodies+=[string]$r.body
          foreach($n in @(Get-SsidNamesFromModemPage $r.body)){if($ssidNames -notcontains $n){$ssidNames+=$n}}
        }
      }catch{ Log ('panel page '+$path+' failed: '+$_.Exception.Message) }
    }
    $networks=@($ssidNames | ForEach-Object { [PSCustomObject]@{name=$_;band='';status='configured';source='modem-panel'} })
    $extenders=@();$deviceMap=@{}
    foreach($body in $bodies){
      foreach($e in @(Get-ExtendersFromModemPage $body $ssidNames)){
        if(-not ($extenders | Where-Object { $_.mac -eq $e.mac })){$extenders+=$e}
      }
    }
    foreach($body in $bodies){
      $m=Get-DeviceAccessFromModemPage $body $ssidNames $extenders
      foreach($k in $m.Keys){if(-not $deviceMap.ContainsKey($k)){$deviceMap[$k]=$m[$k]}}
    }
    $data=[PSCustomObject]@{networks=@($networks);extenders=@($extenders);deviceMap=$deviceMap;macFilterScope=''}
    $script:CachedPanelNetworks=@{gateway=$gateway;at=(Get-Date);failed=$false;data=$data}
    Log ('panel networks read ssids='+$networks.Count+' extenders='+$extenders.Count+' deviceAccess='+$deviceMap.Count)
    return $data
  }finally{
    Disconnect-OptiXstar $sess $conn.indexBody
  }
}
function Get-OptiXstarMacFilterState($sess){
  $r=Invoke-RawHttp $sess 'GET' '/html/bbsp/macfilter/macfilter.asp' $null $sess.cookie ('http://'+$sess.gateway+'/index.asp')
  $body=[string]$r.body
  if($r.status -ne 200 -or $body -match 'txt_Username|txt_Password' -or $body -notmatch 'enableFilter' -or $body -notmatch 'hwonttoken'){
    throw 'نجح الدخول إلى مودم LG8245X6-10، لكن صفحة فلترة MAC غير متاحة لحسابك الحالي أو غير مثبتة لهذا الطراز، فلم يتغير أي إعداد ولم ندّعِ تنفيذ الحظر. الخطوة التالية: افتح في لوحة المودم Advanced ثم Security ثم Wi-Fi MAC Filtering إن وجدت، وأرسل لقطة تلك الصفحة فقط دون أي كلمة مرور'
  }
  $enabled=$false; if($body -match "var enableFilter = '(\d)'"){ $enabled=($Matches[1] -eq '1') }
  $mode='0'; if($body -match "var Mode = '(\d)'"){ $mode=$Matches[1] }
  $token=''; if($body -match 'id="hwonttoken"\s+value="([0-9a-fA-F]+)"'){ $token=$Matches[1] }
  $entries=@()
  foreach($m in [regex]::Matches($body,'stMacFilter\(([^)]*)\)')){
    $parts=@([regex]::Matches($m.Groups[1].Value,'"((?:[^"\\]|\\.)*)"') | ForEach-Object { $_.Groups[1].Value -replace '\\x2d','-' -replace '\\x3a',':' })
    if($parts.Count -ge 2){ $entries += [PSCustomObject]@{domain=$parts[0];mac=$parts[1].ToUpper()} }
  }
  # Scope audit: the proven add form posts only SourceMACAddress to the
  # global X_HW_Security.MacFilter list. If this firmware page carries
  # an SSID selector, filtering may be per-SSID and coverage of the
  # second SSID/extender must not be claimed without live proof.
  $scope=if($body -match '(?is)<select[^>]*(ssid|wlan)|name\s*=\s*["''][^"'']*(SSID|WlanName)[^"'']*["'']'){'per-ssid-detected'}else{'global-page-no-ssid-field'}
  return [PSCustomObject]@{enabled=$enabled;mode=$mode;token=$token;entries=$entries;body=$body;scope=$scope}
}
function Invoke-OptiXstarMacFilter($gateway,$cred,$mac,$block,$targetSsids,$targetExtenders){
  $fp=Get-OptiXstarFingerprint $gateway
  if(-not $fp.reachable){ throw ('تعذر الوصول إلى المودم ('+$gateway+') من هذا الكمبيوتر، فلم يُنفذ الحظر. تأكد أن الكمبيوتر متصل بشبكة البيت نفسها ثم أعد المحاولة') }
  if($fp.refused){ throw 'المودم استجاب لكنه رفض صفحات التعرّف من مساعد المنزل (403) وأغلق الاتصال، فلم يُنفذ الحظر ولم يتغير أي إعداد. الخطوة التالية: افتح لوحة المودم من متصفح كمبيوتر البيت وتأكد أن صفحة الدخول تظهر ثم أعد المحاولة' }
  if(-not $fp.isOptix){ throw 'هذا المودم ليس من طراز OptiXstar المتوقع، فلم يُنفذ الحظر بمحول LG8245X6-10' }
  $conn=Connect-OptiXstar $gateway $cred $fp.session
  if(-not $conn.ok){
    Close-RawHttpSession $conn.session
    if($conn.kind -eq 'rejected'){ throw 'كلمة مرور المودم المحفوظة لم تعد صحيحة لمودم LG8245X6-10، فلم يُنفذ الحظر. الخطوة التالية: شغّل ملف مساعد المنزل بنقرتين وأدخل اسم المستخدم user وكلمة المرور الصحيحة؛ ستُفحص قبل الحفظ' }
    throw 'تعذر إثبات الدخول إلى مودم LG8245X6-10، فلم يُنفذ الحظر ولم يتغير أي إعداد'
  }
  $sess=$conn.session; $added=$false; $enabledByUs=$false; $origEnabled=$false
  try{
    $st=Get-OptiXstarMacFilterState $sess; $origEnabled=$st.enabled
    if($st.mode -eq '1'){ throw 'فلترة MAC في المودم مضبوطة على القائمة البيضاء (السماح للمدرجين فقط)، ولن نغيّر وضعها تلقائياً لأن ذلك يؤثر في كل أجهزة البيت. لم يتغير أي إعداد. الخطوة التالية: غيّر وضع الفلترة في لوحة المودم إلى Blacklist بنفسك إن كنت تقصد حظر أجهزة محددة، ثم أعد المحاولة' }
    $entry=$st.entries | Where-Object { $_.mac -eq $mac } | Select-Object -First 1
    if($block){
      if(-not $entry){
        $form='x.SourceMACAddress='+[Uri]::EscapeDataString($mac)+'&x.DeviceAlias=&x.X_HW_Token='+$st.token
        Invoke-RawHttp $sess 'POST' '/html/bbsp/macfilter/add.cgi?x=InternetGatewayDevice.X_HW_Security.MacFilter&RequestFile=html/bbsp/macfilter/macfilter.asp' $form $sess.cookie ('http://'+$gateway+'/html/bbsp/macfilter/macfilter.asp') | Out-Null
        $added=$true
        $st=Get-OptiXstarMacFilterState $sess
        $entry=$st.entries | Where-Object { $_.mac -eq $mac } | Select-Object -First 1
        if(-not $entry){ throw 'المودم لم يُظهر الجهاز في قائمة فلترة MAC بعد الإضافة، فلا نعلن نجاح الحظر' }
      }
      if(-not $st.enabled){
        $form='x.MacFilterRight=1&x.MacFilterPolicy=0&x.X_HW_Token='+$st.token
        Invoke-RawHttp $sess 'POST' '/html/bbsp/macfilter/set.cgi?x=InternetGatewayDevice.X_HW_Security&RequestFile=html/bbsp/macfilter/macfilter.asp' $form $sess.cookie ('http://'+$gateway+'/html/bbsp/macfilter/macfilter.asp') | Out-Null
        $enabledByUs=$true
      }
      $chk=Get-OptiXstarMacFilterState $sess
      $okEntry=$chk.entries | Where-Object { $_.mac -eq $mac } | Select-Object -First 1
      if(-not $chk.enabled -or $chk.mode -ne '0' -or -not $okEntry){ throw 'إعادة قراءة قائمة المودم لم تثبت الحظر (الفلترة مفعلة وقائمة سوداء والجهاز مدرج)، فلا نعلن نجاحه' }
      $list=@($chk.entries | ForEach-Object { $_.mac })
      return 'OptiXstar LG8245X6-10 MAC blacklist verified by re-reading the modem list; macFilterScope='+$chk.scope+'; targetSsids='+( @($targetSsids) -join '+')+'; extenders='+( @($targetExtenders) -join '+')+'; live coverage of both SSIDs/extender is proven only by testing on this modem, and a separate extender filter would not be proven by the modem list; list now: '+($list -join ', ')
    }else{
      if($entry){
        $form=[Uri]::EscapeDataString($entry.domain)+'=&x.X_HW_Token='+$st.token
        Invoke-RawHttp $sess 'POST' '/html/bbsp/macfilter/del.cgi?x=InternetGatewayDevice.X_HW_Security.MacFilter&RequestFile=html/bbsp/macfilter/macfilter.asp' $form $sess.cookie ('http://'+$gateway+'/html/bbsp/macfilter/macfilter.asp') | Out-Null
      }
      $chk=Get-OptiXstarMacFilterState $sess
      if($chk.entries | Where-Object { $_.mac -eq $mac }){ throw 'إعادة قراءة قائمة المودم أظهرت الجهاز ما زال مدرجاً، فلا نعلن نجاح إلغاء الحظر' }
      $list=@($chk.entries | ForEach-Object { $_.mac })
      return 'OptiXstar LG8245X6-10 MAC blacklist removal verified by re-reading the modem list; macFilterScope='+$chk.scope+'; targetSsids='+( @($targetSsids) -join '+')+'; list now: '+($list -join ', ')
    }
  }catch{
    $err=$_.Exception.Message
    # Roll back only what this command itself changed.
    try{
      if($added -or $enabledByUs){
        $st2=Get-OptiXstarMacFilterState $sess
        $e2=$st2.entries | Where-Object { $_.mac -eq $mac } | Select-Object -First 1
        if($added -and $e2){
          $form=[Uri]::EscapeDataString($e2.domain)+'=&x.X_HW_Token='+$st2.token
          Invoke-RawHttp $sess 'POST' '/html/bbsp/macfilter/del.cgi?x=InternetGatewayDevice.X_HW_Security.MacFilter&RequestFile=html/bbsp/macfilter/macfilter.asp' $form $sess.cookie ('http://'+$gateway+'/html/bbsp/macfilter/macfilter.asp') | Out-Null
          $st2=Get-OptiXstarMacFilterState $sess
        }
        if($enabledByUs -and -not $origEnabled){
          $form='x.MacFilterRight=0&x.MacFilterPolicy=0&x.X_HW_Token='+$st2.token
          Invoke-RawHttp $sess 'POST' '/html/bbsp/macfilter/set.cgi?x=InternetGatewayDevice.X_HW_Security&RequestFile=html/bbsp/macfilter/macfilter.asp' $form $sess.cookie ('http://'+$gateway+'/html/bbsp/macfilter/macfilter.asp') | Out-Null
        }
      }
    }catch{ Log ('optixstar rollback error: '+$_.Exception.Message) }
    throw $err
  }finally{
    Disconnect-OptiXstar $sess $conn.indexBody
  }
}
function Invoke-HuaweiMacFilter($gateway,$cred,$mac,$block){
  $base='http://'+$gateway; $sess=New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $tokInfo=Invoke-RestMethod -Uri ($base+'/api/webserver/SesTokInfo') -WebSession $sess -TimeoutSec 6 -ErrorAction Stop
  $token=[string]$tokInfo.response.TokInfo
  $pwd=B64 (Sha256Hex ($cred.user + (B64 (Sha256Hex $cred.pass)) + $token))
  $loginXml='<?xml version="1.0" encoding="UTF-8"?><request><Username>'+$cred.user+'</Username><Password>'+$pwd+'</Password><password_type>4</password_type></request>'
  $lr=Invoke-RestMethod -Method Post -Uri ($base+'/api/user/login') -Body $loginXml -ContentType 'text/xml' -WebSession $sess -Headers @{'__RequestVerificationToken'=$token} -TimeoutSec 6 -ErrorAction Stop
  if([string]$lr.response -ne 'OK'){ throw 'Huawei login rejected' }
  $tokInfo=Invoke-RestMethod -Uri ($base+'/api/webserver/SesTokInfo') -WebSession $sess -TimeoutSec 6 -ErrorAction Stop
  $token=[string]$tokInfo.response.TokInfo
  $cur=Invoke-RestMethod -Uri ($base+'/api/wlan/mac-filter') -WebSession $sess -TimeoutSec 6 -ErrorAction Stop
  $macs=@(); for($i=0;$i -lt 10;$i++){ $v=[string]$cur.response.('WifiMacFilterMac'+$i); if($v){$macs+=$v.ToUpper()} }
  if($block){ if($macs -notcontains $mac){ if($macs.Count -ge 10){throw 'Huawei MAC filter list is full (10)'}; $macs+=$mac } }
  else{ $macs=@($macs | Where-Object { $_ -ne $mac }) }
  $status=if($macs.Count -gt 0){2}else{0}
  $slots=''; for($i=0;$i -lt 10;$i++){ $v=if($i -lt $macs.Count){$macs[$i]}else{''}; $slots+='<WifiMacFilterMac'+$i+'>'+$v+'</WifiMacFilterMac'+$i+'>' }
  $xml='<?xml version="1.0" encoding="UTF-8"?><request><WifiMacFilterStatus>'+$status+'</WifiMacFilterStatus>'+$slots+'</request>'
  $pr=Invoke-RestMethod -Method Post -Uri ($base+'/api/wlan/mac-filter') -Body $xml -ContentType 'text/xml' -WebSession $sess -Headers @{'__RequestVerificationToken'=$token} -TimeoutSec 6 -ErrorAction Stop
  if([string]$pr.response -ne 'OK'){ throw 'Huawei MAC filter update rejected' }
  $chk=Invoke-RestMethod -Uri ($base+'/api/wlan/mac-filter') -WebSession $sess -TimeoutSec 6 -ErrorAction Stop
  $after=@(); for($i=0;$i -lt 10;$i++){ $v=[string]$chk.response.('WifiMacFilterMac'+$i); if($v){$after+=$v.ToUpper()} }
  $ok=if($block){ $after -contains $mac }else{ $after -notcontains $mac }
  if(-not $ok){ throw 'Huawei verification failed: MAC list does not match' }
  return 'Huawei HiLink MAC filter verified by re-reading the modem list; macFilterScope=unknown-hilink-wlan; live coverage of both SSIDs/extender is proven only by testing on this modem; list now: '+($after -join ', ')
}
function Invoke-ZteMacFilter($gateway,$cred,$mac,$block){
  $base='http://'+$gateway; $sess=New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $headers=@{Referer=($base+'/')}
  $ld=''; try{ $g=Invoke-RestMethod -Uri ($base+'/goform/goform_get_cmd_process?isTest=false&cmd=LD') -WebSession $sess -Headers $headers -TimeoutSec 6 -ErrorAction Stop; $ld=[string]$g.LD }catch{}
  $passEnc=if($ld){ Sha256Hex ((Sha256Hex $cred.pass)+$ld) }else{ B64 $cred.pass }
  $login=Invoke-RestMethod -Method Post -Uri ($base+'/goform/goform_set_cmd_process') -Body @{isTest='false';goformId='LOGIN';password=$passEnc} -WebSession $sess -Headers $headers -TimeoutSec 6 -ErrorAction Stop
  if([string]$login.result -ne '0' -and [string]$login.result -ne 'success'){ throw 'ZTE login rejected' }
  $mode=if($block){'1'}else{'0'}
  $attempts=@(
    @{goformId='SET_WIFI_MAC_FILTER';wifi_mac_filter=$mode;mac_address=$mac},
    @{goformId='WIFI_MAC_FILTER';enabled=$mode;mac=$mac},
    @{goformId='SET_MAC_FILTER';mac_filter_enabled=$mode;mac_address=$mac}
  )
  $lastErr=''
  foreach($a in $attempts){
    try{
      $body=@{isTest='false'}; foreach($k in $a.Keys){$body[$k]=$a[$k]}
      $r=Invoke-RestMethod -Method Post -Uri ($base+'/goform/goform_set_cmd_process') -Body $body -WebSession $sess -Headers $headers -TimeoutSec 6 -ErrorAction Stop
      $txt=$r|ConvertTo-Json -Compress
      if($txt -match '"result"\s*:\s*"?(0|success)'){
        $verify=Invoke-RestMethod -Uri ($base+'/goform/goform_get_cmd_process?isTest=false&multi_data=1&cmd=wifi_mac_filter,mac_filter_list,queryAccessPointInfo') -WebSession $sess -Headers $headers -TimeoutSec 6 -ErrorAction Stop
        $vtxt=$verify|ConvertTo-Json -Depth 6 -Compress
        if($block -and $vtxt.ToUpper().Contains($mac)){ return 'ZTE MAC filter verified by re-reading the modem list for '+$mac+'; macFilterScope=unknown-zte; live coverage of both SSIDs/extender is proven only by testing on this modem' }
        if(-not $block -and -not $vtxt.ToUpper().Contains($mac)){ return 'ZTE MAC filter removal verified by re-reading the modem list for '+$mac+'; macFilterScope=unknown-zte' }
        $lastErr='ZTE accepted command but verification did not confirm'
      } else { $lastErr='ZTE rejected '+$a.goformId+': '+$txt }
    }catch{ $lastErr=$_.Exception.Message }
  }
  throw $lastErr
}
function Invoke-ModemBlock($cmd,$block){
  $mac=''; if($cmd.payload -and $cmd.payload.mac){ $mac=([string]$cmd.payload.mac).ToUpper().Replace('-',':') }
  if($mac -notmatch '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'){ throw 'لا نعرف عنوان MAC لهذا الجهاز بعد، والحظر على MAC فقط لا على IP لأن IP يتغير بين شبكتي المودم والموسع، فلم ننفذ أي حظر على IP. الخطوة التالية: حدّث الأجهزة من المنصة وكمبيوتر البيت مشغّل على شبكة البيت؛ إن ظهر MAC أعد الحظر' }
  $cred=Get-ModemCred
  if(-not $cred){ throw 'بيانات دخول المودم غير مهيأة محلياً بعد. الخطوة التالية: شغّل ملف مساعد المنزل بنقرتين مرة واحدة وأدخل اسم مستخدم المودم وكلمة مروره في النافذة العربية؛ تُحفظ مشفرة على الكمبيوتر فقط ولا تُرسل للسحابة، ثم أعد ضغط الحظر' }
  $net=Get-NetInfo; if(-not $net.gateway){ throw 'لم يُعرف عنوان بوابة المودم من الشبكة الحالية؛ تأكد أن الكمبيوتر متصل بشبكة البيت نفسها' }
  $fp=Get-OptiXstarFingerprint $net.gateway
  $targetSsids=@();if($cmd.payload -and $cmd.payload.ssids){$targetSsids=@($cmd.payload.ssids)}
  $targetExtenders=@();if($cmd.payload -and $cmd.payload.extenders){$targetExtenders=@($cmd.payload.extenders | ForEach-Object { $_.name })}
  if($fp.isOptix){ return (Invoke-OptiXstarMacFilter $net.gateway $cred $mac $block $targetSsids $targetExtenders) }
  if(-not $fp.reachable){ throw ('المودم لا يستجب على عنوان بوابته ('+$net.gateway+') من هذا الكمبيوتر، فلم يُنفذ الحظر. تأكد أن الكمبيوتر متصل بشبكة البيت نفسها لا بشبكة أخرى، وأن المودم مشغّل، ثم أعد المحاولة') }
  $errors=@()
  foreach($fn in @('Invoke-HuaweiMacFilter','Invoke-ZteMacFilter')){
    try{ return (& $fn $net.gateway $cred $mac $block) }catch{ $errors += ($fn+': '+$_.Exception.Message); Log ('modem adapter '+$fn+' failed: '+$_.Exception.Message) }
  }
  throw ('تعذر تنفيذ الحظر على هذا المودم ('+$net.gateway+'). التفاصيل: '+($errors -join ' | ')+'. الخطوة التالية: تأكد من كلمة مرور المودم، وإن استمر الفشل فطراز المودم يحتاج محولاً خاصاً — أرسل اسم الطراز من ملصق المودم دون كلمة المرور')
}

function Execute-Command($cmd){
  $type=[string]$cmd.type; $now=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
  if($type -eq 'discover_router'){
    $scan=Scan-Network $true; $script:LastScanAt=Get-Date
    return [PSCustomObject]@{id=[string]$cmd.id;status='succeeded';finishedAt=$now;result='اكتمل اكتشاف الراوتر والأجهزة بدليل فحص فعلي من مساعد المنزل المخفي.';evidence=('شبكتا المودم «'+(@($scan.ssids) -join ' + ')+'»'+$(if($scan.secondSsidUnread){' (الثانية غير مقروءة بعد)'}else{''})+'، '+@($scan.devices).Count+' جهازاً'+$(if(@($scan.extenders).Count -gt 0){'، '+@($scan.extenders).Count+' موسع مكشوف'}else{''})+'، وقت الفحص '+$scan.scannedAt+'.');scan=($scan|ConvertTo-Json -Depth 6 -Compress)}
  }
  if($type -eq 'check_modem_support'){
    $net=Get-NetInfo; $mid=Get-ModemIdentity $net.gateway
    $disc=Get-DiscoveredSsidNetworks $net '' $null
    $scan=[PSCustomObject]@{format=$Format;version=3;assistantVersion='home-agent-11';scannedAt=$now;ssid=$net.ssid;ssids=@($disc.ssids);ssidNetworks=@($disc.networks);secondSsidUnread=[bool]$disc.secondSsidUnread;ssidReadComplete=[bool]$disc.ssidReadComplete;extenders=@($disc.apNodes);gatewayIp=$net.gateway;modemBrand=$mid.brand;modemModel=$mid.model;modemFamily=$mid.family;modemSupport=$mid.supportLevel;modemReachable=$mid.reachable;devices=@()}
    $label=($mid.brand+' '+$mid.model).Trim()
    return [PSCustomObject]@{id=[string]$cmd.id;status='succeeded';finishedAt=$now;result=$(if($label){'تعرّف مساعد المنزل على مودمك: '+$label+' (دون أي كلمة مرور).'}else{'تعذر تعرف مساعد المنزل على طراز المودم من هذا الكمبيوتر، دون أي كلمة مرور.'});evidence=('بصمة لوحة المودم قراءة فقط على بوابة '+$net.gateway+'، مستوى الدعم '+$mid.supportLevel+'.');scan=($scan|ConvertTo-Json -Depth 6 -Compress)}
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
      return [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result=('وصل الأمر إلى مساعد المنزل وهو يعمل، لكن الحظر لم يُنفذ على المودم. السبب: '+$_.Exception.Message);evidence=('استلم المساعد الأمر ونبضته حية في '+$now+'.')}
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
    $changed=$false
    foreach($cmd in $commands){
      if($cmd.id -and -not $done.ContainsKey([string]$cmd.id)){
        $ageMin=0; try{ if($cmd.createdAt){ $ct=[DateTimeOffset]::FromUnixTimeMilliseconds([long]$cmd.createdAt); $ageMin=((Get-Date).ToUniversalTime()-$ct.UtcDateTime).TotalMinutes } }catch{ try{ $ageMin=((Get-Date).ToUniversalTime()-[DateTime]::Parse([string]$cmd.createdAt).ToUniversalTime()).TotalMinutes }catch{} }
        if($ageMin -gt 15){ $results += [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result='انتهت مهلة هذا الأمر القديم قبل تنفيذه، فلم يُنفَّذ ولم ندّعِ نجاحه. أعد المحاولة من المنصة.';evidence='أمر قديم تجاوز 15 دقيقة.'} }
        else{ try{ $results += Execute-Command $cmd }
        catch{ Log ('command '+[string]$cmd.id+' failed: '+$_.Exception.Message); $results += [PSCustomObject]@{id=[string]$cmd.id;status='failed';finishedAt=(Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ');result=('وصل الأمر إلى مساعد المنزل وهو يعمل، لكن تنفيذه تعثر. السبب: '+$_.Exception.Message);evidence='استلم المساعد الأمر ونبضته حية.'} } }
        $changed=$true
      }
    }
    # home-agent-11: scan immediately on the first cycle after start/update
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
    $fields=@{agentStatus=(FsStr 'running');lastSeenAt=(FsTs $now);heartbeatAt=(FsTs $now);ssid=(FsStr $net.ssid);gatewayIp=(FsStr $net.gateway);agentVersion=(FsStr 'home-agent-11')}
    if($changed){ $fields.resultsJson=FsStr ($results|ConvertTo-Json -Depth 8 -Compress) }
    Patch-Agent $fields
  }catch{ Log ('loop error: '+$_.Exception.Message) }
  Start-Sleep -Seconds 20
}
exit 0
