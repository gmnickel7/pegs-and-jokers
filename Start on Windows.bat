@echo off
rem Starts the game. It uses a Node.js that is already on this PC if there is one. If not, it
rem fetches the one file it needs into a folder that every game started this way can share.
setlocal
cd /d "%~dp0"
set "SHARED=%LOCALAPPDATA%\BoardGames"
if not exist "%SHARED%" mkdir "%SHARED%"

rem The connector that lets friends in is kept there too.
set "CLOUDFLARED_BIN=%SHARED%\cloudflared.exe"

set "NODE=node"
call :works
if not errorlevel 1 goto run
set "NODE=%ProgramFiles%\nodejs\node.exe"
call :works
if not errorlevel 1 goto run
set "NODE=%SHARED%\node.exe"
call :works
if not errorlevel 1 goto run

echo Getting Node.js, which runs the game. This happens once and takes about 85 MB.
set "CPU=x64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "CPU=arm64"
curl.exe -fsSL -o "%SHARED%\node.part" "https://nodejs.org/dist/v22.24.0/win-%CPU%/node.exe"
if errorlevel 1 goto failed
move /y "%SHARED%\node.part" "%SHARED%\node.exe" >nul

:run
if exist "node_modules\ws" if exist "dist\server\start.js" goto play
rem This is the source code, not the ready-made zip. Installing it also builds it.
call npm ci
if exist "node_modules\ws" if exist "dist\server\start.js" goto play
echo Some files are missing. Download the ready-made zip from the Releases page instead.
pause
exit /b 1

:play
"%NODE%" dist\server\start.js %*
echo.
echo The game has stopped.
pause
exit /b

:failed
if exist "%SHARED%\node.part" del /q "%SHARED%\node.part"
echo Could not download Node.js. Check your connection and try again.
pause
exit /b 1

:works
"%NODE%" -e "process.exit(parseInt(process.versions.node)<22?1:0)" >nul 2>&1
exit /b %errorlevel%
