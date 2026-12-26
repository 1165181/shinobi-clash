@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Shinobi Clash - Online Server Launcher
set "NODE_CMD="
where node >nul 2>nul
if not errorlevel 1 set "NODE_CMD=node"
if not defined NODE_CMD (
  if exist "C:\Users\PC\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" set "NODE_CMD=C:\Users\PC\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
)
if not defined NODE_CMD (
  echo.
  echo Node.js was not found.
  echo Please install Node.js 18 or newer, then run this file again.
  echo.
  pause
  exit /b 1
)
echo.
echo Starting Shinobi Clash online server on port 3000...
echo Keep the minimized "Shinobi Clash Online Server" window open while playing.
echo.
start "Shinobi Clash Online Server" /min "%NODE_CMD%" server.js
ping -n 3 127.0.0.1 >nul
start "" "http://localhost:3000"
echo Opened http://localhost:3000 in your default browser.
echo Friends on the same Wi-Fi: open the LAN URL printed by the server window.
echo If the page still cannot connect, run play-online-direct.bat to see the error output.
echo.
exit /b 0
