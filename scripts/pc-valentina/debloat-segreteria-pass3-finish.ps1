# Completa passata 3 se la disinstalla Adobe si blocca (MSI /qn + Appx + stisvc)
$ErrorActionPreference = 'Continue'
$log = [System.Collections.Generic.List[string]]::new()
function Say([string]$m) { $log.Add($m); Write-Output $m }

Get-Process 'AcroRd32','Acrobat','AdobeARM','AdobeCollabSync','AGMService','armsvc' -ErrorAction SilentlyContinue |
    Stop-Process -Force -ErrorAction SilentlyContinue
Get-Process 'msiexec' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3

$msis = @(
    '{AC76BA86-1040-1033-7760-BC15014EA700}', # Adobe Acrobat (64-bit)
    '{AC76BA86-0804-1033-1959-018244601203}'  # Adobe Refresh Manager
)
foreach ($guid in $msis) {
    $key = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$guid"
    if (-not (Test-Path -LiteralPath $key)) { Say "Gia assente: $guid"; continue }
    Say "MSI /qn $guid"
    $p = Start-Process msiexec.exe -ArgumentList "/X$guid", '/qn', '/norestart' -PassThru -Wait
    Say "  exit: $($p.ExitCode)"
}

Get-ScheduledTask -ErrorAction SilentlyContinue |
    Where-Object { $_.TaskName -match 'Adobe|Acrobat' } |
    ForEach-Object {
        Disable-ScheduledTask -InputObject $_ -ErrorAction SilentlyContinue | Out-Null
        Say "Task disabilitato: $($_.TaskName)"
    }

$stisvc = Get-Service -Name 'stisvc' -ErrorAction SilentlyContinue
if ($stisvc) {
    Stop-Service -Name 'stisvc' -Force -ErrorAction SilentlyContinue
    Set-Service -Name 'stisvc' -StartupType Disabled -ErrorAction SilentlyContinue
    Say 'stisvc -> Disabled'
}

$appxRemove = @(
    'Microsoft.Copilot','Microsoft.WindowsCopilot','Microsoft.BingSearch','Microsoft.MixedReality.Portal',
    'Microsoft.Windows.DevHome','Microsoft.DevHome','Microsoft.MicrosoftWallet','Microsoft.Wallet',
    'Microsoft.GamingApp','Microsoft.XboxGamingOverlay','Microsoft.XboxGameCallableUI','Microsoft.XboxApp',
    'Microsoft.XboxIdentityProvider','Microsoft.XboxSpeechToTextOverlay','Microsoft.Xbox.TCUI',
    'Microsoft.XboxGameOverlay','Microsoft.Office.OneNote'
)
foreach ($pkg in $appxRemove) {
    $installed = Get-AppxPackage -Name $pkg -ErrorAction SilentlyContinue
    if (-not $installed) { continue }
    Get-AppxPackage -Name $pkg | Remove-AppxPackage -ErrorAction SilentlyContinue
    Say "Appx: $pkg"
}
$online = Get-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue
foreach ($pkg in $appxRemove) {
    $online | Where-Object DisplayName -eq $pkg | ForEach-Object {
        Remove-AppxProvisionedPackage -Online -PackageName $_.PackageName -ErrorAction SilentlyContinue | Out-Null
        Say "Provisioned: $pkg"
    }
}

$logPath = 'C:\Users\Public\debloat-pass3-last.txt'
$log | Set-Content -LiteralPath $logPath -Encoding UTF8
Say "Log: $logPath"