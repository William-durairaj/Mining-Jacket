@echo off
echo ==================================================
echo   AegisMine ESP32 Firmware Upload Script
echo ==================================================
echo.

REM Close Arduino IDE to free COM8
echo [1/4] Closing Arduino IDE to free COM8...
taskkill /IM "Arduino IDE.exe" /F >nul 2>&1
taskkill /IM "arduino-cli.exe" /F >nul 2>&1
taskkill /IM "serial-discovery.exe" /F >nul 2>&1
timeout /t 3 /nobreak >nul
echo       Done.
echo.

REM Set path to arduino-cli
set CLI="C:\Program Files\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"

REM Compile
echo [2/4] Compiling smart_mining_jacket.ino...
%CLI% compile --fqbn esp32:esp32:esp32 "C:\Project\smart_mining_jacket.ino"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Compilation failed! Check for code errors above.
    pause
    exit /b 1
)
echo       Compilation successful.
echo.

REM Upload
echo [3/4] Uploading to ESP32 on COM8...
%CLI% upload --fqbn esp32:esp32:esp32 --port COM8 "C:\Project\smart_mining_jacket.ino"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Upload failed! Make sure ESP32 is plugged in.
    pause
    exit /b 1
)
echo       Upload successful!
echo.

echo [4/4] Done! You can now run: python serial_bridge.py
echo ==================================================
pause
