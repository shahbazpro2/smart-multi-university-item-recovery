@echo off
title Smart Multi-University Item Recovery System - Launcher
color 0A
cls
echo.
echo  ============================================================
echo   SMART MULTI-UNIVERSITY ITEM RECOVERY SYSTEM
echo  ============================================================
echo.
echo  [1/2] Starting Backend Server (Port 5000)...
start "SMUIRS - Backend" cmd /k "cd /d "%~dp0" && echo Backend Starting... && node backend/server.js"
echo       Backend window opened.
echo.
timeout /t 3 /nobreak > nul
echo  [2/2] Starting Frontend Web App (Expo)...
start "SMUIRS - Frontend Web" cmd /k "cd /d "%~dp0frontend" && echo Frontend Starting... && npx expo start --web"
echo       Frontend window opened.
echo.
echo  ============================================================
echo   Both servers are starting up. Please wait ~10 seconds.
echo.
echo   Backend API : http://localhost:5000
echo   Frontend    : http://localhost:8081  (or as shown in Expo)
echo  ============================================================
echo.
echo  This window can be closed. The servers will keep running
echo  in their own windows.
echo.
pause
