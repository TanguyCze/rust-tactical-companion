param(
  [string]$ServerUrl = "http://82.67.58.99:2456",
  [string]$SquadPin = "",
  [string]$Model = "gemini-3.8-flash",
  [int]$IntervalSec = 12
)

$ErrorActionPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Win32 Interop: Click-through WS_EX_TRANSPARENT, Global Hotkeys, Window Capture, Dragging
Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class RustOverlayNative {
    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_LAYERED = 0x80000;
    public const int WS_EX_TRANSPARENT = 0x20;
    public const int WS_EX_TOOLWINDOW = 0x80;

    public const int WM_HOTKEY = 0x0312;
    public const int WM_NCLBUTTONDOWN = 0xA1;
    public const int HTCAPTION = 0x2;

    public const uint MOD_ALT = 0x0001;
    public const uint MOD_NOREPEAT = 0x4000;

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    [DllImport("user32.dll")]
    public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

    [DllImport("user32.dll")]
    public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

    [DllImport("user32.dll")]
    public static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    public static extern IntPtr SendMessage(IntPtr hWnd, int Msg, int wParam, int lParam);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);
}

public class HotkeyOverlayForm : System.Windows.Forms.Form {
    public event Action<int> HotkeyPressed;
    protected override void WndProc(ref System.Windows.Forms.Message m) {
        if (m.Msg == RustOverlayNative.WM_HOTKEY) {
            int id = m.WParam.ToInt32();
            if (HotkeyPressed != null) HotkeyPressed(id);
        }
        base.WndProc(ref m);
    }
}
"@ -ReferencedAssemblies System.Windows.Forms, System.Drawing

$ServerUrl = $ServerUrl.TrimEnd('/')
$AllowedModels = @("gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-4-argon")
if ($AllowedModels -notcontains $Model) { $Model = "gemini-3.8-flash" }
if ($IntervalSec -lt 6) { $IntervalSec = 6 }

# Auto-load Gemini API Key in memory ONLY (never echoed or written to disk)
function Resolve-LocalGeminiKey {
  if ($env:GEMINI_API_KEY -and $env:GEMINI_API_KEY.Trim().Length -ge 10) {
    return @{ Key = $env:GEMINI_API_KEY.Trim(); Source = "ENV" }
  }
  $poe2Path = Join-Path $env:APPDATA "exileforge-poe2-companion\exileforge-state.json"
  if (Test-Path $poe2Path) {
    try {
      $parsed = Get-Content -LiteralPath $poe2Path -Raw | ConvertFrom-Json
      $k = [string]$parsed.settings.geminiApiKey
      if ($k -and $k.Trim().Length -ge 10) {
        return @{ Key = $k.Trim(); Source = "POE2 AUTO" }
      }
    } catch {}
  }
  return @{ Key = ""; Source = "NONE" }
}

$KeyInfo = Resolve-LocalGeminiKey
$script:GeminiKey = $KeyInfo.Key
$script:KeySource = $KeyInfo.Source
$script:KeyHint = if ($script:GeminiKey.Length -ge 4) { "..." + $script:GeminiKey.Substring($script:GeminiKey.Length - 4) } else { "" }

$script:WipeSteps = @(
  @{ id = 'p1_bag_bow'; phase = 'P1 Starter'; title = 'Bag + Bow + Bandages' },
  @{ id = 'p1_starter_2x1'; phase = 'P1 Starter'; title = 'Stone 2x1 Airlock + TC + Sheet Doors' },
  @{ id = 'p1_furnace'; phase = 'P1 Starter'; title = 'Small Furnace + Smelt Metal Doors' },
  @{ id = 'p1_wb1'; phase = 'P1 Starter'; title = 'Workbench Lv.1 + Crossbow/Nailgun' },
  @{ id = 'p2_green_card'; phase = 'P2 T1 Cards'; title = 'Green Keycard + Fuses' },
  @{ id = 'p2_blue_card'; phase = 'P2 T1 Cards'; title = 'Blue Keycard (Sewer/Harbor/Sat)' },
  @{ id = 'p2_recycle_run'; phase = 'P2 T1 Cards'; title = 'Scrap Recycle Run (500+ Scrap)' },
  @{ id = 'p2_wb2'; phase = 'P2 T1 Cards'; title = 'Workbench Lv.2 + Med Syringe BP' },
  @{ id = 'p3_t2_guns'; phase = 'P3 T2 Guns'; title = 'SAR / Tommy / Custom + Roadsign' },
  @{ id = 'p3_honeycomb'; phase = 'P3 T2 Guns'; title = 'Honeycomb + Garage Doors' },
  @{ id = 'p3_red_card'; phase = 'P3 T2 Guns'; title = 'Red Keycard (Water/Train/Airfield)' },
  @{ id = 'p3_electric'; phase = 'P3 T2 Guns'; title = 'Power + Smart Alarm + Auto-Turret' },
  @{ id = 'p4_oil_rig'; phase = 'P4 T3 Rush'; title = 'Clear Oil Rig or Cargo Ship' },
  @{ id = 'p4_wb3'; phase = 'P4 T3 Rush'; title = 'Workbench Lv.3 + Metal Kit / AK' },
  @{ id = 'p4_ore_tea'; phase = 'P4 T3 Rush'; title = 'Pure Ore Tea (+50%) + Sulfur Farm' },
  @{ id = 'p4_compound'; phase = 'P4 T3 Rush'; title = 'External TCs + Compound + Large Furnace' },
  @{ id = 'p5_raid_boom'; phase = 'P5 Endgame'; title = 'Craft Raid Boom (Rockets/C4/Explo)' },
  @{ id = 'p5_bradley_heli'; phase = 'P5 Endgame'; title = 'Take Bradley APC or Patrol Heli' },
  @{ id = 'p5_rival_raid'; phase = 'P5 Endgame'; title = 'Raid Main Neighbor / Rival Base' },
  @{ id = 'p5_hqm_core'; phase = 'P5 Endgame'; title = 'Armored HQM Core + Full Offline Defense' }
)

