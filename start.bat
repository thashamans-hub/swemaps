@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel%==0 (
  echo Startar SweMaps med Python...
  start "" http://127.0.0.1:8000/
  py server.py
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  echo Startar SweMaps med Python...
  start "" http://127.0.0.1:8000/
  python server.py
  goto :eof
)

echo Python hittades inte. Oppnar index.html direkt i webblasaren.
echo OBS: Trafikverkets API kan blockeras av CORS nar filen oppnas direkt.
start "" "%~dp0index.html"
pause
