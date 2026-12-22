@echo off
chcp 65001 >nul
title Build & Craft - Servidor Local
cd /d "%~dp0"

echo ==========================================
echo   Build ^& Craft - Iniciando jogo local
echo ==========================================
echo.

if not exist "package.json" (
  echo [ERRO] Coloque este arquivo JOGAR.bat dentro da pasta do jogo ^(onde esta o package.json^).
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] Instalando arquivos do jogo pela primeira vez... aguarde.
  echo.
  call npm install --legacy-peer-deps --ignore-scripts
  if errorlevel 1 (
    echo.
    echo [ERRO] Nao foi possivel instalar. Mova a pasta do jogo para C:\ e tente novamente.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Arquivos ja instalados! Pulando instalacao...
)

echo.
echo [2/2] Ligando o jogo e abrindo o navegador em http://localhost:3000 ...
echo ^(Mantenha esta janela aberta enquanto joga; feche para encerrar.^)
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
call npm run dev
pause
