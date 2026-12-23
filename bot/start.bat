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

echo.
echo Bot ishga tushmoqda. BU OYNANI YOPMANG - yopilsa bot to'xtaydi.
echo Bot GitHub'dagi yangi versiyani o'zi yuklab oladi.
echo.

:run
rem Yangilanishni bot.py ning o'zi sinab, keyin o'rnatadi. Bu yerda faqat
rem fayl yo'q bo'lsa yoki bot yiqilgan bo'lsa yuklab olinadi.
if not exist "bot.py" call :update
if not exist "config.py" call :update
if not exist "requirements.txt" call :update
"venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
"venv\Scripts\python.exe" bot.py
if "%errorlevel%"=="3" (
    echo.
    echo Yangilanish o'rnatilmoqda...
    goto run
)
echo.
echo Bot to'xtadi. 10 soniyadan keyin qayta ishga tushadi (chiqish uchun oynani yoping)...
timeout /t 10 >nul
call :update
goto run

rem ------------------------------------------------------------
rem  GitHub'dan bot.py, config.py, requirements.txt ning yangi
rem  versiyasini yuklab olish. .env va bot.db ga tegilmaydi.
rem ------------------------------------------------------------
:update
echo Yangilanishlar tekshirilmoqda...
call :fetch bot.py
call :fetch config.py
call :fetch requirements.txt
exit /b 0

:fetch
set "URL=https://raw.githubusercontent.com/sunnatilla2003/hovlikonstruktor/main/bot/%~1?t=%RANDOM%%RANDOM%"
if exist "%~1.new" del /q "%~1.new"
curl.exe -fsSL --max-time 40 "%URL%" -o "%~1.new" 2>nul
if not exist "%~1.new" (
    powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 40 -Uri '%URL%' -OutFile '%~1.new' } catch { }" >nul 2>nul
)
if not exist "%~1.new" (
    echo   %~1: internet yo'q, eski versiya ishlatiladi.
    exit /b 0
)
for %%A in ("%~1.new") do if %%~zA LSS 20 (
    del /q "%~1.new"
    exit /b 0
)
if /i "%~x1"==".py" (
    "venv\Scripts\python.exe" -m py_compile "%~1.new" >nul 2>nul
    if errorlevel 1 (
        echo   %~1: yangi versiyada xato bor, eski versiya qoldirildi.
        del /q "%~1.new"
        exit /b 0
    )
)
fc /b "%~1" "%~1.new" >nul 2>nul
if errorlevel 1 (
    copy /y "%~1" "%~1.bak" >nul 2>nul
    move /y "%~1.new" "%~1" >nul
    echo   %~1: yangilandi.
) else (
    del /q "%~1.new"
)
exit /b 0
