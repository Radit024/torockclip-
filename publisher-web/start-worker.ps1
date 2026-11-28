param(
  [string]$Server = "http://127.0.0.1:8787",
  [string]$Token = "",
  [string]$SyncDir = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Python = "D:\Autoclip\.venv\Scripts\python.exe"
if (-not (Test-Path $Python)) { $Python = "python" }

$EnvFile = Join-Path $Root ".env.worker"
if (Test-Path $EnvFile) {
  Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^\s*([^#][^=]+)=(.*)$') {
      [System.Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), "Process")
    }
  }
}

$FinalServer = if ($env:AUTOCLIP_SERVER_URL -and $Server -eq "http://127.0.0.1:8787") { $env:AUTOCLIP_SERVER_URL } else { $Server }
$FinalToken = if ($Token) { $Token } else { $env:WORKER_TOKEN }

$ArgsList = @((Join-Path $Root "local_worker.py"), "--server", $FinalServer)
if ($FinalToken) { $ArgsList += @("--token", $FinalToken) }
if ($SyncDir) { $ArgsList += @("--sync-dir", $SyncDir) }

Write-Host "Menjalankan Local GPU Worker -> $FinalServer" -ForegroundColor Green
& $Python @ArgsList
