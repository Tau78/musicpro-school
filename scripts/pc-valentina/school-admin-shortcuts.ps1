# MusicPro School — scorciatoie Chrome admin per PC segreteria (MUSICPRO-VAL)
$ErrorActionPreference = 'Stop'
$SchoolAdminUrl = 'https://school.musicproeventi.it/admin'
$ShortcutName = 'MusicPro School Admin.lnk'

$chromePaths = @(
    "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chrome = $chromePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) {
    Write-Error 'Chrome non trovato. Installare Google Chrome e ripetere.'
}

$wsh = New-Object -ComObject WScript.Shell

function New-ChromeUrlShortcut {
    param([string]$TargetPath, [string]$Name)
    $dir = Split-Path -Parent $TargetPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $sc = $wsh.CreateShortcut($TargetPath)
    $sc.TargetPath = $chrome
    $sc.Arguments = $SchoolAdminUrl
    $sc.IconLocation = "$chrome,0"
    $sc.Description = 'MusicPro School — accesso amministrazione'
    $sc.WorkingDirectory = Split-Path $chrome -Parent
    $sc.Save()
    Write-Output "Creato: $TargetPath"
}

$desktop = [Environment]::GetFolderPath('Desktop')
New-ChromeUrlShortcut -TargetPath (Join-Path $desktop $ShortcutName) -Name $ShortcutName

# Pin barra applicazioni (stesso .lnk nella cartella TaskBar pinned)
$taskBarDir = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
$taskBarLnk = Join-Path $taskBarDir $ShortcutName
New-ChromeUrlShortcut -TargetPath $taskBarLnk -Name $ShortcutName

# Icona barra: forzare explorer a ricaricare (opzionale)
try {
    $shell = New-Object -ComObject Shell.Application
    $null = $shell.NameSpace($taskBarDir)
} catch { }

Write-Output "URL: $SchoolAdminUrl"
Write-Output 'Fatto: desktop + barra applicazioni.'