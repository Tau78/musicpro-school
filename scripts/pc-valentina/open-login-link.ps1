param(
    [string]$LoginLinkFile = "$env:TEMP\.login-link.txt",
    [string]$AdminUrl = 'https://school.musicproeventi.it/admin'
)
$ErrorActionPreference = 'Stop'
$chrome = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path -LiteralPath $chrome)) {
    $chrome = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
}
$link = (Get-Content -LiteralPath $LoginLinkFile -Raw).Trim()
Start-Process -FilePath $chrome -ArgumentList @($link, $AdminUrl)
Write-Output 'Chrome avviato con link accesso.'