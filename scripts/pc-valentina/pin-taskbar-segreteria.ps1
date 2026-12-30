# Barra applicazioni: webapp MusicPro School + Scuola Semplice (MUSICPRO-VAL / Vale)
param([switch]$NoExplorerRestart)
$ErrorActionPreference = 'Stop'

$chrome = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path -LiteralPath $chrome)) {
    $chrome = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
}
if (-not (Test-Path -LiteralPath $chrome)) { throw 'Chrome non trovato' }

$links = @(
    @{
        Name = 'MusicPro School.lnk'
        Args = '--app=https://school.musicproeventi.it/admin'
        Desc = 'MusicPro School amministrazione'
    },
    @{
        Name = 'Scuola Semplice.lnk'
        Args = '--app=https://musicproeventi.scuolasemplice.it/login'
        Desc = 'Scuola Semplice gestionale'
    }
)

$wsh = New-Object -ComObject WScript.Shell
$desk = [Environment]::GetFolderPath('Desktop')
$pinned = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
if (-not (Test-Path -LiteralPath $pinned)) {
    New-Item -ItemType Directory -Force -Path $pinned | Out-Null
}

function New-ChromeShortcut {
    param([string]$Path, [string]$Arguments, [string]$Description)
    $sc = $wsh.CreateShortcut($Path)
    $sc.TargetPath = $chrome
    $sc.Arguments = $Arguments
    $sc.IconLocation = "$chrome,0"
    $sc.Description = $Description
    $sc.WorkingDirectory = Split-Path $chrome -Parent
    $sc.Save()
}

function Pin-ToTaskbar {
    param([string]$LnkPath)
    if (-not (Test-Path -LiteralPath $LnkPath)) { return $false }
    $shell = New-Object -ComObject Shell.Application
    $dir = Split-Path -Parent $LnkPath
    $leaf = Split-Path -Leaf $LnkPath
    $item = $shell.Namespace($dir).ParseName($leaf)
    if (-not $item) { return $false }
    $verbs = @($item.Verbs() | ForEach-Object { ($_.Name -replace '&', '').Trim() })
    if ($verbs -contains 'Rimuovi dalla barra delle applicazioni') {
        Write-Output "Gia in barra: $leaf"
        return $true
    }
    $pin = $item.Verbs() | Where-Object { ($_.Name -replace '&', '') -eq 'Aggiungi alla barra delle applicazioni' }
    if (-not $pin) {
        Copy-Item -LiteralPath $LnkPath -Destination (Join-Path $pinned $leaf) -Force
        Write-Output "Pin verb assente, copiato in TaskBar: $leaf"
        return $false
    }
    $pin.DoIt()
    Write-Output "Aggiunto in barra: $leaf"
    return $true
}

foreach ($def in $links) {
    $deskLnk = Join-Path $desk $def.Name
    $barLnk = Join-Path $pinned $def.Name
    New-ChromeShortcut -Path $deskLnk -Arguments $def.Args -Description $def.Desc
    New-ChromeShortcut -Path $barLnk -Arguments $def.Args -Description $def.Desc
    Pin-ToTaskbar -LnkPath $deskLnk | Out-Null
}

if (-not $NoExplorerRestart) {
    $ErrorActionPreference = 'Continue'
    Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Start-Process explorer.exe
    $ErrorActionPreference = 'Stop'
}

Write-Output 'Fatto: MusicPro School + Scuola Semplice (desktop e barra).'