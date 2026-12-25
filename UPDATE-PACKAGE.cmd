@echo off
cd /d "%~dp0Source"
where node >nul 2>nul || (echo Node.js 18 or newer is needed: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm install || (pause & exit /b 1))
node tools\package-store.mjs
if errorlevel 1 pause
