@echo off
setlocal
set "config=%LOCALAPPDATA%\Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\PanenDeal\cloud.env"
if not exist "%config%" set "config=%LOCALAPPDATA%\PanenDeal\cloud.env"
if not exist "%config%" (
  echo File cloud.env tidak ditemukan. Jangan membuat file kosong.
  pause
  exit /b 1
)
notepad.exe "%config%"