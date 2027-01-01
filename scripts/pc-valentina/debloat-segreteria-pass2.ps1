# Passata 2 segreteria: AnyDesk, bloat residuo, tray inutili
param([switch]$WhatIf)
$ErrorActionPreference = 'Continue'
$log = [System.Collections.Generic.List[string]]::new()

function Say([string]$m) { $log.Add($m); Write-Output $m }

# --- AnyDesk ---
$anydeskUninstall = @(
    "${env:ProgramFiles(x86)}\AnyDesk\AnyDesk.exe",
    "${env:ProgramFiles}\AnyDesk\AnyDesk.exe"
)
foreach ($exe in $anydeskUninstall) {
    if (-not (Test-Path -LiteralPath $exe)) { continue }
    if ($WhatIf) { Say "[WhatIf] AnyDesk uninstall: $exe --uninstall"; continue }
    Get-Process -Name 'AnyDesk*' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    $proc = Start-Process -FilePath $exe -ArgumentList '--remove', '--silent' -PassThru -ErrorAction SilentlyContinue
    if ($proc) {
        $proc | Wait-Process -Timeout 45 -ErrorAction SilentlyContinue
        if (-not $proc.HasExited) { $proc | Stop-Process -Force -ErrorAction SilentlyContinue }
    }
    Say "AnyDesk uninstall eseguito: $exe"
}
if (-not $WhatIf) {
    Get-Process -Name 'AnyDesk*' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run',
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue |
        ForEach-Object { $_.PSObject.Properties } |
        Where-Object { $_.Value -match 'AnyDesk' } |
        ForEach-Object {
            Remove-ItemProperty -Path $_.PSParentPath.PSPath -Name $_.Name -Force -ErrorAction SilentlyContinue
            Say "Rimosso Run: $($_.Name)"
        }
    $commonStartup = "${env:ProgramData}\Microsoft\Windows\Start Menu\Programs\Startup"
    Get-ChildItem -LiteralPath $commonStartup -Filter '*AnyDesk*' -ErrorAction SilentlyContinue | Remove-Item -Force
}

# --- Tray / Run segreteria ---
$runRemove = @('ISCT Tray', 'RTHDVCPL', 'RtsCM')
foreach ($name in $runRemove) {
    if ($WhatIf) { Say "[WhatIf] HKLM Run remove $name"; continue }
    Remove-ItemProperty -Path 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' -Name $name -ErrorAction SilentlyContinue
    Say "HKLM Run rimosso (se presente): $name"
}

# --- Task Edge update (Edge non usato) ---
foreach ($t in @('MicrosoftEdgeUpdateTaskMachineCore', 'MicrosoftEdgeUpdateTaskMachineUA')) {
    $task = Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue
    if (-not $task) { continue }
    if ($WhatIf) { Say "[WhatIf] Disable $t"; continue }
    Disable-ScheduledTask -TaskName $t | Out-Null
    Say "Task disabilitato: $t"
}

# --- Altri task kit già spenti in passata 1 (idempotente) ---
foreach ($t in @('MusicProBonusCalcolatrice', 'CervelloneIdleApply', 'MusicProLabComPairOnce', 'MusicProPvs3000SerialEmu')) {
    $task = Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue
    if ($task -and $task.State -ne 'Disabled') {
        if (-not $WhatIf) { Disable-ScheduledTask -TaskName $t | Out-Null }
        Say "Task disabilitato: $t"
    }
}

# --- Appx aggiuntivi ---
$appxRemove = @(
    'Microsoft.Microsoft3DViewer',
    'Microsoft.MixedReality.Portal',
    'Microsoft.Print3D',
    'Microsoft.SkypeApp',
    'Microsoft.People',
    'Microsoft.Messaging',
    'Microsoft.WindowsAlarms',
    'Microsoft.WindowsMaps',
    'Microsoft.ZuneVideo',
    'Microsoft.WindowsSoundRecorder',
    'Microsoft.BingFinance',
    'Microsoft.BingSports',
    'Microsoft.MicrosoftNews',
    'Microsoft.OneConnect',
    'Microsoft.PeopleExperienceHost',
    'Microsoft.PowerAutomateDesktop',
    'Microsoft.OutlookForWindows',
    'MicrosoftTeams',
    'MSTeams'
)
foreach ($pkg in $appxRemove) {
    $installed = Get-AppxPackage -Name $pkg -ErrorAction SilentlyContinue
    if (-not $installed) { continue }
    if ($WhatIf) { Say "[WhatIf] Appx $pkg"; continue }
    Get-AppxPackage -Name $pkg | Remove-AppxPackage -ErrorAction SilentlyContinue
    Say "Appx rimosso: $pkg"
}

# --- Servizi: solo tray Intel Smart Connect (obsoleto su molti HP) -> manuale ---
foreach ($svc in @('ICST_Service', 'iSCTAgent', 'SCPolicySvc')) {
    $s = Get-Service -Name $svc -ErrorAction SilentlyContinue
    if (-not $s) { continue }
    if ($WhatIf) { Say "[WhatIf] Servizio $svc -> Manual"; continue }
    Set-Service -Name $svc -StartupType Manual -ErrorAction SilentlyContinue
    Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue
    Say "Servizio $svc -> Manuale (fermato)"
}

$logPath = 'C:\Users\Public\debloat-pass2-last.txt'
$log | Set-Content -LiteralPath $logPath -Encoding UTF8
Say "Log: $logPath"
Say 'Passata 2 completata.'