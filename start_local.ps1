$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root "parkease_backend"
$adminDir = Join-Path $root "parkease_admin_web"
$userDir = Join-Path $root "parkease_user_web"
$venvPy = Join-Path $backendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $venvPy)) {
  Write-Host "Creating Python venv..." -ForegroundColor Cyan
  python -m venv (Join-Path $backendDir ".venv")
  & $venvPy -m pip install -r (Join-Path $backendDir "requirements.txt")
}

if (-not (Test-Path (Join-Path $adminDir "node_modules"))) {
  Write-Host "Installing Admin Web dependencies..." -ForegroundColor Cyan
  Push-Location $adminDir
  npm install
  Pop-Location
}

if (-not (Test-Path (Join-Path $userDir "node_modules"))) {
  Write-Host "Installing User Web dependencies..." -ForegroundColor Cyan
  Push-Location $userDir
  npm install
  Pop-Location
}

Write-Host "Starting ParkEase Backend (http://localhost:5000)..." -ForegroundColor Green
$backendProc = Start-Process -FilePath $venvPy -ArgumentList "app.py" -WorkingDirectory $backendDir -PassThru

Write-Host "Starting ParkEase Admin Web (http://localhost:5173)..." -ForegroundColor Green
$adminProc = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory $adminDir -PassThru

Write-Host "Starting ParkEase User Web (http://localhost:5174)..." -ForegroundColor Green
$userProc = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory $userDir -PassThru

Write-Host ""
Write-Host "ParkEase Showcase Running:" -ForegroundColor Yellow
Write-Host "  Backend API : http://localhost:5000/api/health"
Write-Host "  Admin App   : http://localhost:5173  (Demo login: admin / admin123)"
Write-Host "  User App    : http://localhost:5174"
Write-Host ""
Write-Host "Press Enter to stop all services..."
Read-Host | Out-Null

foreach ($proc in @($backendProc, $adminProc, $userProc)) {
  if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  }
}
