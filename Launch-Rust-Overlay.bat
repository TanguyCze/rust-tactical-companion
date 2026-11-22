@echo off
title Rust Tactical Companion - Live Click-Through Overlay & AI Watcher
echo ============================================================================
echo   RUST TACTICAL COMPANION — NATIVE OVERLAY + AI IN-GAME WATCHER
echo   Hotkeys: F9 Show/Hide ^| Alt+L Lock Click-Through ^| Alt+G Scan ^| Alt+W Watch
echo   Auto-loads your POE2 Companion Gemini API key locally in memory.
echo ============================================================================
set "SCRIPT_DIR=%~dp0"
set "SERVER_URL=http://82.67.58.99:2456"
if not "%RUST_COMPANION_URL%"=="" set "SERVER_URL=%RUST_COMPANION_URL%"
set "AI_MODEL=gemini-3.8-flash"
if not "%RUST_AI_MODEL%"=="" set "AI_MODEL=%RUST_AI_MODEL%"
powershell -NoProfile -ExecutionPolicy Bypass -STA -File "%SCRIPT_DIR%overlay\rust-overlay.ps1" -ServerUrl "%SERVER_URL%" -Model "%AI_MODEL%" -IntervalSec 12
