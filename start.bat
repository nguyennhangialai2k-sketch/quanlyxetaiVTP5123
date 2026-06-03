@echo off
chcp 65001 >nul 2>&1
title GPS Proxy Server - Quan ly xe tai NHANN

echo.
echo ============================================================
echo      GPS PROXY SERVER - QUAN LY XE TAI NHANN
echo ============================================================
echo.

:: Kiem tra Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [LOI] Chua cai Node.js!
    echo.
    echo Tai Node.js tai: https://nodejs.org/
    echo Chon phien ban LTS, cai dat xong chay lai file nay.
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
echo [OK] Node.js %NODE_VER% san sang
echo [..] Khoi dong proxy server tren cong 3001...
echo.
echo Giu cua so nay mo khi dang su dung he thong!
echo De TAT proxy: Nhan Ctrl+C hoac dong cua so nay.
echo.
echo ------------------------------------------------------------

:: Chay proxy
node "%~dp0proxy.js"

echo.
echo Proxy da dung. Nhan phim bat ky de thoat...
pause >nul
