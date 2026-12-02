@echo off
chcp 65001 >nul
title BizBize — 2 Kisilik Dusuk Pingli PC Ses ve Sohbet
cd /d "%~dp0"
echo.
echo   ⚡ BizBize baslatiliyor...
echo   Pencere kapandiginda sunucuyu durdurmak icin bu siyah ekrani kapatabilirsiniz.
echo.
node src\masaustu\masaustu-baslat.js
pause
