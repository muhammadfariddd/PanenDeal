@echo off
setlocal
cd /d "%~dp0"
if not exist "%LOCALAPPDATA%\PanenDeal\cloud.env" if not exist "%LOCALAPPDATA%\Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\PanenDeal\cloud.env" (
  echo Profil cloud belum tersedia pada komputer ini.
  echo Untuk demo lokal, jalankan npm.cmd run dev di folder aplikasi.
  pause
  exit /b 1
)
if not exist "node_modules\next\dist\bin\next" (
  call npm.cmd ci
  if errorlevel 1 goto gagal
)
if not exist ".next\BUILD_ID" (
  call npm.cmd run build
  if errorlevel 1 goto gagal
)
echo Buka http://127.0.0.1:3145 setelah server siap.
echo Biarkan jendela ini terbuka selama pengujian.
call npm.cmd run preview:start
if errorlevel 1 goto gagal
exit /b 0
:gagal
echo Periksa pesan di atas. Bila port 3145 sudah aktif, buka aplikasi yang berjalan.
pause
exit /b 1
