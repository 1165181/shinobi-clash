@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Shinobi Clash - Online Server Console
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
echo Starting Shinobi Clash online server in this window...
echo Keep this window open while playing. Press Ctrl+C to stop the server.
echo.
echo Local URL: http://localhost:3000
echo.
"%NODE_CMD%" server.js
echo.
echo The server has stopped. If it closed immediately, read the error above.
echo If port 3000 is already in use, the server may already be running in another window.
echo.
pause
