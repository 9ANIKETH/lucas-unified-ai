param([int]$Port = 5173)
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$url = "http://127.0.0.1:$Port"

Write-Host ""
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host "   LUCAS UNIFIED SINGLE SERVER — $url" -ForegroundColor Cyan
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host ""

$env:LUCAS_HOST = "127.0.0.1"
$env:LUCAS_PORT = "$Port"
Set-Location $RootDir

if (-not (Test-Path (Join-Path $RootDir "earth-engine\dist\index.html"))) {
    Write-Host "[ .. ] Building integrated 3D Earth bundle once..." -ForegroundColor Yellow
    Set-Location (Join-Path $RootDir "earth-engine")
    npx vite build --base=/earth/
    Set-Location $RootDir
}

Start-Process $url
node server.mjs
