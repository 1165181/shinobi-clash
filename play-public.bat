@echo off
setlocal
cd /d "%~dp0"
title Shinobi Clash - Public Tunnel

rem Start the local game server (and open the local page) using the tested launcher.
call "%~dp0play-online.bat"

set "NODE_CMD="
where node >nul 2>nul
if not errorlevel 1 set "NODE_CMD=node"
if not defined NODE_CMD (
  if exist "C:\Users\PC\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" set "NODE_CMD=C:\Users\PC\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
)
if not defined NODE_CMD (
  echo Node.js was not found. Please install Node.js 18 or newer.
  pause
  exit /b 1
)

echo.
echo Starting temporary public HTTPS tunnel...
echo Keep this window open. The public URL will appear below and is also saved to tools\tunnel-url.txt.
echo Press Ctrl+C to close the tunnel.
echo.
"%NODE_CMD%" "%~dp0tools\public-tunnel.js"
echo.
echo Public tunnel stopped. The local game is still available at http://localhost:3000
pause
