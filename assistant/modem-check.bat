@echo off
chcp 65001 >nul
title فحص دعم المودم — مجاني ودون كلمة مرور
set "MC_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:MC_SELF,[Text.Encoding]::UTF8); iex (($s -split ('#PS'+'START'),2)[1])"
pause
exit /b
#PSSTART
# فحص دعم المودم قبل الاشتراك (v2.1.48): بصمة لوحة المودم فقط بأقل بيانات.
# لا حساب ولا اسم مستخدم ولا كلمة مرور، ولا SSID ولا MAC ولا محتوى تصفح.
# الشركة/عائلة الواجهة/الطراز/طبقات ONT-router-Mesh إن ظهرت، والبرنامج/
# المزود/دور الحساب إن قُرئت دون دخول وإلا --. النتيجة ثلاثية فقط:
# supported-proven (في نطاقه) / known-unsupported / unknown، ولا full.
$Portal='https://halshuhib.github.io/netguard-pro/'
Write-Host ''
Write-Host '  فحص دعم مودمك قبل الاشتراك — مجاني ودون كلمة مرور' -ForegroundColor Cyan
Write-Host '  يقرأ بصمة لوحة المودم فقط بأقل بيانات ليتعرف على الطراز وطبقاته، ولا يرسل محتوى تصفح أو اسم شبكة.'
Write-Host ''
$gateway=''
try{
  $cfg=Get-NetIPConfiguration | Where-Object {$_.IPv4DefaultGateway} | Select-Object -First 1
  if($cfg){ $gateway=($cfg.IPv4DefaultGateway | Select-Object -First 1).NextHop }
}catch{}
$brand=''; $model=''; $family=''; $level='unknown'; $reachable=$false
$firmware=''; $provider=''; $accountRole=''; $operatingMode=''; $supportState='unknown'; $layers=@()
if($gateway){
  # Unauthenticated /index.asp may be only a frameset/refresh shell;
  # follow same-gateway frame/meta/JS links and probe login paths.
  # Read-only, no credentials are ever sent.
  $queue=@('/login.asp','/html/login.asp','/asp/login.asp','/index.asp','/'); $forbidden=0; $responses=0
  $visited=@{}; $requests=0
  while($queue.Count -gt 0 -and $requests -lt 10 -and -not $model){
    $path=$queue[0]; if($queue.Count -gt 1){$queue=$queue[1..($queue.Count-1)]}else{$queue=@()}
    if($visited.ContainsKey($path)){ continue }; $visited[$path]=$true
    try{
      $status=0; $body=''
      try{
        $r=Invoke-WebRequest -Uri ('http://'+$gateway+$path) -UseBasicParsing -TimeoutSec 5 -MaximumRedirection 3
        $status=[int]$r.StatusCode; $body=[string]$r.Content
      }catch{
        # A 403 still proves the modem answered; inspect its body for
        # same-gateway links and keep probing the remaining paths on
        # fresh connections instead of stopping at the first refusal.
        $resp=$_.Exception.Response
        if(-not $resp){ throw }
        $status=[int]$resp.StatusCode
        try{ $sr=New-Object IO.StreamReader($resp.GetResponseStream()); $body=$sr.ReadToEnd(); $sr.Close() }catch{}
      }
      $reachable=$true; $requests++; $responses++; if($status -eq 403){ $forbidden++ }
      $decoded=$body -replace '(?i)\\x2d','-' -replace '(?i)%2d','-'
      if(-not $firmware -and $decoded -match '(V\d{3}R\d{3}C\d{2}SPC\d{3})'){ $firmware=$Matches[1].ToUpper() }
      if(-not $provider){
        if($decoded -match '(?i)\bzain\b'){ $provider='Zain' }
        elseif($decoded -match '(?i)\bstc\b'){ $provider='STC' }
        elseif($decoded -match '(?i)mobily'){ $provider='Mobily' }
        elseif($decoded -match '(?i)\bdu\b'){ $provider='du' }
        elseif($decoded -match '(?i)etisalat'){ $provider='e&' }
        elseif($decoded -match '(?i)ooredoo'){ $provider='Ooredoo' }
        elseif($decoded -match '(?i)\bviva\b'){ $provider='VIVA' }
      }
      if($decoded -match '(LG8245X6-10|LG8245X6|DG8245W2|DG8245V|HG8245Q|HG8245T|HG8245W5|HG8245X6|EG8145X6|HG8145X6|HN8145X6)'){ $model=$Matches[1].ToUpper(); $brand='Huawei'; $family='OptiXstar ONT .asp'; $operatingMode='ont-router'; $level='partial'; break }
      if($decoded -match '(G-240W-B|I-240W-A|G-2425G-A)'){ $model=$Matches[1].ToUpper(); $brand='Nokia'; $family='Nokia ONT'; $operatingMode='ont-router'; $level='unsupported'; break }
      if($decoded -match '(?i)optixstar|txt_Username|GetRandCount|safelogin|login\.cgi'){ $model='OptiXstar'; $brand='Huawei'; $family='OptiXstar ONT .asp'; $operatingMode='ont-router'; $level='partial'; break }
      if($decoded -match '(H155-381|H155-382|H155-383|H122-373|H112-372|H158-381|B535-235|B618s-22d|MC888|MC801A|F660|NX510v|Archer [A-Z0-9]+|Deco [A-Z0-9]+|Beacon 3|RT-AX[0-9]+U)'){ $model=$Matches[1] }
      if($body -match '(?i)huawei|brovi'){ $brand='Huawei'; if(-not $family){$family='HiLink'} }
      elseif($body -match '(?i)zte'){ $brand='ZTE'; $family='ZTE goform' }
      elseif($body -match '(?i)tp-link|tplink'){ $brand='TP-Link' }
      elseif($body -match '(?i)nokia'){ $brand='Nokia' }
      elseif($body -match '(?i)netgear'){ $brand='Netgear' }
      elseif($body -match '(?i)asus'){ $brand='ASUS' }
      $links=@()
      foreach($m in [regex]::Matches($body,'(?is)<meta[^>]+http-equiv\s*=\s*["'']?refresh["'']?[^>]+content\s*=\s*["''][^"'']*?url\s*=\s*([^"''\s>]+)')){ $links+=$m.Groups[1].Value }
      foreach($m in [regex]::Matches($body,'(?is)<(?:frame|iframe)[^>]+src\s*=\s*["'']([^"'']+)["'']')){ $links+=$m.Groups[1].Value }
      foreach($m in [regex]::Matches($body,'(?is)(?:window\.location(?:\.href)?|location\.href|location\.replace)\s*(?:=|\()\s*["'']([^"'']+)["'']')){ $links+=$m.Groups[1].Value }
      foreach($m in [regex]::Matches($body,'(?is)<a[^>]+href\s*=\s*["'']([^"'']+)["'']')){ $links+=$m.Groups[1].Value }
      $resolved=@()
      foreach($l in $links){
        $h=([string]$l).Trim(); if(-not $h -or $h -match '^(?i)(javascript:|data:|#)'){ continue }
        $h=($h -split '#')[0]
        if($h -match '^https?://([^/]+)(/.*)?$'){ if($Matches[1] -ne $gateway){ continue }; $h=if($Matches[2]){$Matches[2]}else{'/'} }
        elseif(-not $h.StartsWith('/')){ $h=$path.Substring(0,$path.LastIndexOf('/')+1)+$h }
        if($resolved -notcontains $h){ $resolved+=$h }
      }
      $queue=@($resolved | Where-Object { -not $visited.ContainsKey($_) }) + @($queue | Where-Object { $resolved -notcontains $_ })
      if($brand -and $path -notin @('/index.asp','/')){ break }
    }catch{}
  }
}
# Three support states only; legacy level is kept solely so older portal
# code can route a support request, and 'full' is never emitted.
if($model -eq 'LG8245X6-10' -and $firmware -eq 'V500R022C10SPC200'){
  $supportState='supported-proven'; $level='partial'
}elseif($model -in @('LG8245X6','DG8245W2','DG8245V','HG8245Q','HG8245T','HG8245W5','G-240W-B','I-240W-A','H155-381','H155-382','H155-383')){
  $supportState='known-unsupported'; $level='unsupported'
}elseif($model -and $model -ne 'OptiXstar'){
  $supportState='known-unsupported'; $level='unsupported'
}else{
  $supportState='unknown'; if($model){ $level='partial' }
}
if(-not $operatingMode){
  if($model -match '^(Deco|Beacon|Orbi)'){ $operatingMode='mesh' }
  elseif($model){ $operatingMode='router' }
}
if($operatingMode -eq 'ont-router'){
  $layers=@([PSCustomObject]@{role='ont-router';vendor=$brand;model=$model;evidence='ONT and router combined by model family; extenders behind it are not read without sign-in'})
}elseif($operatingMode -eq 'mesh'){
  $layers=@([PSCustomObject]@{role='mesh';vendor=$brand;model=$model;evidence='Mesh node by model; other nodes are not read without sign-in'})
}elseif($operatingMode -eq 'router'){
  $layers=@([PSCustomObject]@{role='router';vendor=$brand;model=$model;evidence='Router/gateway by model; any ONT behind it is not read without sign-in'})
}else{
  $layers=@([PSCustomObject]@{role='unknown';vendor='';model='';evidence='ONT/router/Mesh layers not read without sign-in'})
}
if(-not $reachable){ $level='unreachable'; $supportState='unknown' }
elseif($level -eq 'unknown' -and $responses -gt 0 -and $forbidden -eq $responses){ $level='refused'; $supportState='unknown'; $model='طراز غير مؤكد — صفحات التعرّف مرفوضة 403' }
Write-Host ('  عنوان بوابة المودم: '+$(if($gateway){$gateway}else{'غير معروف'}))
if($brand -or $model){ Write-Host ('  مودمك كما تعرفنا عليه: '+$brand+' '+$model) -ForegroundColor Green }
else{ Write-Host '  تعذر التعرف على طراز المودم من هذا الكمبيوتر.' -ForegroundColor Yellow }
Write-Host ('  البرنامج: '+$(if($firmware){$firmware}else{'--'})+' | المزود: '+$(if($provider){$provider}else{'--'})+' | دور الحساب: -- (لا دخول في هذا الفحص)')
Write-Host ('  الطبقات: '+(($layers | ForEach-Object { $_.role }) -join ', ')+' | الحالة: '+$supportState)
if($supportState -eq 'supported-proven'){ Write-Host '  مثبت في نطاق محدود فقط: SSID5 بمسار Wi-Fi Filtering لكل SSID؛ الشمول على الشبكتين والموسع غير مثبت بعد.' -ForegroundColor Yellow }
elseif($supportState -eq 'known-unsupported'){ Write-Host '  معروف، لكن الحظر والتحكم غير مدعومين بعد؛ الخدمات المشتركة تعمل.' -ForegroundColor Yellow }
else{ Write-Host '  غير معروف للحسم؛ لا ندعي دعمه أو عدمه.' -ForegroundColor Yellow }
Write-Host '  نفتح البوابة الآن بالنتيجة الصريحة وخطوتك التالية...'
$payload=@{brand=$brand;model=$model;family=$family;interfaceFamily=$family;gateway=$gateway;supportLevel=$level;supportState=$supportState;firmware=$firmware;provider=$provider;accountRole=$accountRole;operatingMode=$operatingMode;layers=@($layers);reachable=$reachable} | ConvertTo-Json -Depth 4 -Compress
$b64=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($payload)).Replace('+','-').Replace('/','_').TrimEnd('=')
Start-Process ($Portal+'#modemcheck='+$b64)
Write-Host ''
Write-Host '  انتهى الفحص دون طلب أي كلمة مرور. أغلق هذه النافذة متى شئت.'
