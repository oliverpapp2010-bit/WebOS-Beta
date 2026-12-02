@echo off
setlocal EnableExtensions
chcp 65001 >nul
title WEBOS - GOOGLE CHROME KIOSK · BUILD 38
set "CHROME="
set "PROFILE_ROOT=%LOCALAPPDATA%\WEBOS\BrowserProfiles"
if not exist "%PROFILE_ROOT%" mkdir "%PROFILE_ROOT%" >nul 2>&1
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined CHROME if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined CHROME if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not defined CHROME for /f "delims=" %%C in ('where chrome.exe 2^>nul') do if not defined CHROME set "CHROME=%%C"
if not defined CHROME (echo HIBA: A kivalasztott bongeszo nem talalhato.& pause& exit /b 2)
call "%~dp0START_WEBOS_LOCAL_SERVER.bat"
if errorlevel 1 (pause& exit /b 3)
set "APP_URL=http://127.0.0.1:18767/WEBOS.html"
start "" "%CHROME%" --user-data-dir="%PROFILE_ROOT%\Chrome" --kiosk "%APP_URL%" --no-first-run --no-default-browser-check
endlocal
exit /b 0
