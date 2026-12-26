@echo off
setlocal
cd /d "%~dp0"
rem One-click entry: start the local server in a minimized window, then open the browser edition.
call "%~dp0play-online.bat"
endlocal
