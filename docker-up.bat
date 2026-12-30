@echo off
title LUCAS Unified Server
cd /d "%~dp0"
echo Starting single LUCAS unified server on http://127.0.0.1:5173 ...
docker compose up --build -d
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Make sure Docker Desktop is open and running, then try again.
    pause
    exit /b 1
)
echo.
echo [OK] LUCAS Unified Server : http://127.0.0.1:5173
echo [OK] Integrated 3D Earth  : http://127.0.0.1:5173/earth/
docker compose ps
pause
