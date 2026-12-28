# Avvio Windows: MusicPro School admin a schermo intero (profilo Chrome gia loggato)
param(
    [string]$AdminUrl = 'https://school.musicproeventi.it/admin',
    [int]$LogonDelaySec = 25
)
$ErrorActionPreference = 'Stop'

$chrome = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path -LiteralPath $chrome)) {
    $chrome = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
}
if (-not (Test-Path -LiteralPath $chrome)) { throw 'Chrome non trovato' }

$argsLine = "--start-fullscreen --app=$AdminUrl --no-first-run --disable-session-crashed-bubble"
$prefsPath = Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data\Default\Preferences'

if (Test-Path -LiteralPath $prefsPath) {
    $raw = Get-Content -LiteralPath $prefsPath -Raw -Encoding UTF8
    if ($raw -notmatch 'exit_type') {
        $raw = $raw.TrimEnd().TrimEnd('}')
        if (-not $raw.EndsWith('{') -and -not $raw.EndsWith(',')) { $raw += ',' }
        $raw += "`n  `"exited_cleanly`": true`n}"
    }
    if ($raw -notmatch 'restore_on_startup') {
        $raw = $raw.TrimEnd().TrimEnd('}')
        if (-not $raw.EndsWith('{') -and -not $raw.EndsWith(',')) { $raw += ',' }
        $raw += "`n  `"session`": { `"restore_on_startup`": 1 }`n}"
    }
    Set-Content -LiteralPath $prefsPath -Value $raw -Encoding UTF8
}

$wsh = New-Object -ComObject WScript.Shell
$startup = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup'
$lnkPath = Join-Path $startup 'MusicPro School Admin (avvio).lnk'
$sc = $wsh.CreateShortcut($lnkPath)
$sc.TargetPath = $chrome
$sc.Arguments = $argsLine
$sc.WorkingDirectory = Split-Path $chrome -Parent
$sc.WindowStyle = 3
$sc.Description = 'MusicPro School admin a schermo intero all accesso'
$sc.Save()
Write-Output "Startup folder: $lnkPath"

$taskName = 'MusicProSchoolAdminFullscreen'
$tr = "`"$chrome`" $argsLine"
$ErrorActionPreference = 'Continue'
schtasks.exe /Delete /TN $taskName /F 2>$null | Out-Null
$null = schtasks.exe /Create /TN $taskName /TR $tr /SC ONLOGON /RU $env:USERNAME /IT /RL LIMITED /DELAY 0000:$LogonDelaySec /F 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Output "Task pianificato: $taskName (ritardo ${LogonDelaySec}s dopo login)"
} else {
    Write-Output 'Task ONLOGON non creato (serve sessione interattiva); resta collegamento in Startup.'
}
$ErrorActionPreference = 'Stop'

Write-Output 'Fatto: al prossimo accesso Windows si apre School admin a schermo intero con la sessione Chrome salvata.'