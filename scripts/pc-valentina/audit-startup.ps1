# Inventario avvio (segreteria MUSICPRO-VAL)
$ErrorActionPreference = 'Continue'
Write-Output '=== Startup (WMI) ==='
Get-CimInstance Win32_StartupCommand |
    Select-Object Name, Location, Command |
    Format-Table -Wrap

Write-Output '=== Startup folder ==='
$startup = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup'
Get-ChildItem -LiteralPath $startup -ErrorAction SilentlyContinue | Select-Object Name

Write-Output '=== Scheduled tasks (root, non-Disabled) ==='
Get-ScheduledTask |
    Where-Object { $_.TaskPath -eq '\' -and $_.State -ne 'Disabled' } |
    Select-Object TaskName, State |
    Sort-Object TaskName |
    Format-Table -AutoSize

Write-Output '=== Run / RunOnce HKCU ==='
Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue
Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce' -ErrorAction SilentlyContinue

Write-Output '=== Run HKLM ==='
Get-ItemProperty -Path 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue