@echo off
setlocal EnableExtensions
chcp 65001 >nul
set "SERVER=%~dp0WEBOS_LOCAL_SERVER.ps1"
set "PREFLIGHT=%~dp0WEBOS_PREFLIGHT.ps1"
set "WEBOS_EXPECTED_ROOT=%~dp0"
set "URL=http://127.0.0.1:18767/api/status"

if not exist "%SERVER%" (
  echo HIBA: Nem talalhato a WEBOS_LOCAL_SERVER.ps1.
  exit /b 1
)
if not exist "%PREFLIGHT%" (
  echo HIBA: Nem talalhato a WEBOS_PREFLIGHT.ps1.
  exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%PREFLIGHT%"
if errorlevel 1 exit /b 1

REM Reuse only the server that belongs to this exact Build 38 package folder.
powershell.exe -NoLogo -NoProfile -Command "$expected=[IO.Path]::GetFullPath($env:WEBOS_EXPECTED_ROOT).TrimEnd('\'); try{$j=Invoke-RestMethod -Uri 'http://127.0.0.1:18767/api/status' -TimeoutSec 1; if($j.app -eq 'WEBOS' -and [int]$j.version -eq 38 -and [IO.Path]::GetFullPath([string]$j.root).TrimEnd('\') -ieq $expected){exit 0}}catch{}; if(Get-NetTCPConnection -State Listen -LocalPort 18767 -ErrorAction SilentlyContinue){exit 4}; exit 1"
if not errorlevel 1 exit /b 0
if errorlevel 4 (
  echo HIBA: A 18767-es portot egy masik vagy regebbi WEBOS-szerver hasznalja.
  echo Zarj be egy korabbi WEBOS-peldanyt, majd inditsd ujra ezt a programot.
  exit /b 4
)

start "" /min powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%SERVER%"

powershell.exe -NoLogo -NoProfile -Command "$expected=[IO.Path]::GetFullPath($env:WEBOS_EXPECTED_ROOT).TrimEnd('\'); $until=(Get-Date).AddSeconds(15); do{try{$j=Invoke-RestMethod -Uri 'http://127.0.0.1:18767/api/status' -TimeoutSec 1; if($j.app -eq 'WEBOS' -and [int]$j.version -eq 38 -and [IO.Path]::GetFullPath([string]$j.root).TrimEnd('\') -ieq $expected){exit 0}; if($j.app){exit 4}}catch{}; Start-Sleep -Milliseconds 250}while((Get-Date) -lt $until); exit 1"
if not errorlevel 1 exit /b 0
if errorlevel 4 (
  echo HIBA: Nem a mostani WEBOS Build 38 szerver valaszol a 18767-es porton.
  echo Valoszinuleg egy korabbi WEBOS-verzio fut a hatterben.
  exit /b 4
)
echo HIBA: A WEBOS helyi szolgaltatas nem indult el a 127.0.0.1:18767 cimen.
echo Ellenorizd a Windows PowerShellt es a port elerhetoseget.
exit /b 2
