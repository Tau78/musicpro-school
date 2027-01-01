$ErrorActionPreference = 'Continue'
Get-Process -Name 'AnyDesk*' -ErrorAction SilentlyContinue | Stop-Process -Force
$uninst = Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' |
    Where-Object { $_.DisplayName -match 'AnyDesk' } |
    Select-Object -First 1
$exe = "${env:ProgramFiles(x86)}\AnyDesk\AnyDesk.exe"
if (Test-Path -LiteralPath $exe) {
    $p = Start-Process -FilePath $exe -ArgumentList '--remove', '--silent' -PassThru
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline -and -not $p.HasExited) { Start-Sleep -Milliseconds 500 }
    if (-not $p.HasExited) { $p | Stop-Process -Force }
}
if ($uninst.QuietUninstallString) {
    cmd.exe /c $uninst.QuietUninstallString
} elseif ($uninst.UninstallString) {
    cmd.exe /c $uninst.UninstallString
}
Remove-ItemProperty -Path 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'AnyDesk' -ErrorAction SilentlyContinue
Remove-Item -LiteralPath "${env:ProgramData}\Microsoft\Windows\Start Menu\Programs\Startup\AnyDesk.lnk" -Force -ErrorAction SilentlyContinue
$left = Test-Path -LiteralPath $exe
Write-Output "AnyDesk.exe ancora presente: $left"