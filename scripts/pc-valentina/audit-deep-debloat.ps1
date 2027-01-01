# Inventario esteso: programmi, Appx, servizi manuali, avvio
$ErrorActionPreference = 'Continue'
$report = @()

$report += '=== Programmi installati (non Microsoft core) ==='
Get-ItemProperty HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*,
    HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\* -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName } |
    Select-Object DisplayName, DisplayVersion, Publisher |
    Sort-Object DisplayName |
    Format-Table -AutoSize | Out-String | ForEach-Object { $report += $_ }

$report += '=== Appx (utente corrente) ==='
Get-AppxPackage |
    Where-Object { $_.Name -notmatch 'Microsoft.Windows.(Store|Calculator|Photos|Paint|Notepad|Terminal|ScreenSketch|Camera|SoundRecorder|Alarms|Maps|Store|SecHealth|Parental|Shell)' } |
    Select-Object Name, PackageFullName |
    Sort-Object Name |
    Format-Table -AutoSize | Out-String | ForEach-Object { $report += $_ }

$report += '=== Servizi: avvio automatico (non Microsoft / non critici) ==='
Get-CimInstance Win32_Service |
    Where-Object { $_.StartMode -eq 'Auto' -and $_.State -eq 'Running' } |
    Where-Object { $_.Name -notmatch '^(RpcSs|DcomLaunch|EventLog|PlugPlay|Power|Themes|Audio|StateRepository|CoreMessaging|Broker|Dhcp|Dnscache|gpsvc|LSM|nsi|SamSs|SystemEventsBroker|TimeBroker|UserManager|ProfSvc|Schedule|Winmgmt|Wcmsvc|WlanSvc|SecurityHealthService|wuauserv|WinDefend|WdNisSvc|Sense|cbdhsvc|FontCache|DispBroker|ShellHWDetection|StorSvc|TrkWks|DeviceAssociation|hidserv|lmhosts|RasMan|Spooler|bthserv|camsvc|CDPSvc|CDPUserSvc|BthAvctpSvc|UsoSvc|WpnService|TokenBroker|Appinfo|mpssvc)$' } |
    Select-Object Name, DisplayName, StartMode, State |
    Sort-Object Name |
    Format-Table -Wrap | Out-String | ForEach-Object { $report += $_ }

$report += '=== Startup ==='
Get-CimInstance Win32_StartupCommand |
    Select-Object Name, Location, Command |
    Format-Table -Wrap | Out-String | ForEach-Object { $report += $_ }

$report += '=== Scheduled tasks (root, Enabled/Ready/Running) ==='
Get-ScheduledTask |
    Where-Object { $_.TaskPath -eq '\' -and $_.State -ne 'Disabled' } |
    Select-Object TaskName, State |
    Sort-Object TaskName |
    Format-Table | Out-String | ForEach-Object { $report += $_ }

$out = 'C:\Users\Public\audit-deep-debloat-last.txt'
$report -join "`n" | Set-Content -LiteralPath $out -Encoding UTF8
Write-Output $out