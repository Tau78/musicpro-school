@echo off
set SID=S-1-5-21-2278750156-3590508981-1483243222-1004
set IMG=C:\Users\Public\MusicPro-School-user-448.jpg
if not exist "%IMG%" set IMG=C:\Users\Public\MusicPro-School-user.png
set KEY=HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\AccountPicture\Users\%SID%
reg delete "%KEY%" /f 2>nul
reg add "%KEY%" /f 1>nul
reg add "%KEY%" /v Image1080 /t REG_SZ /d "%IMG%" /f
reg add "%KEY%" /v Image448 /t REG_SZ /d "%IMG%" /f
reg add "%KEY%" /v Image240 /t REG_SZ /d "%IMG%" /f
reg add "%KEY%" /v Image96 /t REG_SZ /d "%IMG%" /f
reg add "%KEY%" /v Image64 /t REG_SZ /d "%IMG%" /f
reg add "%KEY%" /v Image40 /t REG_SZ /d "%IMG%" /f
reg add "%KEY%" /v Image32 /t REG_SZ /d "%IMG%" /f
echo avatar_ok