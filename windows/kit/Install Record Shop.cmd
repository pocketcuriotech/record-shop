@echo off
title Record Shop
if not exist "%~dp0files\install.ps1" (
  echo Please unzip the whole folder first: right-click the zip and choose Extract All.
  echo Then open the new folder and run this again.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\install.ps1"
if errorlevel 1 pause
