@echo off
title StudyFlow Frontend
cd /d "%~dp0frontend"
call npm.cmd run dev -- --open
pause