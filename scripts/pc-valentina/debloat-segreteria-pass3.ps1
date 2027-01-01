# Passata 3 segreteria: Win11 assistant, Copilot, Adobe, stisvc, Appx consumer
param([switch]$WhatIf)
$ErrorActionPreference = 'Continue'
$log = [System.Collections.Generic.List[string]]::new()

function Say([string]$m) { $log.Add($m); Write-Output $m }

function Invoke-QuietUninstall {
    param([string]$DisplayNamePattern)
    $roots = @(
        'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
    )
    $apps = foreach ($root in $roots) {
        Get-ItemProperty $root -ErrorAction SilentlyContinue |
            Where-Object { $_.DisplayName -and $_.DisplayName -match $DisplayNamePattern }
    }
    foreach ($app in $apps) {
        $name = $app.DisplayName
        $cmd = $app.QuietUninstallString
        if (-not $cmd) { $cmd = $app.UninstallString }
        if (-not $cmd) { Say "Nessun uninstall per: $name"; continue }
        if ($WhatIf) { Say "[WhatIf] Disinstalla: $name -> $cmd"; continue }
        Say "Disinstallazione: $name"
        if ($cmd -match '^(?:"([^"]+)"|([^\s]+))\s*(.*)$') {
            $exe = if ($Matches[1]) { $Matches[1] } else { $Matches[2] }
            $args = $Matches[3]
            if ($args -notmatch '/quiet|/qn|/s') {
                if ($exe -match 'msiexec') { $args = "/X$($app.PSChildName) /qn /norestart $args" }
                elseif ($exe -match 'Setup\.exe$') { $args = "/s /v`"/qn`" $args" }
            }
            $p = Start-Process -FilePath $exe -ArgumentList $args -PassThru -Wait -ErrorAction SilentlyContinue
            Say "  exit: $($p.ExitCode)"
        } else {
            Start-Process cmd.exe -ArgumentList '/c', $cmd -Wait -ErrorAction SilentlyContinue | Out-Null
        }
    }
}

# --- Processi Adobe (prima della rimozione) ---
if (-not $WhatIf) {
    Get-Process -Name 'AcroRd32','Acrobat','AdobeARM','AdobeCollabSync','AGMService','AGSService','CoreSync','armsvc' -ErrorAction SilentlyContinue |
        Stop-Process -Force -ErrorAction SilentlyContinue
}

# --- Programmi Win32 ---
Invoke-QuietUninstall -DisplayNamePattern 'Assistente.*installazione.*Windows\s*11|Windows\s*11\s*Installation\s*Assistant'
# Adobe: MSI /qn (l'uninstaller GUI via SSH spesso si blocca)
$adobeGuids = @(
    '{AC76BA86-1040-1033-7760-BC15014EA700}',
    '{AC76BA86-0804-1033-1959-018244601203}'
)
foreach ($guid in $adobeGuids) {
    $exists = @(
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$guid",
        "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\$guid"
    ) | Where-Object { Test-Path -LiteralPath $_ }
    if (-not $exists) { continue }
    if ($WhatIf) { Say "[WhatIf] msiexec /X$guid /qn"; continue }
    Get-Process 'msiexec' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    $p = Start-Process msiexec.exe -ArgumentList "/X$guid", '/qn', '/norestart' -PassThru -Wait
    Say "Adobe MSI $guid exit: $($p.ExitCode)"
}

$win11Exe = @(
    "${env:ProgramFiles}\WindowsInstallationAssistant\Windows11InstallationAssistant.exe",
    "${env:ProgramFiles(x86)}\WindowsInstallationAssistant\Windows11InstallationAssistant.exe"
)
foreach ($exe in $win11Exe) {
    if (-not (Test-Path -LiteralPath $exe)) { continue }
    if ($WhatIf) { Say "[WhatIf] Win11 assistant: $exe /uninstall /quiet"; continue }
    Start-Process -FilePath $exe -ArgumentList '/uninstall', '/quiet' -Wait -ErrorAction SilentlyContinue
    Say "Win11 Installation Assistant: $exe"
}

# --- Run / task Adobe ---
foreach ($runPath in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run')) {
    Get-ItemProperty $runPath -ErrorAction SilentlyContinue | ForEach-Object {
        $_.PSObject.Properties | Where-Object { $_.Value -match 'Adobe|Acrobat' } | ForEach-Object {
            if ($WhatIf) { Say "[WhatIf] Run remove $($_.Name)"; return }
            Remove-ItemProperty -Path $runPath -Name $_.Name -Force -ErrorAction SilentlyContinue
            Say "Run rimosso: $($_.Name)"
        }
    }
}

Get-ScheduledTask -ErrorAction SilentlyContinue |
    Where-Object { $_.TaskName -match 'Adobe|Acrobat' -or $_.TaskPath -match 'Adobe' } |
    ForEach-Object {
        if ($WhatIf) { Say "[WhatIf] Disable task $($_.TaskPath)$($_.TaskName)"; return }
        Disable-ScheduledTask -InputObject $_ -ErrorAction SilentlyContinue | Out-Null
        Say "Task disabilitato: $($_.TaskName)"
    }

# --- stisvc (scanner WIA) ---
$stisvc = Get-Service -Name 'stisvc' -ErrorAction SilentlyContinue
if ($stisvc) {
    if ($WhatIf) { Say '[WhatIf] stisvc -> Disabled' }
    else {
        Stop-Service -Name 'stisvc' -Force -ErrorAction SilentlyContinue
        Set-Service -Name 'stisvc' -StartupType Disabled -ErrorAction SilentlyContinue
        Say 'Servizio stisvc -> Disabilitato'
    }
}

# --- Appx (utente corrente + provvisionati) ---
$appxRemove = @(
    'Microsoft.Copilot',
    'Microsoft.WindowsCopilot',
    'Microsoft.BingSearch',
    'Microsoft.MixedReality.Portal',
    'Microsoft.Windows.DevHome',
    'Microsoft.DevHome',
    'Microsoft.MicrosoftWallet',
    'Microsoft.Wallet',
    'Microsoft.GamingApp',
    'Microsoft.XboxGamingOverlay',
    'Microsoft.XboxGameCallableUI',
    'Microsoft.XboxApp',
    'Microsoft.XboxIdentityProvider',
    'Microsoft.XboxSpeechToTextOverlay',
    'Microsoft.Xbox.TCUI',
    'Microsoft.XboxGameOverlay',
    'Microsoft.Office.OneNote',
    'Microsoft.WindowsFeedbackHub'
)

foreach ($pkg in $appxRemove) {
    $installed = Get-AppxPackage -Name $pkg -ErrorAction SilentlyContinue
    if (-not $installed) { continue }
    if ($WhatIf) { Say "[WhatIf] Appx $pkg"; continue }
    Get-AppxPackage -Name $pkg | Remove-AppxPackage -ErrorAction SilentlyContinue
    Say "Appx rimosso: $pkg"
}

if (-not $WhatIf) {
    $online = Get-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue
    foreach ($pkg in $appxRemove) {
        $prov = $online | Where-Object { $_.DisplayName -eq $pkg }
        foreach ($p in $prov) {
            Remove-AppxProvisionedPackage -Online -PackageName $p.PackageName -ErrorAction SilentlyContinue | Out-Null
            Say "Appx provisioned rimosso: $($p.DisplayName)"
        }
    }
}

# Pulizia cartelle Adobe residue (solo se vuote o note)
$adobeLinger = @(
    "${env:ProgramFiles}\Adobe\Acrobat DC",
    "${env:ProgramFiles(x86)}\Adobe\Acrobat Reader DC",
    "${env:ProgramFiles(x86)}\Common Files\Adobe\ARM"
)
foreach ($dir in $adobeLinger) {
    if (-not (Test-Path -LiteralPath $dir)) { continue }
    Say "Residuo cartella (verifica manuale se serve): $dir"
}

$logPath = 'C:\Users\Public\debloat-pass3-last.txt'
$log | Set-Content -LiteralPath $logPath -Encoding UTF8
Say "Log: $logPath"
Say 'Passata 3 completata.'