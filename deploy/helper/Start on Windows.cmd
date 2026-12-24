@echo off
setlocal
cd /d "%~dp0"
title Housetune helper
echo.
docker info >nul 2>&1
if errorlevel 1 (
  echo   Docker Desktop is not running. Start it, wait until it says that it is running, and open this again.
  goto end
)
set "TS=%ProgramFiles%\Tailscale\tailscale.exe"
if not exist "%TS%" (
  echo   Tailscale is not on this computer. Get it from tailscale.com, sign in, and open this again.
  goto end
)
set "EARS_ON="
for /f "delims=" %%a in ('call "%TS%" ip -4 2^>nul') do if not defined EARS_ON set "EARS_ON=%%a"
if not defined EARS_ON (
  echo   Tailscale is not connected. Open it, sign in, and open this again.
  goto end
)
if exist key.txt goto start
echo   In Housetune, open Settings, go to "A computer that helps", and press Copy beside the key.
set "KEY="
set /p "KEY=  Then click here with the right mouse button to paste it, and press Enter: "
if not defined KEY goto end
> key.txt echo %KEY%
:start
set /p EARS_KEY=<key.txt
echo   Starting. The first time this downloads about 800 MB, which can take a while.
docker compose up -d --wait
if errorlevel 1 (
  echo.
  echo   It did not start. What stands above says why. If the key was wrong, delete key.txt and open this again.
  goto end
)
echo.
echo   It is running, and starts by itself with Docker Desktop.
echo   Now type this address into Housetune, under "A computer that helps":
echo.
echo       %EARS_ON%
:end
echo.
pause