$script:LiveState = $null
$script:LatestAdvice = $null
$script:IsClickThrough = $false
$script:IsWatching = $false
$script:LastFrameHash = ""
$script:ActiveScanJob = $null
$script:ActivePollJob = $null
$script:LastPollAt = [DateTime]::MinValue
$script:LastWatchAt = [DateTime]::MinValue

# Helper: Capture Rust game window (or primary screen fallback) as compressed Base64 JPEG + SHA1
function Capture-RustFrameBase64 {
  $rect = New-Object RustOverlayNative+RECT
  $useWindow = $false
  $rustProc = Get-Process -Name "RustClient" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  if ($rustProc -and -not [RustOverlayNative]::IsIconic($rustProc.MainWindowHandle)) {
    if ([RustOverlayNative]::GetWindowRect($rustProc.MainWindowHandle, [ref]$rect)) {
      $rw = $rect.Right - $rect.Left
      $rh = $rect.Bottom - $rect.Top
      if ($rw -ge 320 -and $rh -ge 200) { $useWindow = $true }
    }
  }
  if ($useWindow) {
    $srcX = $rect.Left; $srcY = $rect.Top
    $srcW = $rect.Right - $rect.Left; $srcH = $rect.Bottom - $rect.Top
    $targetLabel = "Rust Window"
  } else {
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $srcX = $bounds.X; $srcY = $bounds.Y
    $srcW = $bounds.Width; $srcH = $bounds.Height
    $targetLabel = "Primary Screen"
  }

  $rawBmp = New-Object System.Drawing.Bitmap($srcW, $srcH)
  $gRaw = [System.Drawing.Graphics]::FromImage($rawBmp)
  $gRaw.CopyFromScreen($srcX, $srcY, 0, 0, $rawBmp.Size, [System.Drawing.CopyPixelOperation]::SourceCopy)
  $gRaw.Dispose()

  $scale = [Math]::Min(1.0, [Math]::Min(1280.0 / $srcW, 720.0 / $srcH))
  $outW = [Math]::Max(320, [int][Math]::Round($srcW * $scale))
  $outH = [Math]::Max(180, [int][Math]::Round($srcH * $scale))

  $scaledBmp = New-Object System.Drawing.Bitmap($outW, $outH)
  $gScaled = [System.Drawing.Graphics]::FromImage($scaledBmp)
  $gScaled.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
  $gScaled.DrawImage($rawBmp, 0, 0, $outW, $outH)
  $gScaled.Dispose()
  $rawBmp.Dispose()

  $ms = New-Object System.IO.MemoryStream
  $jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
  $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]72)
  $scaledBmp.Save($ms, $jpegCodec, $encParams)
  $scaledBmp.Dispose()

  $bytes = $ms.ToArray()
  $ms.Dispose()
  $sha1 = [System.Security.Cryptography.SHA1]::Create()
  $hashBytes = $sha1.ComputeHash($bytes)
  $sha1.Dispose()
  $hashHex = ([BitConverter]::ToString($hashBytes)).Replace("-", "").ToLower()

  return @{
    Base64 = [Convert]::ToBase64String($bytes)
    Hash   = $hashHex
    Target = $targetLabel
  }
}

# Build Compact Live Context String for Gemini Vision
function Build-OverlayContextText {
  $st = $script:LiveState
  if (-not $st) { return "Server: Connecting to Rust Tactical Companion." }
  $lines = @()
  $info = $st.rustPlusTelemetry.serverInfo
  if ($info -and $info.name) { $lines += "Server: $($info.name) ($($info.players)/$($info.maxPlayers) players)" }
  $tm = $st.rustPlusTelemetry.time
  if ($tm -and $tm.formatted) { $lines += "In-Game Clock: $(if($tm.isDay){'Day'}else{'Night'}) $($tm.formatted) ($($tm.nextPhase) in $($tm.minutesUntilChange)m)" }
  $doneIds = @()
  if ($st.wipeProgression -and $st.wipeProgression.completedStepIds) { $doneIds = @($st.wipeProgression.completedStepIds) }
  $lines += "Wipe Progress: $($doneIds.Count)/20 milestones completed."
  $nextStep = $script:WipeSteps | Where-Object { $doneIds -notcontains $_.id } | Select-Object -First 1
  if ($nextStep) { $lines += "Next Planned Milestone: $($nextStep.phase) - $($nextStep.title)." }
  return ($lines -join "`n")
}

