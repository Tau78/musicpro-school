# Rinomina account locale in Vale + avatar MusicPro School (richiede amministrazione)
param(
    [string]$OldName = 'Il Cervellone',
    [string]$NewName = 'Vale',
    [string]$DisplayName = 'Vale',
    [string]$AvatarPath = 'C:\Users\Public\MusicPro-School-user.png'
)
$ErrorActionPreference = 'Stop'

function Test-IsAdmin {
    return ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator
    )
}

function Invoke-AdminPass {
    if (Test-IsAdmin) { return }
    $self = $MyInvocation.MyCommand.Path
    if (-not $self) { throw 'Rilancio admin impossibile: path script assente.' }
    Write-Output 'Richiesta UAC (amministratore)...'
    Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$self`"", '-AdminPass' -Verb RunAs -Wait
    exit 0
}

if (-not ($args -contains '-AdminPass')) {
    if (-not (Test-Path -LiteralPath $AvatarPath)) {
        Write-Error "Avatar assente: $AvatarPath"
    }
    Invoke-AdminPass
}

if (-not (Test-Path -LiteralPath $AvatarPath)) {
    Write-Error "Avatar assente: $AvatarPath"
}

$currentName = $OldName
$existingNew = Get-LocalUser -Name $NewName -ErrorAction SilentlyContinue
if ($existingNew) {
    $currentName = $NewName
    Write-Output "Account $NewName gia presente."
} elseif (Get-LocalUser -Name $OldName -ErrorAction SilentlyContinue) {
    Rename-LocalUser -Name $OldName -NewName $NewName
    Write-Output "Account rinominato: $OldName -> $NewName"
    $currentName = $NewName
} else {
    throw "Nessun utente locale '$OldName' o '$NewName'."
}

Set-LocalUser -Name $currentName -FullName $DisplayName
Write-Output "Nome visualizzato: $DisplayName"

$user = Get-LocalUser -Name $currentName
$sid = $user.SID.Value
$regPath = "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AccountPicture\Users\$sid"
if (Test-Path -LiteralPath $regPath) {
    Remove-Item -LiteralPath $regPath -Recurse -Force -ErrorAction SilentlyContinue
}
New-Item -Path $regPath -Force | Out-Null
foreach ($key in @('Image1080', 'Image448', 'Image240', 'Image96', 'Image64', 'Image40', 'Image32')) {
    New-ItemProperty -Path $regPath -Name $key -Value $AvatarPath -PropertyType String -Force | Out-Null
}

$profileDir = $null
$userList = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList'
Get-ChildItem -LiteralPath $userList | ForEach-Object {
    if ((Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue).PSChildName -eq $sid) {
        $profileDir = (Get-ItemProperty -LiteralPath $_.PSPath).ProfileImagePath
    }
}

if ($profileDir -and (Test-Path -LiteralPath $profileDir)) {
    $acctPics = Join-Path $profileDir 'AppData\Roaming\Microsoft\Windows\AccountPictures'
    New-Item -ItemType Directory -Force -Path $acctPics | Out-Null
    Copy-Item -LiteralPath $AvatarPath -Destination (Join-Path $acctPics 'MusicPro-School.png') -Force
}

Write-Output "Avatar impostato: $AvatarPath (SID $sid)"
Write-Output "Cartella profilo (invariata): $profileDir"
Write-Output 'Logout/login per vedere nome Vale e foto su schermata di accesso.'