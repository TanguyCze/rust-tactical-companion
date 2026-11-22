@echo off
title Rust Tactical Companion - Electron Desktop & Click-Through Overlay
set "PATH=%PATH%;C:\Program Files\nodejs"
set "DESKTOP_DIR=%~dp0desktop"

if not exist "%DESKTOP_DIR%\node_modules\electron\dist\electron.exe" (
  echo ============================================================================
  echo   First-time setup: Installing Electron desktop shell ^(only once^)...
  echo   Your Pterodactyl server remains 100%% zero-dependency!
  echo ============================================================================
  pushd "%DESKTOP_DIR%"
  call npm install --no-audit --no-fund
  if not exist "%DESKTOP_DIR%\node_modules\electron\dist\electron.exe" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "$eDir='%DESKTOP_DIR%\node_modules\electron'; $zip=Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'electron\Cache') -Filter 'electron-v35.7.5-win32-x64.zip' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1; if($zip){ Remove-Item -Recurse -Force (Join-Path $eDir 'dist') -ErrorAction SilentlyContinue; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory($zip.FullName, (Join-Path $eDir 'dist')); [System.IO.File]::WriteAllText((Join-Path $eDir 'path.txt'), 'electron.exe') }"
  )
  popd
)

echo Launching Rust Tactical Companion Desktop + Transparent Click-Through Overlay...
echo Hotkeys: F9 Show/Hide Overlay ^| Alt+L Click-Through Lock ^| Alt+G Scan Now ^| Alt+W Live Watch ^| Alt+D Dashboard
pushd "%DESKTOP_DIR%"
start "" "%DESKTOP_DIR%\node_modules\electron\dist\electron.exe" .
popd
