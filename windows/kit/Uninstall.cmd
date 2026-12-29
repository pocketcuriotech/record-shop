@echo off
title Remove Record Shop
echo This removes the Record Shop app. Your crates and bins stay saved.
pause
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\uninstall.ps1"
pause