# Build Native Dark Translucent Always-On-Top Form
$form = New-Object HotkeyOverlayForm
$form.Text = "Rust Tactical Overlay"
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.TopMost = $true
$form.ShowInTaskbar = $true
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$screenBounds = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$form.Size = New-Object System.Drawing.Size(376, 448)
$form.Location = New-Object System.Drawing.Point(($screenBounds.Right - 392), ($screenBounds.Top + 16))
$form.BackColor = [System.Drawing.Color]::FromArgb(13, 18, 28)
$form.Opacity = 0.90

$fontTitle  = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$fontHead   = New-Object System.Drawing.Font("Segoe UI", 10.5, [System.Drawing.FontStyle]::Bold)
$fontBody   = New-Object System.Drawing.Font("Segoe UI", 8.8, [System.Drawing.FontStyle]::Regular)
$fontMono   = New-Object System.Drawing.Font("Consolas", 8.2, [System.Drawing.FontStyle]::Bold)
$fontSmall  = New-Object System.Drawing.Font("Segoe UI", 7.8, [System.Drawing.FontStyle]::Regular)

$colorBgCard = [System.Drawing.Color]::FromArgb(20, 28, 44)
$colorBorder = [System.Drawing.Color]::FromArgb(234, 88, 12)
$colorText   = [System.Drawing.Color]::FromArgb(241, 245, 249)
$colorMuted  = [System.Drawing.Color]::FromArgb(148, 163, 184)
$colorGreen  = [System.Drawing.Color]::FromArgb(134, 239, 172)
$colorAmber  = [System.Drawing.Color]::FromArgb(253, 230, 138)
$colorRed    = [System.Drawing.Color]::FromArgb(252, 165, 165)
$colorCyan   = [System.Drawing.Color]::FromArgb(125, 211, 252)

# Top Drag Header
$headerPanel = New-Object System.Windows.Forms.Panel
$headerPanel.Location = New-Object System.Drawing.Point(0, 0)
$headerPanel.Size = New-Object System.Drawing.Size(376, 32)
$headerPanel.BackColor = [System.Drawing.Color]::FromArgb(28, 22, 24)
$form.Controls.Add($headerPanel)

$lblBrand = New-Object System.Windows.Forms.Label
$lblBrand.Location = New-Object System.Drawing.Point(8, 7)
$lblBrand.Size = New-Object System.Drawing.Size(172, 18)
$lblBrand.Font = $fontTitle
$lblBrand.ForeColor = [System.Drawing.Color]::FromArgb(251, 146, 60)
$lblBrand.Text = "RUST TACTICAL HUD"
$headerPanel.Controls.Add($lblBrand)

$lblModeBadge = New-Object System.Windows.Forms.Label
$lblModeBadge.Location = New-Object System.Drawing.Point(180, 8)
$lblModeBadge.Size = New-Object System.Drawing.Size(166, 16)
$lblModeBadge.Font = $fontMono
$lblModeBadge.ForeColor = $colorGreen
$lblModeBadge.TextAlign = [System.Drawing.ContentAlignment]::MiddleRight
$lblModeBadge.Text = if ($script:GeminiKey) { "DRAG | $($script:KeySource)" } else { "DRAG | NO KEY" }
$headerPanel.Controls.Add($lblModeBadge)

$btnClose = New-Object System.Windows.Forms.Button
$btnClose.Location = New-Object System.Drawing.Point(348, 4)
$btnClose.Size = New-Object System.Drawing.Size(24, 24)
$btnClose.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnClose.FlatAppearance.BorderSize = 0
$btnClose.BackColor = [System.Drawing.Color]::FromArgb(60, 20, 24)
$btnClose.ForeColor = $colorRed
$btnClose.Text = "X"
$btnClose.Font = $fontMono
$btnClose.Add_Click({ $form.Close() })
$headerPanel.Controls.Add($btnClose)

# Drag handler on header
$dragScript = {
  if ($_.Button -eq [System.Windows.Forms.MouseButtons]::Left -and -not $script:IsClickThrough) {
    [RustOverlayNative]::ReleaseCapture() | Out-Null
    [RustOverlayNative]::SendMessage($form.Handle, [RustOverlayNative]::WM_NCLBUTTONDOWN, [RustOverlayNative]::HTCAPTION, 0) | Out-Null
  }
}
$headerPanel.Add_MouseDown($dragScript)
$lblBrand.Add_MouseDown($dragScript)
$lblModeBadge.Add_MouseDown($dragScript)

