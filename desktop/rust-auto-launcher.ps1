param(
  [int]$PollSeconds = 3
)

$ErrorActionPreference = "SilentlyContinue"
if ($PollSeconds -lt 2) { $PollSeconds = 2 }

# Single-instance mutex so only one watcher runs in the background
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\RustTacticalAutoLauncherMutex", [ref]$createdNew)
if (-not $createdNew) {
  exit 0
}

$desktopDir = $PSScriptRoot
$electronExe = Join-Path $desktopDir "node_modules\electron\dist\electron.exe"

function Test-RustRunning {
  $procs = [System.Diagnostics.Process]::GetProcessesByName("RustClient")
  return ($procs -and $procs.Length -gt 0)
}

function Test-CompanionRunning {
  try {
    $matches = Get-CimInstance Win32_Process -Filter "Name = 'electron.exe'" | Where-Object {
      $_.ExecutablePath -eq $electronExe -or ($_.CommandLine -and $_.CommandLine -like "*$desktopDir*")
    }
    return ($null -ne $matches)
  } catch {
    return $false
  }
}

$wasRustRunning = $false

try {
  while ($true) {
    $rustRunning = Test-RustRunning
    if ($rustRunning -and -not $wasRustRunning) {
      if ((Test-Path $electronExe) -and -not (Test-CompanionRunning)) {
        Start-Process -FilePath $electronExe -ArgumentList "`"$desktopDir`" --auto-rust" -WorkingDirectory $desktopDir | Out-Null
      }
    }
    $wasRustRunning = $rustRunning
    Start-Sleep -Seconds $PollSeconds
  }
} finally {
  if ($mutex) {
    try { $mutex.ReleaseMutex() } catch {}
    $mutex.Dispose()
  }
}
