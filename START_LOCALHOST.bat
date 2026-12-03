@echo off
cd /d "%~dp0"
title Pelayan Localhost PWA - Sudah al-Daiyah (Edisi Induk ABM Arab & Usrah BM)
echo ============================================================================
echo   MELANCARKAN WEB-PWA SUDAH AL-DAIYAH (INDUK) PADA http://localhost:8080
echo ============================================================================
echo.

set "PYCMD="
where python >nul 2>&1
if %errorlevel%==0 set "PYCMD=python"
if not defined PYCMD (
    where py >nul 2>&1
    if %errorlevel%==0 set "PYCMD=py"
)

if not defined PYCMD (
    echo [RALAT] Python tidak ditemui pada komputer ini.
    echo Sila pasang Python daripada https://www.python.org/downloads/
    echo dan tandakan "Add Python to PATH" semasa pemasangan.
    echo.
    pause
    exit /b 1
)

echo Memulakan pelayan setempat pada port 8080 ...
echo Pelayar Microsoft Edge akan dibuka secara automatik dalam 2 saat.
echo (Biarkan tetingkap ini terbuka semasa menggunakan aplikasi; tutup untuk henti.)
echo.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & (start msedge http://localhost:8080 2>nul || start "" http://localhost:8080)"
%PYCMD% -m http.server 8080
pause
