$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "Starting WHISPERLAYER Backend & Frontend..." -ForegroundColor Cyan

$BackendPython = Join-Path $RootDir "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $BackendPython)) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    Push-Location (Join-Path $RootDir "backend")
    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install --upgrade pip
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    Pop-Location
}

if (-not (Test-Path (Join-Path $RootDir "frontend\node_modules"))) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    Push-Location (Join-Path $RootDir "frontend")
    npm install
    Pop-Location
}

$BackendJob = Start-Process -FilePath $BackendPython -ArgumentList "app.py" -WorkingDirectory (Join-Path $RootDir "backend") -PassThru
$FrontendJob = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory (Join-Path $RootDir "frontend") -PassThru

Write-Host ""
Write-Host "  Backend API : http://127.0.0.1:5000" -ForegroundColor Green
Write-Host "  Web App UI  : http://localhost:5173" -ForegroundColor Green
Write-Host "  Close the launched windows or press Enter here to stop both servers." -ForegroundColor Gray
Read-Host | Out-Null

# npm.cmd starts Vite as a child process, so end each whole process tree
foreach ($Job in @($BackendJob, $FrontendJob)) {
    if (-not $Job.HasExited) {
        taskkill.exe /PID $Job.Id /T /F | Out-Null
    }
}
