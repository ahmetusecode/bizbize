@echo off
chcp 65001 >nul
title BizBize — Bagimsiz PC Masaustu Uygulamasi
cd /d "%~dp0"

if exist "dist\BizBize-win32-x64\BizBize.exe" (
  start "" "dist\BizBize-win32-x64\BizBize.exe"
  exit /b 0
)

if exist "node_modules\electron\dist\electron.exe" (
  start "" "node_modules\electron\dist\electron.exe" .
  exit /b 0
)

echo.
echo   ⚡ İlk kurulum yapiliyor (Electron masaustu motoru indiriliyor)...
call npm install
start "" "node_modules\electron\dist\electron.exe" .
