# Installs dist-windows\Guiderr-Setup-<version>.exe, checks that the service answers, has its firewall rule and is
# started again when it stops unexpectedly, installs once more on top (as an
# update does) and uninstalls. Run as administrator on a PC without Guiderr; the test data is deleted afterwards.
param(
  [Parameter(Mandatory)][string]$Version,
  [int]$Port = 3977
)
$ErrorActionPreference = 'Stop'
$setup = Join-Path (Split-Path $PSScriptRoot -Parent) "dist-windows\Guiderr-Setup-$Version.exe"
$data = "$env:ProgramData\Guiderr"
$program = "$env:ProgramFiles\Guiderr"
if ((Test-Path $data) -or (Test-Path $program) -or (Get-Service Guiderr -ErrorAction SilentlyContinue)) {
  throw 'Guiderr is already installed on this PC, or has data here. The test would delete it.'
}

function Invoke-Setup([string]$File, [string[]]$Arguments) {
  $p = Start-Process $File -ArgumentList (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART') + $Arguments) -PassThru
  $null = $p.Handle
  if (-not $p.WaitForExit(120000)) { throw "$File did not finish" }
  if ($p.ExitCode -ne 0) { throw "${File}: exit code $($p.ExitCode)" }
}
function Assert-Running {
  $health = Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 5
  if ($health.status -ne 'ok' -or $health.version -ne $Version) { throw "Unexpected answer: $($health | ConvertTo-Json -Compress)" }
  $null = Invoke-WebRequest "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 5
  $service = Get-CimInstance Win32_Service -Filter "Name='Guiderr'"
  if ($service.State -ne 'Running' -or $service.StartMode -ne 'Auto' -or $service.StartName -ne 'NT SERVICE\Guiderr') {
    throw "Unexpected service: $($service.State), $($service.StartMode), $($service.StartName)"
  }
}

try {
  $os = Get-CimInstance Win32_OperatingSystem
  Write-Host "Testing on $($os.Caption) $($os.Version)"
  Invoke-Setup $setup @("/PORT=$Port")
  Assert-Running
  Write-Host 'Installed and running.'
  $rule = Get-NetFirewallRule -DisplayName Guiderr
  if ($rule.Enabled -ne 'True' -or $rule.Action -ne 'Allow' -or ($rule | Get-NetFirewallPortFilter).LocalPort -ne "$Port") {
    throw 'Unexpected firewall rule.'
  }
  Write-Host 'Open in the firewall.'
  $node = Get-Process node | Where-Object Path -EQ "$program\node\node.exe"
  if (-not $node) { throw 'The process of the service was not found.' }
  $node | Stop-Process -Force
  $node | Wait-Process -Timeout 10
  # The service waits ten seconds before it starts again.
  for ($i = 1; ; $i++) {
    Start-Sleep 2
    try { Assert-Running; break } catch { if ($i -ge 30) { throw } }
  }
  Write-Host 'Started again after stopping unexpectedly.'
  $key = (Get-FileHash "$data\data\.instance-secret").Hash
  Invoke-Setup $setup @()
  Assert-Running
  if ((Get-FileHash "$data\data\.instance-secret").Hash -ne $key) { throw 'The data was not kept.' }
  Write-Host 'Updated, with port and data kept.'
} catch {
  Get-Content "$data\logs\*.log" -Tail 40 -ErrorAction SilentlyContinue | Write-Host
  throw
} finally {
  if (Test-Path "$program\unins000.exe") { Invoke-Setup "$program\unins000.exe" @() }
  Start-Sleep 3
  $left = Get-Service Guiderr -ErrorAction SilentlyContinue
  if (Test-Path $data) { Remove-Item $data -Recurse -Force }
}
if ($left -or (Test-Path $program)) { throw 'Something was left after uninstalling.' }
Write-Host 'Uninstalled.'
