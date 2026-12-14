$ErrorActionPreference = 'Stop'
$scriptPath = (Resolve-Path (Join-Path $PSScriptRoot 'workspace-e2e.mjs')).Path
$uri = ([System.Uri]$scriptPath).AbsoluteUri
$entryPoint = "await import('$uri')"
ego-browser nodejs -e $entryPoint
exit $LASTEXITCODE
