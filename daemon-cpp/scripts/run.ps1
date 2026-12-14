$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
$RepoRoot = Split-Path $Root -Parent
$exe = Join-Path $Root "build\oh-agent-daemon.exe"
$Mingw = if ($env:OH_MINGW_ROOT) { $env:OH_MINGW_ROOT } else { "D:\Qt\Tools\mingw1310_64" }
$QtRoot = if ($env:OH_QT_ROOT) { $env:OH_QT_ROOT } else { "D:\Qt\6.8.3\mingw_64" }
$env:PATH = "$(Join-Path $Mingw 'bin');$(Join-Path $QtRoot 'bin');$env:PATH"

# Load proxy / Codex networking knobs from repo .env into this process.
$envFile = Join-Path $RepoRoot ".env"
if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#")) { return }
    $eq = $line.IndexOf("=")
    if ($eq -lt 1) { return }
    $key = $line.Substring(0, $eq).Trim()
    $val = $line.Substring($eq + 1).Trim().Trim('"').Trim("'")
    if ($key -match '^(HTTPS_PROXY|HTTP_PROXY|ALL_PROXY|AGENT_HTTPS_PROXY|AGENT_CODEX_FORCE_HTTPS|AGENT_CODEX_BASE_URL|AGENT_CODEX_IGNORE_USER_CONFIG|AGENT_CODEX_SANDBOX|AGENT_CODEX_APPROVE_FOR_ME|AGENT_CODEX_BYPASS_SANDBOX|CODEX_BIN|AGENT_CODEX_MODEL)$') {
      Set-Item -Path "Env:$key" -Value $val
    }
  }
}

# Fallback: Windows system proxy → HTTPS_PROXY for Codex child processes.
if (-not $env:HTTPS_PROXY) {
  try {
    $ie = Get-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings"
    if ($ie.ProxyEnable -eq 1 -and $ie.ProxyServer) {
      $server = [string]$ie.ProxyServer
      if ($server -match "=") {
        $https = ($server -split ";" | Where-Object { $_ -match "^https=" } | ForEach-Object { $_.Substring(6) } | Select-Object -First 1)
        $http = ($server -split ";" | Where-Object { $_ -match "^http=" } | ForEach-Object { $_.Substring(5) } | Select-Object -First 1)
        $server = if ($https) { $https } elseif ($http) { $http } else { ($server -split ";")[0] }
      }
      if ($server -and $server -notmatch "^https?://") { $server = "http://$server" }
      if ($server) {
        $env:HTTPS_PROXY = $server
        if (-not $env:HTTP_PROXY) { $env:HTTP_PROXY = $server }
      }
    }
  } catch {}
}

if (-not $env:AGENT_CODEX_FORCE_HTTPS) { $env:AGENT_CODEX_FORCE_HTTPS = "1" }

if (-not (Test-Path $exe)) {
  & (Join-Path $PSScriptRoot "build.ps1")
}
Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe)
Write-Host "started $exe (HTTPS_PROXY=$($env:HTTPS_PROXY); FORCE_HTTPS=$($env:AGENT_CODEX_FORCE_HTTPS))"
