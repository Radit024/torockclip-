$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Python = "D:\Autoclip\.venv\Scripts\python.exe"

if (-not (Test-Path $Python)) {
  $Python = "python"
}

$EnvFile = Join-Path $Root ".env"
if (Test-Path $EnvFile) {
  Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^\s*([^#][^=]+)=(.*)$') {
      [System.Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), "Process")
    }
  }
}

$Port = if ($env:PORT) { $env:PORT } else { "8787" }
Write-Host "Menjalankan Autoclip Desk di http://127.0.0.1:$Port" -ForegroundColor Green
Set-Location $Root
& $Python -m uvicorn backend.app:app --host 127.0.0.1 --port $Port
