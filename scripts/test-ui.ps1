$ErrorActionPreference = 'Stop'
$scriptPath = (Resolve-Path (Join-Path $PSScriptRoot 'ui-acceptance.mjs')).Path
$uri = ([System.Uri]$scriptPath).AbsoluteUri
$entryPoint = "await import('$uri')"
ego-browser nodejs -e $entryPoint
exit $LASTEXITCODE
