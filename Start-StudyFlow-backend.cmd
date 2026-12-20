@echo off
title StudyFlow Backend
cd /d "%~dp0"

docker compose up -d
if errorlevel 1 (
    pause
    exit /b 1
)

dotnet run --project backend/StudyApp.Api
pause