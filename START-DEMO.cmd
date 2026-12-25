@echo off
if exist "%~dp0Demo\Open-demo.html" (start "" "%~dp0Demo\Open-demo.html") else (echo The demo is not built yet. Run UPDATE-PACKAGE.cmd first. & pause)
