@echo off
cd /d "%~dp0"
echo PaperWatch - Node.js 22+ required.
echo Enable unencrypted mobile access on a trusted private network only.
choice /c YN /m "Allow local phone access"
if errorlevel 2 (
 node start.mjs
) else (
 node start.mjs --lan
)
pause
