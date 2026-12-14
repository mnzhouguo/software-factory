$ErrorActionPreference = "Stop"
$Daemon = Split-Path $PSScriptRoot -Parent
$QtRoot = if ($env:OH_QT_ROOT) { $env:OH_QT_ROOT } else { "D:\Qt\6.8.3\mingw_64" }
$Mingw = if ($env:OH_MINGW_ROOT) { $env:OH_MINGW_ROOT } else { "D:\Qt\Tools\mingw1310_64" }

$env:PATH = "$(Join-Path $Mingw 'bin');$env:PATH"
$Build = Join-Path $Daemon "build"

cmake -S $Daemon -B $Build -G "MinGW Makefiles" `
  "-DCMAKE_PREFIX_PATH=$QtRoot" `
  "-DCMAKE_C_COMPILER=$(Join-Path $Mingw 'bin\gcc.exe')" `
  "-DCMAKE_CXX_COMPILER=$(Join-Path $Mingw 'bin\g++.exe')"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

cmake --build $Build -j
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$exe = Join-Path $Build "oh-agent-daemon.exe"
$windeploy = Join-Path $QtRoot "bin\windeployqt.exe"
& $windeploy $exe
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "built: $exe"
