@echo off
setlocal EnableExtensions
chcp 65001 >nul
title WEBOS - MOZILLA FIREFOX KIOSK · BUILD 38
set "FIREFOX="
set "PROFILE_ROOT=%LOCALAPPDATA%\WEBOS\BrowserProfiles"
if not exist "%PROFILE_ROOT%" mkdir "%PROFILE_ROOT%" >nul 2>&1
if exist "%ProgramFiles%\Mozilla Firefox\firefox.exe" set "FIREFOX=%ProgramFiles%\Mozilla Firefox\firefox.exe"
if not defined FIREFOX if exist "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe" set "FIREFOX=%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe"
if not defined FIREFOX for /f "delims=" %%F in ('where firefox.exe 2^>nul') do if not defined FIREFOX set "FIREFOX=%%F"
if not defined FIREFOX (echo HIBA: A kivalasztott bongeszo nem talalhato.& pause& exit /b 2)
call "%~dp0START_WEBOS_LOCAL_SERVER.bat"
if errorlevel 1 (pause& exit /b 3)
set "APP_URL=http://127.0.0.1:18767/WEBOS.html"
start "" "%FIREFOX%" --profile "%PROFILE_ROOT%\Firefox" --no-remote --kiosk "%APP_URL%"
endlocal
exit /b 0
