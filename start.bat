@echo off
cd /d "%~dp0"

echo Projektordner: %~dp0

echo Alte Server beenden (alle Python-Prozesse)...
taskkill /F /IM python.exe >nul 2>&1
timeout /t 2 /nobreak >nul

echo Backend starten...
start "Backend (Port 8000)" /D "%~dp0backend" cmd /k "echo Backend laeuft aus: %~dp0backend && python -m uvicorn main:app --host 127.0.0.1 --port 8000"

echo Frontend starten...
start "Frontend (Port 5500)" /D "%~dp0frontend" cmd /k "echo Frontend liefert aus: %~dp0frontend && python -m http.server 5500"

timeout /t 3 /nobreak >nul
start http://localhost:5500