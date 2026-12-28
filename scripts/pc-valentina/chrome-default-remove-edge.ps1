# Chrome predefinito + rimozione Edge (gen-pc-kit, adattato MUSICPRO-VAL)
param([switch]$EdgeOnly)
$ErrorActionPreference = 'Stop'

if ($EdgeOnly) {
    Get-AppxPackage -AllUsers Microsoft.MicrosoftEdge.Stable -ErrorAction SilentlyContinue | Remove-AppxPackage -AllUsers -ErrorAction SilentlyContinue
    $edgeSetup = Get-ChildItem -Path "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\*\Installer\setup.exe", "$env:ProgramFiles\Microsoft\Edge\Application\*\Installer\setup.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($edgeSetup) {
        Start-Process -FilePath $edgeSetup.FullName -ArgumentList '--uninstall', '--system-level', '--force-uninstall' -Wait -ErrorAction SilentlyContinue
    }
    $upd = 'HKLM:\SOFTWARE\Microsoft\EdgeUpdate'
    New-Item -Path $upd -Force | Out-Null
    New-ItemProperty -Path $upd -Name 'DoNotUpdateToEdgeWithChromium' -PropertyType DWord -Value 1 -Force | Out-Null
    $edgeExe = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    Write-Output "EdgeOnly: msedge.exe presente = $(Test-Path -LiteralPath $edgeExe)"
    exit 0
}

$msi = Get-ChildItem -Path "\\192.168.1.12\Kit-Cervellone\winget\Google Chrome*.msi" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($msi) {
    Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i', "`"$($msi.FullName)`"", '/qn', '/norestart' -Wait
} else {
    winget install --id Google.Chrome --exact --scope machine --accept-package-agreements --accept-source-agreements --disable-interactivity
}

$chrome = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path -LiteralPath $chrome)) {
    $chrome = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
}
if (-not (Test-Path -LiteralPath $chrome)) {
    Write-Error 'Chrome assente dopo install: non rimuovere Edge.'
}

& $chrome --make-default-browser

Start-Sleep -Seconds 2
$progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice' -ErrorAction SilentlyContinue).ProgId
Write-Output "https ProgId: $progId"

# Pin Chrome in taskbar (Start Menu shortcut)
$lnk = "$env:ProgramData\Microsoft\Windows\Start Menu\Programs\Google Chrome.lnk"
if (Test-Path -LiteralPath $lnk) {
    $shell = New-Object -ComObject Shell.Application
    $item = $shell.Namespace((Split-Path -Parent $lnk)).ParseName((Split-Path -Leaf $lnk))
    $verbs = @($item.Verbs() | ForEach-Object { ($_.Name -replace '&', '') })
    if ($verbs -notcontains 'Rimuovi dalla barra delle applicazioni') {
        $pin = $item.Verbs() | Where-Object { ($_.Name -replace '&', '') -eq 'Aggiungi alla barra delle applicazioni' }
        if ($pin) { $pin.DoIt() }
    }
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$scriptSelf = $MyInvocation.MyCommand.Path
if ($isAdmin) {
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File $scriptSelf -EdgeOnly
} elseif ($scriptSelf) {
    Write-Output 'UAC: conferma rimozione Edge (privilegi amministratore)...'
    Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$scriptSelf`"", '-EdgeOnly' -Verb RunAs -Wait
}

$edgeExe = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
Write-Output "Chrome: $(Test-Path -LiteralPath $chrome)"
Write-Output "msedge.exe: $(Test-Path -LiteralPath $edgeExe)"