# Subheader: Server Clock/Pop + Hotkeys
$lblServerBar = New-Object System.Windows.Forms.Label
$lblServerBar.Location = New-Object System.Drawing.Point(10, 36)
$lblServerBar.Size = New-Object System.Drawing.Size(356, 16)
$lblServerBar.Font = $fontMono
$lblServerBar.ForeColor = $colorCyan
$lblServerBar.Text = "Connecting to $ServerUrl ..."
$form.Controls.Add($lblServerBar)

$lblHotkeys = New-Object System.Windows.Forms.Label
$lblHotkeys.Location = New-Object System.Drawing.Point(10, 53)
$lblHotkeys.Size = New-Object System.Drawing.Size(356, 15)
$lblHotkeys.Font = $fontSmall
$lblHotkeys.ForeColor = $colorMuted
$lblHotkeys.Text = "F9 Hide | Alt+L Click-Through | Alt+G Scan Now | Alt+W Auto-Watch"
$form.Controls.Add($lblHotkeys)

# Alarm Strip
$lblAlarm = New-Object System.Windows.Forms.Label
$lblAlarm.Location = New-Object System.Drawing.Point(10, 71)
$lblAlarm.Size = New-Object System.Drawing.Size(356, 20)
$lblAlarm.Font = $fontMono
$lblAlarm.BackColor = [System.Drawing.Color]::FromArgb(127, 29, 29)
$lblAlarm.ForeColor = [System.Drawing.Color]::White
$lblAlarm.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
$lblAlarm.Visible = $false
$form.Controls.Add($lblAlarm)

# AI Coach Card
$aiPanel = New-Object System.Windows.Forms.Panel
$aiPanel.Location = New-Object System.Drawing.Point(10, 94)
$aiPanel.Size = New-Object System.Drawing.Size(356, 178)
$aiPanel.BackColor = $colorBgCard
$form.Controls.Add($aiPanel)

$lblAiTag = New-Object System.Windows.Forms.Label
$lblAiTag.Location = New-Object System.Drawing.Point(8, 6)
$lblAiTag.Size = New-Object System.Drawing.Size(340, 16)
$lblAiTag.Font = $fontMono
$lblAiTag.ForeColor = $colorGreen
$lblAiTag.Text = "AI WATCHER: STANDBY ($Model)"
$aiPanel.Controls.Add($lblAiTag)

$lblAiHeadline = New-Object System.Windows.Forms.Label
$lblAiHeadline.Location = New-Object System.Drawing.Point(8, 24)
$lblAiHeadline.Size = New-Object System.Drawing.Size(340, 22)
$lblAiHeadline.Font = $fontHead
$lblAiHeadline.ForeColor = [System.Drawing.Color]::White
$lblAiHeadline.Text = "Press Alt+G to scan Rust or Alt+W for Live Watch"
$aiPanel.Controls.Add($lblAiHeadline)

$lblAiBody = New-Object System.Windows.Forms.Label
$lblAiBody.Location = New-Object System.Drawing.Point(8, 48)
$lblAiBody.Size = New-Object System.Drawing.Size(340, 98)
$lblAiBody.Font = $fontBody
$lblAiBody.ForeColor = $colorText
$lblAiBody.Text = if ($script:GeminiKey) {
  "Gemini API key auto-loaded from $($script:KeySource) ($($script:KeyHint)). Advice syncs live to your web dashboard & duo partner."
} else {
  "No Gemini API key detected in POE2 Companion state or GEMINI_API_KEY env var. Configure one to enable local AI vision scans."
}
$aiPanel.Controls.Add($lblAiBody)

$lblAiNext = New-Object System.Windows.Forms.Label
$lblAiNext.Location = New-Object System.Drawing.Point(8, 148)
$lblAiNext.Size = New-Object System.Drawing.Size(340, 24)
$lblAiNext.Font = $fontSmall
$lblAiNext.ForeColor = $colorAmber
$lblAiNext.Text = ""
$aiPanel.Controls.Add($lblAiNext)

# Wipe Progression Card
$wipePanel = New-Object System.Windows.Forms.Panel
$wipePanel.Location = New-Object System.Drawing.Point(10, 278)
$wipePanel.Size = New-Object System.Drawing.Size(356, 52)
$wipePanel.BackColor = $colorBgCard
$form.Controls.Add($wipePanel)

$lblWipeHeader = New-Object System.Windows.Forms.Label
$lblWipeHeader.Location = New-Object System.Drawing.Point(8, 5)
$lblWipeHeader.Size = New-Object System.Drawing.Size(340, 15)
$lblWipeHeader.Font = $fontMono
$lblWipeHeader.ForeColor = $colorCyan
$lblWipeHeader.Text = "WIPE PROGRESSION (0 / 20)"
$wipePanel.Controls.Add($lblWipeHeader)

