@echo off
chcp 65001 >nul
title I Ching - El Libro de los Cambios (Servidor Local No-Cache)
cd /d "%~dp0"

echo.
echo  ================================================================
echo     I CHING · El Libro de los Cambios (Version Local No-Cache)
echo  ================================================================
echo.

where python >nul 2>nul
if %errorlevel% equ 0 (
    python "%~dp0server.py"
    goto :end
)

where py >nul 2>nul
if %errorlevel% equ 0 (
    py -3 "%~dp0server.py"
    goto :end
)

echo  [ERROR] No se encontro Python 3 en el sistema.
echo  Instala Python desde https://www.python.org/downloads/ y vuelve a intentar.
pause

:end
