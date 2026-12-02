@echo off
setlocal EnableExtensions
chcp 65001 >nul
title WEBOS - AUTOMATIKUS INDÍTÁS · BUILD 38
set "WEBOS_ROOT=%~dp0"
set "EDGE="
set "CHROME="
set "FIREFOX="
set "PROFILE_ROOT=%LOCALAPPDATA%\WEBOS\BrowserProfiles"

if not exist "%PROFILE_ROOT%" mkdir "%PROFILE_ROOT%" >nul 2>&1
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE for /f "delims=" %%E in ('where msedge.exe 2^>nul') do if not defined EDGE set "EDGE=%%E"

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined CHROME if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined CHROME if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not defined CHROME for /f "delims=" %%C in ('where chrome.exe 2^>nul') do if not defined CHROME set "CHROME=%%C"

if exist "%ProgramFiles%\Mozilla Firefox\firefox.exe" set "FIREFOX=%ProgramFiles%\Mozilla Firefox\firefox.exe"
if not defined FIREFOX if exist "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe" set "FIREFOX=%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe"
if not defined FIREFOX for /f "delims=" %%F in ('where firefox.exe 2^>nul') do if not defined FIREFOX set "FIREFOX=%%F"

if not defined EDGE if not defined CHROME if not defined FIREFOX (
  echo HIBA: Nem talalhato Microsoft Edge, Google Chrome vagy Mozilla Firefox.
  pause
  exit /b 2
)

call "%WEBOS_ROOT%START_WEBOS_LOCAL_SERVER.bat"
if errorlevel 1 (pause& exit /b 3)
set "APP_URL=http://127.0.0.1:18767/WEBOS.html"
if defined EDGE (
  start "" "%EDGE%" --user-data-dir="%PROFILE_ROOT%\Edge" --kiosk "%APP_URL%" --edge-kiosk-type=fullscreen --no-first-run --no-default-browser-check
) else if defined CHROME (
  start "" "%CHROME%" --user-data-dir="%PROFILE_ROOT%\Chrome" --kiosk "%APP_URL%" --no-first-run --no-default-browser-check
) else (
  start "" "%FIREFOX%" --profile "%PROFILE_ROOT%\Firefox" --no-remote --kiosk "%APP_URL%"
)
endlocal
exit /b 0
