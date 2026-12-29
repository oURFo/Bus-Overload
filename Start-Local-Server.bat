@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto python
start "" "http://127.0.0.1:8080/"
node serve-local.mjs
pause
goto end
:python
where py >nul 2>&1
if errorlevel 1 goto offline
start "" "http://127.0.0.1:8080/"
py -m http.server 8080 --bind 127.0.0.1 --directory dist
pause
goto end
:offline
echo Node.js or Python not found. Opening offline game.
start "" "%~dp0play.html"
:end
