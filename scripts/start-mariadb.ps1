# Start local MariaDB for MVP (port 3307, datadir under .data/mysql)
$mysqld = "C:\Program Files\MariaDB 13.0\bin\mysqld.exe"
$datadir = Join-Path $PSScriptRoot "..\.data\mysql"
$err = Join-Path $PSScriptRoot "..\.data\mysqld.err"
$out = Join-Path $PSScriptRoot "..\.data\mysqld.out"

if (-not (Test-Path $datadir)) {
  Write-Error "datadir missing: $datadir. Run mysql_install_db first."
  exit 1
}

$listening = Get-NetTCPConnection -LocalPort 3307 -State Listen -ErrorAction SilentlyContinue
if ($listening) {
  Write-Host "MariaDB already listening on 3307"
  exit 0
}

Start-Process -FilePath $mysqld -ArgumentList @(
  "--datadir=$datadir",
  "--port=3307",
  "--bind-address=127.0.0.1"
) -RedirectStandardError $err -RedirectStandardOutput $out -WindowStyle Hidden

Start-Sleep 3
if (Get-NetTCPConnection -LocalPort 3307 -State Listen -ErrorAction SilentlyContinue) {
  Write-Host "MariaDB started on 127.0.0.1:3307"
} else {
  Write-Error "Failed to start MariaDB. Check $err"
  exit 1
}
