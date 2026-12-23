$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$p = 'bot\package.json'
(Get-Content $p -Raw) -replace '\^11\.5\.0', '^12.2.0' | Set-Content $p -Encoding UTF8
Write-Host "Dependencia corregida. Instalando..." -ForegroundColor Cyan
Set-Location bot
npm i
Write-Host "Instalando Chromium..." -ForegroundColor Cyan
npx --yes playwright install chromium
Write-Host ""
Write-Host "Listo. Ahora vuelve arriba y lanza warp.ps1:" -ForegroundColor Green
Write-Host "  cd .."
Write-Host "  powershell -ExecutionPolicy Bypass -File .\warp.ps1"
Set-Location ..
pause