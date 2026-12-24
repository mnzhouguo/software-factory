param(
    [Parameter(Mandatory)] [int]$SpaceId,
    [Parameter(Mandatory)] [ValidatePattern('^p[0-9]+$')] [string]$Page,
    [Parameter(Mandatory)] [string]$OutputPath,
    [Parameter(Mandatory)] [string]$Agent,
    [Parameter(Mandatory)] [string]$Team,
    [Parameter(Mandatory)] [string]$Device
)
$ErrorActionPreference = 'Stop'
$uri = ([System.Uri](Resolve-Path (Join-Path $PSScriptRoot 'ui-acceptance.mjs')).Path).AbsoluteUri
$config = @{agent=$Agent; team=$Team; device=$Device; folder=[IO.Path]::GetFullPath($OutputPath)} | ConvertTo-Json -Compress
$payload = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($config))
$entry = "const cfg=JSON.parse(Buffer.from('$payload','base64').toString());const task=await useTaskSpace($SpaceId);const {auditConsole}=await import('$uri');await auditConsole(task.page('$Page'),cfg.folder,cfg)"
ego-browser nodejs -e $entry
exit $LASTEXITCODE