$lblWipeNext = New-Object System.Windows.Forms.Label
$lblWipeNext.Location = New-Object System.Drawing.Point(8, 22)
$lblWipeNext.Size = New-Object System.Drawing.Size(340, 24)
$lblWipeNext.Font = $fontBody
$lblWipeNext.ForeColor = $colorText
$lblWipeNext.Text = "Next: Bag + Bow + Bandages"
$wipePanel.Controls.Add($lblWipeNext)

# Timers & Market Alerts Card
$timerPanel = New-Object System.Windows.Forms.Panel
$timerPanel.Location = New-Object System.Drawing.Point(10, 336)
$timerPanel.Size = New-Object System.Drawing.Size(356, 72)
$timerPanel.BackColor = $colorBgCard
$form.Controls.Add($timerPanel)

$lblTimersTitle = New-Object System.Windows.Forms.Label
$lblTimersTitle.Location = New-Object System.Drawing.Point(8, 5)
$lblTimersTitle.Size = New-Object System.Drawing.Size(340, 15)
$lblTimersTitle.Font = $fontMono
$lblTimersTitle.ForeColor = $colorAmber
$lblTimersTitle.Text = "ACTIVE TIMERS & MARKET DEALS"
$timerPanel.Controls.Add($lblTimersTitle)

$lblTimersBody = New-Object System.Windows.Forms.Label
$lblTimersBody.Location = New-Object System.Drawing.Point(8, 22)
$lblTimersBody.Size = New-Object System.Drawing.Size(340, 46)
$lblTimersBody.Font = $fontSmall
$lblTimersBody.ForeColor = $colorText
$lblTimersBody.Text = "No active timers."
$timerPanel.Controls.Add($lblTimersBody)

# Bottom Interactive Controls (when not click-through)
$btnScan = New-Object System.Windows.Forms.Button
$btnScan.Location = New-Object System.Drawing.Point(10, 414)
$btnScan.Size = New-Object System.Drawing.Size(114, 26)
$btnScan.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnScan.BackColor = [System.Drawing.Color]::FromArgb(154, 52, 18)
$btnScan.ForeColor = [System.Drawing.Color]::White
$btnScan.Font = $fontMono
$btnScan.Text = "Scan (Alt+G)"
$form.Controls.Add($btnScan)

$btnWatch = New-Object System.Windows.Forms.Button
$btnWatch.Location = New-Object System.Drawing.Point(130, 414)
$btnWatch.Size = New-Object System.Drawing.Size(116, 26)
$btnWatch.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnWatch.BackColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
$btnWatch.ForeColor = $colorCyan
$btnWatch.Font = $fontMono
$btnWatch.Text = "Watch: OFF"
$form.Controls.Add($btnWatch)

$btnLock = New-Object System.Windows.Forms.Button
$btnLock.Location = New-Object System.Drawing.Point(252, 414)
$btnLock.Size = New-Object System.Drawing.Size(114, 26)
$btnLock.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnLock.BackColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
$btnLock.ForeColor = $colorGreen
$btnLock.Font = $fontMono
$btnLock.Text = "Lock (Alt+L)"
$form.Controls.Add($btnLock)

function Apply-ClickThroughMode([bool]$enable) {
  $script:IsClickThrough = $enable
  $style = [RustOverlayNative]::GetWindowLong($form.Handle, [RustOverlayNative]::GWL_EXSTYLE)
  $style = $style -bor [RustOverlayNative]::WS_EX_LAYERED
  if ($enable) {
    $style = $style -bor [RustOverlayNative]::WS_EX_TRANSPARENT
    $form.Opacity = 0.78
    $lblModeBadge.ForeColor = $colorAmber
    $lblModeBadge.Text = "LOCKED | $($script:KeySource)"
    $btnLock.Text = "Locked"
  } else {
    $style = $style -band (-bnot [RustOverlayNative]::WS_EX_TRANSPARENT)
    $form.Opacity = 0.92
    $lblModeBadge.ForeColor = $colorGreen
    $lblModeBadge.Text = "DRAG | $($script:KeySource)"
    $btnLock.Text = "Lock (Alt+L)"
  }
  [RustOverlayNative]::SetWindowLong($form.Handle, [RustOverlayNative]::GWL_EXSTYLE, $style) | Out-Null
}

