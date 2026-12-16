@echo off
rem Analizador de futsal: doble clic y listo.
rem La primera vez instala uv (que trae Python 3.12 solo) y prepara la carpeta .venv.
chcp 65001 >nul
title Analizador de futsal
cd /d "%~dp0"

set "UV="
where uv >nul 2>nul && set "UV=uv"
if not defined UV if exist "%USERPROFILE%\.local\bin\uv.exe" set "UV=%USERPROFILE%\.local\bin\uv.exe"
if not defined UV (
  echo Primera vez: instalando uv, el que se encarga de Python. Tarda un minuto...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"
  if exist "%USERPROFILE%\.local\bin\uv.exe" set "UV=%USERPROFILE%\.local\bin\uv.exe"
)
if not defined UV (
  echo.
  echo No se pudo instalar uv. Fijate la conexion a internet y volve a abrir este archivo.
  pause
  exit /b 1
)

rem una .venv vieja con otra version de Python (3.13 no sirve para la IA): se rehace
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -c "import sys; sys.exit(0 if (3,10) <= sys.version_info[:2] <= (3,12) else 1)" || (
    echo La carpeta .venv tiene otra version de Python: la rehago con la 3.12.
    rmdir /s /q .venv
  )
)
if not exist ".venv\Scripts\python.exe" (
  echo Preparando Python 3.12 para el Analizador...
  "%UV%" venv .venv --python 3.12 --seed
  if errorlevel 1 (
    echo.
    echo No se pudo preparar Python. Fijate la conexion a internet y volve a abrir este archivo.
    pause
    exit /b 1
  )
)

".venv\Scripts\python.exe" lanzador.py --uv "%UV%"
if errorlevel 1 pause
