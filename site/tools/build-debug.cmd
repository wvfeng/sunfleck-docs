@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
set "cmakeExe=cmake.exe"
where cmake.exe >nul 2>&1 && goto build
set "vswhere=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%vswhere%" goto missing
for /f "usebackq delims=" %%i in (`"%vswhere%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.CMake.Project -find Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe`) do set "cmakeExe=%%i"
if not exist "%cmakeExe%" goto missing
:build
"%cmakeExe%" --preset vs2026-debug || exit /b 1
"%cmakeExe%" --build --preset vs2026-debug --target documentation
exit /b %errorlevel%
:missing
echo Install CMake or Visual Studio C++ CMake tools. 1>&2
exit /b 1
