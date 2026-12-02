@echo off
setlocal EnableExtensions
chcp 65001 >nul
title WEBOS - MICROSOFT EDGE KIOSK · BUILD 38
set "EDGE="
set "PROFILE_ROOT=%LOCALAPPDATA%\WEBOS\BrowserProfiles"
if not exist "%PROFILE_ROOT%" mkdir "%PROFILE_ROOT%" >nul 2>&1
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE for /f "delims=" %%E in ('where msedge.exe 2^>nul') do if not defined EDGE set "EDGE=%%E"
if not defined EDGE (echo HIBA: A kivalasztott bongeszo nem talalhato.& pause& exit /b 2)
call "%~dp0START_WEBOS_LOCAL_SERVER.bat"
if errorlevel 1 (pause& exit /b 3)
set "APP_URL=http://127.0.0.1:18767/WEBOS.html"
start "" "%EDGE%" --user-data-dir="%PROFILE_ROOT%\Edge" --kiosk "%APP_URL%" --edge-kiosk-type=fullscreen --no-first-run --no-default-browser-check
endlocal
exit /b 0
