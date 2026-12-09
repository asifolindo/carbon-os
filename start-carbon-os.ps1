# Carbon OS — One-Command Local Launcher
$ErrorActionPreference = "Stop"

Write-Host "Starting SQL Server LocalDB (MSSQLLocalDB)..." -ForegroundColor Cyan
sqllocaldb start MSSQLLocalDB | Out-Host

Write-Host "Launching Carbon OS Backend API on http://localhost:5120 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'd:\CARBON OS'; dotnet run --project backend/CarbonOS.Api/CarbonOS.Api.csproj --urls http://localhost:5120"

Write-Host "Launching Carbon OS Frontend Web UI on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'd:\CARBON OS\frontend'; npm.cmd run dev"

Write-Host ""
Write-Host "Carbon OS is starting! Open http://localhost:5173 in your browser." -ForegroundColor Yellow
