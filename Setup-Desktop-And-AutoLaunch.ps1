param(
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"

$repoDir = $PSScriptRoot
$desktopDir = Join-Path $repoDir "desktop"
$electronExe = Join-Path $desktopDir "node_modules\electron\dist\electron.exe"
$iconPath = Join-Path $desktopDir "assets\icon.ico"
$vbsPath = Join-Path $desktopDir "rust-auto-launcher.vbs"
$psWatcherPath = Join-Path $desktopDir "rust-auto-launcher.ps1"

$userDesktop = [Environment]::GetFolderPath('Desktop')
$userStartup = [Environment]::GetFolderPath('Startup')

$desktopLnk = Join-Path $userDesktop "Rust Tactical Companion.lnk"
$startupLnk = Join-Path $userStartup "Rust Tactical Auto-Launcher.lnk"

# Stop any running auto-launcher PowerShell process first
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*rust-auto-launcher.ps1*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

if ($Uninstall) {
  Remove-Item -LiteralPath $desktopLnk -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $startupLnk -Force -ErrorAction SilentlyContinue
  Write-Host "Removed Desktop shortcut, Startup auto-launcher, and stopped background watcher."
  exit 0
}

if (-not (Test-Path $electronExe)) {
  throw "Electron binary not found at $electronExe. Run Launch-Rust-Companion.bat first."
}

$wsh = New-Object -ComObject WScript.Shell

# 1. Create Desktop Shortcut with custom Rust Tactical Companion icon (launches Electron directly, no black cmd window)
$sc = $wsh.CreateShortcut($desktopLnk)
$sc.TargetPath = $electronExe
$sc.Arguments = "`"$desktopDir`""
$sc.WorkingDirectory = $desktopDir
if (Test-Path $iconPath) {
  $sc.IconLocation = "$iconPath,0"
}
$sc.Description = "Rust Tactical Companion - Live HUD, AI Watcher, Map Hub & Squad Sync"
$sc.Save()

# 2. Create Windows Startup Shortcut to run the silent Rust Auto-Launcher on every login
$st = $wsh.CreateShortcut($startupLnk)
$st.TargetPath = Join-Path $env:WINDIR "System32\wscript.exe"
$st.Arguments = "`"$vbsPath`""
$st.WorkingDirectory = $desktopDir
if (Test-Path $iconPath) {
  $st.IconLocation = "$iconPath,0"
}
$st.Description = "Automatically starts Rust Tactical Companion when Rust launches"
$st.Save()

# 3. Start the silent watcher right now so it's active immediately without rebooting
Start-Process -FilePath (Join-Path $env:WINDIR "System32\wscript.exe") -ArgumentList "`"$vbsPath`"" -WorkingDirectory $desktopDir

Start-Sleep -Milliseconds 900
$runningWatcher = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*rust-auto-launcher.ps1*" }

Write-Host "Desktop Shortcut Created: $desktopLnk"
Write-Host "Startup Auto-Launcher Created: $startupLnk"
Write-Host "Background Watcher Running: $($null -ne $runningWatcher) (PIDs: $(($runningWatcher | ForEach-Object { $_.ProcessId }) -join ','))"
