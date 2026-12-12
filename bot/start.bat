@echo off
chcp 65001 >nul
title Hovli 3D Bot
cd /d "%~dp0"

echo ==========================================
echo   Hovli 3D Telegram bot ishga tushirilmoqda
echo ==========================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo [XATO] Python topilmadi.
    echo python.org sahifasi ochiladi. Python ni o'rnating va
    echo o'rnatishda "Add python.exe to PATH" belgisini qo'ying.
    echo Keyin shu start.bat faylini qayta ishga tushiring.
    start https://www.python.org/downloads/
    pause
    exit /b 1
)

if not exist ".env" (
    echo [XATO] .env fayli topilmadi. Uni shu papkaga qo'ying.
    pause
    exit /b 1
)

if not exist "venv\Scripts\python.exe" (
    echo Birinchi ishga tushirish: kutubxonalar o'rnatilmoqda...
    python -m venv venv
    if errorlevel 1 (
        echo [XATO] venv yaratib bo'lmadi.
        pause
        exit /b 1
    )
)

"venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 (
    echo [XATO] Kutubxonalarni o'rnatib bo'lmadi. Internetni tekshiring.
    pause
    exit /b 1
)

echo.
echo Bot ishga tushdi. BU OYNANI YOPMANG - yopilsa bot to'xtaydi.
echo.

:run
"venv\Scripts\python.exe" bot.py
echo.
echo Bot to'xtadi. 10 soniyadan keyin qayta ishga tushadi (chiqish uchun oynani yoping)...
timeout /t 10 >nul
goto run