function Update-HudFromState {
  $st = $script:LiveState
  if ($st) {
    $info = $st.rustPlusTelemetry.serverInfo
    $tm = $st.rustPlusTelemetry.time
    $parts = @()
    if ($tm -and $tm.formatted) { $parts += "$(if($tm.isDay){'DAY'}else{'NIGHT'}) $($tm.formatted)" }
    if ($info -and $null -ne $info.players) { $parts += "POP $($info.players)/$($info.maxPlayers)" }
    if ($parts.Count -eq 0) { $parts += ([string]$st.squadName) }
    $lblServerBar.Text = ($parts -join "  |  ") + $(if ($script:IsWatching) { "  |  WATCHING" } else { "" })

    # Alarms
    $hotAlarms = @()
    if ($st.rustPlusTelemetry.smartDevices) {
      $hotAlarms = @($st.rustPlusTelemetry.smartDevices | Where-Object { $_.entityType -eq 'alarm' -and $_.active -eq $true })
    }
    if ($hotAlarms.Count -gt 0) {
      $lblAlarm.Visible = $true
      $lblAlarm.Text = "ALARM TRIGGERED: " + (($hotAlarms | ForEach-Object { $_.name }) -join ", ")
    } else {
      $lblAlarm.Visible = $false
    }

    # Wipe Progression
    $doneIds = @()
    if ($st.wipeProgression -and $st.wipeProgression.completedStepIds) { $doneIds = @($st.wipeProgression.completedStepIds) }
    $doneCount = ($script:WipeSteps | Where-Object { $doneIds -contains $_.id }).Count
    $lblWipeHeader.Text = "WIPE PROGRESSION ($doneCount / $($script:WipeSteps.Count))"
    $nextStep = $script:WipeSteps | Where-Object { $doneIds -notcontains $_.id } | Select-Object -First 1
    if ($nextStep) {
      $lblWipeNext.Text = "$($nextStep.phase): $($nextStep.title)"
    } else {
      $lblWipeNext.Text = "All 20 Wipe Milestones Completed!"
    }

    # Active Timers + Top Market Alert
    $lines = @()
    $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    if ($st.activeTimers) {
      $running = @($st.activeTimers | ForEach-Object {
        $rem = if ($_.paused) { [int]$_.remainingSec } else { [int][Math]::Ceiling(([double]$_.endsAt - $nowMs) / 1000.0) }
        [pscustomobject]@{ name = $_.name; rem = $rem }
      } | Where-Object { $_.rem -gt 0 } | Sort-Object rem | Select-Object -First 2)
      foreach ($t in $running) {
        $ts = [TimeSpan]::FromSeconds($t.rem)
        $fmt = if ($ts.TotalHours -ge 1) { $ts.ToString("hh\:mm\:ss") } else { $ts.ToString("mm\:ss") }
        $lines += "[TIMER] $($t.name) -> $fmt"
      }
    }
    if ($st.marketAlerts -and $st.marketAlerts.Count -gt 0) {
      $m = $st.marketAlerts[0]
      $lines += "[DEAL] $($m.quantity)x $($m.itemName) = $($m.costPerItem) $($m.currencyName) [$($m.grid)]"
    }
    $lblTimersBody.Text = if ($lines.Count -gt 0) { $lines -join "`r`n" } else { "No active timers or recent deal alerts." }

    # Use server advice if newer than local
    if ($st.aiLatestAdvice) {
      if (-not $script:LatestAdvice -or ([double]$st.aiLatestAdvice.analyzedAt -gt [double]$script:LatestAdvice.analyzedAt)) {
        $script:LatestAdvice = $st.aiLatestAdvice
      }
    }
  }

  if ($script:LatestAdvice) {
    $adv = $script:LatestAdvice
    $th = ([string]$adv.threatLevel).ToUpper()
    if (-not $th) { $th = "SAFE" }
    $lblAiTag.Text = "AI [$th] $([string]$adv.screenType) | $([string]$adv.model)"
    $lblAiTag.ForeColor = switch ($th) {
      "DANGER" { $colorRed }
      "CAUTION" { $colorAmber }
      "OPPORTUNITY" { $colorCyan }
      default { $colorGreen }
    }
    $lblAiHeadline.Text = [string]$adv.headline
    $bullets = @()
    if ($adv.bullets) { $bullets = @($adv.bullets | Select-Object -First 3 | ForEach-Object { "> $_" }) }
    $bodyParts = @([string]$adv.action) + $bullets
    $lblAiBody.Text = ($bodyParts | Where-Object { $_ }) -join "`r`n"
    $lblAiNext.Text = if ($adv.nextProgressionStep) { "Next Goal: $($adv.nextProgressionStep)" } else { "" }
  }
}

# Async Background Server State Poll
function Start-AsyncStatePoll {
  if ($script:ActivePollJob) { return }
  $ps = [System.Management.Automation.PowerShell]::Create()
  [void]$ps.AddScript({
    param($url)
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    try {
      $resp = Invoke-RestMethod -Uri "$url/api/state" -Method Get -TimeoutSec 6
      return @{ ok = $true; state = $resp.state }
    } catch {
      return @{ ok = $false; error = $_.Exception.Message }
    }
  }).AddArgument($ServerUrl)
  $script:ActivePollJob = @{ PS = $ps; Handle = $ps.BeginInvoke() }
}

