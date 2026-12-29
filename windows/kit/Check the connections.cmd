@echo off
title Record Shop check
set "SHOP=%LOCALAPPDATA%\RecordShop"
set "APP=%SHOP%\app"
if exist "%USERPROFILE%\.crate-digger\app\server.py" set "APP=%USERPROFILE%\.crate-digger\app"
if not exist "%SHOP%\python\python.exe" (
  echo Run "Install Record Shop" first.
  pause
  exit /b 1
)
"%SHOP%\python\python.exe" -c "import sys; sys.path[:0] = [r'%APP%', r'%APP%\lib', r'%SHOP%\lib']; import server; server.main(['--check'])"
pause
