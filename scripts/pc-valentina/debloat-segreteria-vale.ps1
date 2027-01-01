# Debloat posto segreteria MUSICPRO-VAL — disabilita kit animatore, tiene School + Chrome + Drive
param([switch]$WhatIf)
$ErrorActionPreference = 'Continue'

$tasksDisable = @(
    'MusicProBonusCalcolatrice',
    'MusicProLabComPairOnce',
    'MusicProPvs3000SerialEmu',
    'CervelloneIdleApply'
    # Bench: sync Drive resta (CervelloneDriveSync / Elevato) finche serve G: su segreteria
)

$taskbarRemove = @(
    'Il Cervellone 4.lnk',
    'Editor Manches Personalizzate.lnk',
    'MusicPro School Admin.lnk'
)

$startupRemove = @(
    # tiene MusicPro School Admin (avvio).lnk
)

# Adobe tray sync (spesso inutile in segreteria)
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Adobe Acrobat Synchronizer' -ErrorAction SilentlyContinue

foreach ($t in $tasksDisable) {
    $task = Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue
    if (-not $task) {
        Write-Output "Task assente: $t"
        continue
    }
    if ($WhatIf) {
        Write-Output "[WhatIf] Disable-ScheduledTask $t (stato $($task.State))"
        continue
    }
    if ($task.State -ne 'Disabled') {
        Disable-ScheduledTask -TaskName $t | Out-Null
        Write-Output "Disabilitato task: $t"
    } else {
        Write-Output "Gia disabilitato: $t"
    }
}

$pinned = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
foreach ($lnk in $taskbarRemove) {
    $path = Join-Path $pinned $lnk
    if (Test-Path -LiteralPath $path) {
        if ($WhatIf) {
            Write-Output "[WhatIf] Rimuovi barra: $lnk"
        } else {
            Remove-Item -LiteralPath $path -Force
            Write-Output "Rimosso da barra: $lnk"
        }
    }
}

# App consumer Windows (non tocca WebView2)
$appxRemove = @(
    'Microsoft.XboxGamingOverlay',
    'Microsoft.XboxGameCallableUI',
    'Microsoft.XboxApp',
    'Microsoft.ZuneMusic',
    'Microsoft.ZuneVideo',
    'Microsoft.GetHelp',
    'Microsoft.Getstarted',
    'Microsoft.MicrosoftOfficeHub',
    'Microsoft.MicrosoftSolitaireCollection',
    'Microsoft.WindowsFeedbackHub',
    'Microsoft.YourPhone',
    'Microsoft.Copilot',
    'Microsoft.BingNews',
    'Microsoft.BingWeather',
    'Microsoft.Todos',
    'Clipchamp.Clipchamp'
)

foreach ($pkg in $appxRemove) {
    $installed = Get-AppxPackage -Name $pkg -ErrorAction SilentlyContinue
    if (-not $installed) { continue }
    if ($WhatIf) {
        Write-Output "[WhatIf] Remove-AppxPackage $pkg"
        continue
    }
    Get-AppxPackage -Name $pkg | Remove-AppxPackage -ErrorAction SilentlyContinue
    Write-Output "Appx rimosso: $pkg"
}

# Telemetria / suggerimenti (segreteria)
$regTweaks = @(
    @{ Path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SystemPaneSuggestionsEnabled'; Value = 0 },
    @{ Path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-338388Enabled'; Value = 0 },
    @{ Path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; Name = 'SubscribedContent-310093Enabled'; Value = 0 },
    @{ Path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; Name = 'Start_TrackDocs'; Value = 0 }
)

foreach ($r in $regTweaks) {
    if (-not (Test-Path -LiteralPath $r.Path)) {
        New-Item -Path $r.Path -Force | Out-Null
    }
    if ($WhatIf) {
        Write-Output "[WhatIf] Registry $($r.Path) $($r.Name)=$($r.Value)"
        continue
    }
    New-ItemProperty -LiteralPath $r.Path -Name $r.Name -Value $r.Value -PropertyType DWord -Force | Out-Null
}

if (-not $WhatIf) {
    Get-Process -Name 'Il Cervellone*', 'BonusCalcolatrice*' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    $ErrorActionPreference = 'Continue'
    Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Start-Process explorer.exe
}

Write-Output 'Debloat segreteria completato.'
Write-Output 'Tenuto: Chrome, Drive, MusicPro School (avvio + barra), CervelloneDriveSync (G:).'
Write-Output 'Disabilitato: Pulsantiere overlay, idle Cervellone, coppia lab/serial emulator.'