# Async Background Vision Scan -> Gemini Interactions REST API -> Push to Server
function Start-AsyncAiScan([bool]$force = $true) {
  if ($script:ActiveScanJob) { return }
  if (-not $script:GeminiKey) {
    $lblAiTag.ForeColor = $colorRed
    $lblAiTag.Text = "AI WATCHER: NO API KEY FOUND"
    return
  }

  $cap = Capture-RustFrameBase64
  if (-not $force -and $cap.Hash -eq $script:LastFrameHash) {
    $lblAiTag.ForeColor = $colorGreen
    $lblAiTag.Text = "AI WATCH: FRAME UNCHANGED (0 TOKENS)"
    return
  }
  $script:LastFrameHash = $cap.Hash
  $ctxText = Build-OverlayContextText
  $lblAiTag.ForeColor = $colorCyan
  $lblAiTag.Text = "SCANNING $($cap.Target.ToUpper()) VIA $Model ..."

  $ps = [System.Management.Automation.PowerShell]::Create()
  [void]$ps.AddScript({
    param($apiKey, $model, $b64, $ctxText, $serverUrl, $pin)
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    try {
      $sysInst = 'You are an elite 10,000-hour Rust (Facepunch) live tactical coach. Analyze the screenshot + context. Return ONLY raw JSON (no markdown): {"screenType":"gameplay|inventory|loot|map|base|crafting|raid|menu","threatLevel":"safe|caution|danger|opportunity","headline":"<=60 chars","action":"1 crisp actionable sentence","bullets":["tip 1","tip 2","tip 3"],"nextProgressionStep":"next wipe objective","callout":"1-line squad callout"}'
      $payloadObj = @{
        model = $model
        system_instruction = $sysInst
        store = $false
        generation_config = @{ thinking_level = "low" }
        input = @(
          @{
            type = "user_input"
            content = @(
              @{ type = "text"; text = "Live Context:`n$ctxText`nAnalyze this live Rust screen and give the highest-impact tactical callout right now." },
              @{ type = "image"; data = $b64; mime_type = "image/jpeg" }
            )
          }
        )
      }
      $jsonBody = $payloadObj | ConvertTo-Json -Depth 10 -Compress
      $headers = @{
        "x-goog-api-key" = $apiKey
        "Api-Revision"   = "2026-05-20"
        "Content-Type"   = "application/json"
      }
      $resp = Invoke-RestMethod -Uri "https://generativelanguage.googleapis.com/v1beta/interactions" -Method Post -Headers $headers -Body ([System.Text.Encoding]::UTF8.GetBytes($jsonBody)) -TimeoutSec 25
      $rawText = ""
      if ($resp.output_text) {
        $rawText = [string]$resp.output_text
      } elseif ($resp.steps) {
        $parts = @()
        foreach ($st in $resp.steps) {
          if ($st.type -eq "model_output" -and $st.content) {
            foreach ($c in $st.content) { if ($c.type -eq "text" -and $c.text) { $parts += [string]$c.text } }
          }
        }
        $rawText = $parts -join "`n"
      } elseif ($resp.outputs) {
        $rawText = (@($resp.outputs | Where-Object { $_.type -eq "text" } | ForEach-Object { $_.text }) -join "`n")
      }
      $clean = $rawText.Trim() -replace '^```(?:json)?\s*', '' -replace '\s*```$', ''
      $parsed = $null
      try { $parsed = $clean | ConvertFrom-Json } catch {
        if ($clean -match '\{[\s\S]*\}') { try { $parsed = $Matches[0] | ConvertFrom-Json } catch {} }
      }
      $sw.Stop()
      $advice = @{
        screenType = if ($parsed.screenType) { [string]$parsed.screenType } else { "gameplay" }
        threatLevel = if ($parsed.threatLevel) { ([string]$parsed.threatLevel).ToLower() } else { "safe" }
        headline = if ($parsed.headline) { [string]$parsed.headline } else { "Live Tactical Update" }
        action = if ($parsed.action) { [string]$parsed.action } else { $clean.Substring(0, [Math]::Min(220, $clean.Length)) }
        bullets = if ($parsed.bullets) { @($parsed.bullets | Select-Object -First 4) } else { @() }
        nextProgressionStep = if ($parsed.nextProgressionStep) { [string]$parsed.nextProgressionStep } else { "" }
        callout = if ($parsed.callout) { [string]$parsed.callout } else { "" }
        model = $model
        source = "desktop-overlay"
        durationMs = [int]$sw.ElapsedMilliseconds
        analyzedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
      }

      # Push live advice to Pterodactyl server so Web App, Web Overlay & Duo see it immediately
      try {
        $pushHeaders = @{ "Content-Type" = "application/json" }
        if ($pin) { $pushHeaders["X-Squad-Pin"] = $pin }
        $pushJson = $advice | ConvertTo-Json -Depth 6 -Compress
        Invoke-RestMethod -Uri "$serverUrl/api/ai/push-advice" -Method Post -Headers $pushHeaders -Body ([System.Text.Encoding]::UTF8.GetBytes($pushJson)) -TimeoutSec 6 | Out-Null
      } catch {}

      return @{ ok = $true; advice = $advice }
    } catch {
      return @{ ok = $false; error = $_.Exception.Message }
    }
  }).AddArgument($script:GeminiKey).AddArgument($Model).AddArgument($cap.Base64).AddArgument($ctxText).AddArgument($ServerUrl).AddArgument($SquadPin)

  $script:ActiveScanJob = @{ PS = $ps; Handle = $ps.BeginInvoke() }
}

