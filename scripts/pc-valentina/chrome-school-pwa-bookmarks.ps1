# Bookmarks, PWA/--app, barra, login one-shot da file link (MUSICPRO-VAL)
param(
    [string]$LoginLinkFile = "$env:TEMP\school-login-link.txt",
    [string]$HomeUrl = 'https://school.musicproeventi.it/',
    [string]$AdminUrl = 'https://school.musicproeventi.it/admin',
    [string]$AppName = 'MusicPro School'
)
$ErrorActionPreference = 'Stop'

$chrome = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path -LiteralPath $chrome)) {
    $chrome = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
}
if (-not (Test-Path -LiteralPath $chrome)) { throw 'Chrome non trovato' }

$userData = Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data'
$profile = Join-Path $userData 'Default'
$bookmarksPath = Join-Path $profile 'Bookmarks'
$prefsPath = Join-Path $profile 'Preferences'

# Chiudi Chrome per modificare profilo e link monouso pulito
Get-Process chrome -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

function Import-SchoolBookmarks {
    $htmlPath = Join-Path $env:TEMP 'musicpro-school-bookmarks.html'
    @"
<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>MusicPro School</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><A HREF="$HomeUrl">MusicPro School</A>
    <DT><A HREF="$AdminUrl">Admin School</A>
</DL><p>
"@ | Set-Content -LiteralPath $htmlPath -Encoding UTF8
    $import = Start-Process -FilePath $chrome -ArgumentList "--import-bookmarks=$htmlPath" -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 8
    if (-not $import.HasExited) { Stop-Process -Id $import.Id -Force -ErrorAction SilentlyContinue }
    Write-Output "Preferiti importati da $htmlPath"
}

function Set-ChromePreferences {
    $showBar = '"show_on_all_tabs": true'
    $restore = '"restore_on_startup": 1'
    if (Test-Path -LiteralPath $prefsPath) {
        $raw = Get-Content -LiteralPath $prefsPath -Raw -Encoding UTF8
    } else {
        $raw = '{}'
    }
    if ($raw -notmatch 'bookmark_bar') {
        $raw = $raw.TrimEnd().TrimEnd('}')
        if ($raw -eq '') { $raw = '{' }
        elseif (-not $raw.EndsWith('{')) { $raw += ',' }
        $raw += "`n  `"bookmark_bar`": { $showBar }`n}"
    } elseif ($raw -notmatch 'show_on_all_tabs') {
        $raw = $raw -replace '"bookmark_bar"\s*:\s*\{', "`"bookmark_bar`": { $showBar,"
    }
    if ($raw -notmatch 'restore_on_startup') {
        $raw = $raw.TrimEnd().TrimEnd('}')
        if (-not $raw.EndsWith('{') -and -not $raw.EndsWith(',')) { $raw += ',' }
        $raw += "`n  `"session`": { $restore, `"startup_urls`": [`"$AdminUrl`"] }`n}"
    }
    Set-Content -LiteralPath $prefsPath -Value $raw -Encoding UTF8
    Write-Output 'Preferences: barra preferiti + ripristino sessione'
}

function Install-SchoolWebApp {
    # Prova install PWA ufficiale (serve manifest sul sito)
    $proc = Start-Process -FilePath $chrome -ArgumentList "--install-app=$AdminUrl" -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 12
    if (-not $proc.HasExited) {
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        Write-Output 'install-app: timeout (probabile assenza manifest PWA sul sito).'
    } else {
        Write-Output "install-app exit: $($proc.ExitCode)"
    }

    $webAppsRoot = Join-Path $profile 'Web Applications'
    $manifestDirs = @()
    if (Test-Path -LiteralPath $webAppsRoot) {
        $manifestDirs = Get-ChildItem -LiteralPath $webAppsRoot -Directory -ErrorAction SilentlyContinue
    }

    $shortcutPinned = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
    $pinnedName = "$AppName.lnk"

    if ($manifestDirs.Count -gt 0) {
        $latest = $manifestDirs | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        $appLinks = Get-ChildItem -LiteralPath $latest.FullName -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue
        $appLnk = $appLinks | Select-Object -First 1
        if ($appLnk) {
            Copy-Item -LiteralPath $appLnk.FullName -Destination (Join-Path $shortcutPinned $pinnedName) -Force
            Write-Output "PWA Chrome installata, pin: $pinnedName"
            return
        }
    }

    # Fallback finestra app (--app) + pin barra
    $wsh = New-Object -ComObject WScript.Shell
    $desk = [Environment]::GetFolderPath('Desktop')
    $lnkPath = Join-Path $desk "$AppName.lnk"
    $sc = $wsh.CreateShortcut($lnkPath)
    $sc.TargetPath = $chrome
    $sc.Arguments = "--app=$AdminUrl"
    $sc.IconLocation = "$chrome,0"
    $sc.Description = 'MusicPro School amministrazione'
    $sc.Save()
    Copy-Item -LiteralPath $lnkPath -Destination (Join-Path $shortcutPinned $pinnedName) -Force
    Write-Output "Modalita app Chrome (--app), pin barra: $pinnedName"
}

function Open-LoginLinkInteractive {
    param([string]$Url)
    if (-not (Test-Path -LiteralPath $LoginLinkFile)) {
        Write-Output "Nessun file login link: $LoginLinkFile"
        return
    }
    $link = (Get-Content -LiteralPath $LoginLinkFile -Raw).Trim()
    if (-not $link) { return }

    $taskName = 'MusicProSchoolBootstrapLogin'
    $tr = "`"$chrome`" `"$link`""
    $ErrorActionPreference = 'Continue'
    schtasks.exe /Delete /TN $taskName /F 2>$null | Out-Null
    $create = schtasks.exe /Create /TN $taskName /TR $tr /SC ONCE /ST 23:59 /SD 01/01/2099 /RU $env:USERNAME /IT /RL LIMITED /F 2>&1
    if ($LASTEXITCODE -ne 0) {
        Start-Process -FilePath $chrome -ArgumentList $link, $AdminUrl
        Write-Output "schtasks non IT ($create); avviato Start-Process diretto."
        $ErrorActionPreference = 'Stop'
        return
    }
    schtasks.exe /Run /TN $taskName | Out-Null
    Start-Sleep -Seconds 2
    schtasks.exe /Delete /TN $taskName /F 2>$null | Out-Null
    $ErrorActionPreference = 'Stop'
    Write-Output 'Chrome avviato con link di accesso (sessione sul profilo locale).'
}

Import-SchoolBookmarks
Set-ChromePreferences
Install-SchoolWebApp
Open-LoginLinkInteractive

Write-Output 'Completato.'