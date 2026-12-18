@echo off
setlocal
for /f "tokens=2 delims=:." %%c in ('chcp') do set "paginaAnterior=%%c"
chcp 65001 >nul
if not exist "%~dp0instalador\traer.ps1" (
  echo Este instalador no corre desde dentro del zip.
  echo Haz clic derecho en el zip, elige "Extraer todo", abre la carpeta extraída y dale doble clic a "Instalar nzc-shell.cmd".
  set salida=1
  goto fin
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalador\traer.ps1" %*
set salida=%ERRORLEVEL%
:fin
echo.
pause
if defined paginaAnterior chcp %paginaAnterior% >nul
exit /b %salida%