function Toggle-LiveWatch {
  $script:IsWatching = -not $script:IsWatching
  if ($script:IsWatching) {
    $btnWatch.Text = "Watch: ON"
    $btnWatch.BackColor = [System.Drawing.Color]::FromArgb(20, 83, 45)
    $btnWatch.ForeColor = $colorGreen
    $script:LastWatchAt = [DateTime]::UtcNow
    Start-AsyncAiScan -force $true
  } else {
    $btnWatch.Text = "Watch: OFF"
    $btnWatch.BackColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
    $btnWatch.ForeColor = $colorCyan
    $lblAiTag.Text = "AI WATCHER: STANDBY ($Model)"
  }
  Update-HudFromState
}

$btnScan.Add_Click({ Start-AsyncAiScan -force $true })
$btnWatch.Add_Click({ Toggle-LiveWatch })
$btnLock.Add_Click({ Apply-ClickThroughMode (-not $script:IsClickThrough) })

# Register Global Hotkeys on Load
$form.Add_Shown({
  [RustOverlayNative]::RegisterHotKey($form.Handle, 1, [RustOverlayNative]::MOD_NOREPEAT, 0x78) | Out-Null                                        # F9: Show/Hide
  [RustOverlayNative]::RegisterHotKey($form.Handle, 2, ([RustOverlayNative]::MOD_ALT -bor [RustOverlayNative]::MOD_NOREPEAT), 0x4C) | Out-Null     # Alt+L: Click-Through
  [RustOverlayNative]::RegisterHotKey($form.Handle, 3, ([RustOverlayNative]::MOD_ALT -bor [RustOverlayNative]::MOD_NOREPEAT), 0x47) | Out-Null     # Alt+G: Scan Now
  [RustOverlayNative]::RegisterHotKey($form.Handle, 4, ([RustOverlayNative]::MOD_ALT -bor [RustOverlayNative]::MOD_NOREPEAT), 0x57) | Out-Null     # Alt+W: Toggle Watch
  Start-AsyncStatePoll
})

$form.add_HotkeyPressed({
  param($id)
  switch ($id) {
    1 { $form.Visible = -not $form.Visible }
    2 { Apply-ClickThroughMode (-not $script:IsClickThrough) }
    3 { Start-AsyncAiScan -force $true }
    4 { Toggle-LiveWatch }
  }
})

$form.Add_FormClosing({
  foreach ($hkId in 1..4) { [RustOverlayNative]::UnregisterHotKey($form.Handle, $hkId) | Out-Null }
})

# Main 300ms Non-Blocking UI Tick Timer
$tickTimer = New-Object System.Windows.Forms.Timer
$tickTimer.Interval = 300
$tickTimer.Add_Tick({
  $now = [DateTime]::UtcNow

  # Complete async server poll
  if ($script:ActivePollJob -and $script:ActivePollJob.Handle.IsCompleted) {
    try {
      $res = $script:ActivePollJob.PS.EndInvoke($script:ActivePollJob.Handle) | Select-Object -First 1
      if ($res -and $res.ok -and $res.state) { $script:LiveState = $res.state }
    } catch {}
    $script:ActivePollJob.PS.Dispose()
    $script:ActivePollJob = $null
    $script:LastPollAt = $now
    Update-HudFromState
  }

  # Complete async Gemini Vision scan
  if ($script:ActiveScanJob -and $script:ActiveScanJob.Handle.IsCompleted) {
    try {
      $res = $script:ActiveScanJob.PS.EndInvoke($script:ActiveScanJob.Handle) | Select-Object -First 1
      if ($res -and $res.ok -and $res.advice) {
        $script:LatestAdvice = $res.advice
        Update-HudFromState
      } else {
        $lblAiTag.ForeColor = $colorRed
        $lblAiTag.Text = "AI SCAN ERROR: $(if($res.error){$res.error}else{'Unknown'})"
      }
    } catch {}
    $script:ActiveScanJob.PS.Dispose()
    $script:ActiveScanJob = $null
  }

  # Periodic 5s state poll
  if (-not $script:ActivePollJob -and ($now - $script:LastPollAt).TotalSeconds -ge 5) {
    Start-AsyncStatePoll
  }

  # Periodic Live Watch scan
  if ($script:IsWatching -and -not $script:ActiveScanJob -and ($now - $script:LastWatchAt).TotalSeconds -ge $IntervalSec) {
    $script:LastWatchAt = $now
    Start-AsyncAiScan -force $false
  }

  # 1s live timer redraw
  if ($script:LiveState) { Update-HudFromState }
})
$tickTimer.Start()

[System.Windows.Forms.Application]::Run($form)
