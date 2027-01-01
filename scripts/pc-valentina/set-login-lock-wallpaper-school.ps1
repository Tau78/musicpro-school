# Stesso sfondo School su blocco schermo + schermata di accesso
param(
    [string]$ImagePath = 'C:\Users\Public\MusicPro-School-wallpaper.jpg',
    [switch]$MachineOnly,
    [switch]$UserOnly
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $ImagePath)) {
    Write-Error "Immagine assente: $ImagePath"
}

$destDir = 'C:\Windows\Web\Screen\MusicProSchool'
$destImg = Join-Path $destDir 'lock-login.jpg'

if (-not $UserOnly) {
    if (-not (Test-Path -LiteralPath $destDir)) {
        New-Item -ItemType Directory -Path $destDir -Force | Out-Null
    }
    Copy-Item -LiteralPath $ImagePath -Destination $destImg -Force
    $pol = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization'
    New-Item -Path $pol -Force | Out-Null
    New-ItemProperty -Path $pol -Name 'LockScreenImage' -Value $destImg -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $pol -Name 'LockScreenImageStatus' -Value 1 -PropertyType DWord -Force | Out-Null
    $sysPol = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System'
    New-Item -Path $sysPol -Force | Out-Null
    New-ItemProperty -Path $sysPol -Name 'DisableLogonBackgroundImage' -Value 0 -PropertyType DWord -Force | Out-Null
    Write-Output "Policy login HKLM: $destImg"
}

if (-not $MachineOnly) {
    $cdm = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'
    if (Test-Path -LiteralPath $cdm) {
        New-ItemProperty -Path $cdm -Name 'RotatingLockScreenEnabled' -Value 0 -PropertyType DWord -Force | Out-Null
        New-ItemProperty -Path $cdm -Name 'LockScreenOverlayEnabled' -Value 0 -PropertyType DWord -Force | Out-Null
    }
    $imgForUser = if (Test-Path -LiteralPath $destImg) { $destImg } else { $ImagePath }
    try {
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        $file = [Windows.Storage.StorageFile]::GetFileFromPathAsync($imgForUser).AsTask().GetAwaiter().GetResult()
        [Windows.System.UserProfile.LockScreen]::SetImageFileAsync($file).AsTask().GetAwaiter().GetResult() | Out-Null
        Write-Output 'LockScreen utente ok'
    } catch {
        Write-Output "LockScreen API: $($_.Exception.Message)"
    }
}

Write-Output 'Fatto login/blocco School.'