# Builds the Windows installer, dist-windows\Guiderr-Setup-<version>.exe. Run on Windows, from any folder:
#
#   powershell -ExecutionPolicy Bypass -File windows\build.ps1 [-Iscc <path to ISCC.exe>] [-Work <folder>] [-Version <x.y.z>]
#
# Needs Inno Setup 6.7 (https://jrsoftware.org/isinfo.php). Node.js and WinSW are downloaded, checked against the
# checksums below and packed into the installer, so the PC it is installed on needs nothing else. The version is the
# one in package.json unless -Version is given: the release workflow raises patch versions only in the git tag.
param(
  [string]$Iscc = '',
  [string]$Work = (Join-Path ([IO.Path]::GetTempPath()) 'guiderr-windows-build'),
  [ValidatePattern('^(\d+\.\d+\.\d+)?$')][string]$Version = ''
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$NodeVersion = '24.24.0'
$NodeSha = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
$WinswVersion = '2.15.0'
$WinswSha = 'ebe20e08107b2bb0b27125d22aee432018b1a55f33fb2f4d9acc678328d0515b'
# What the server loads while it runs. Everything else in package.json is for building the web page.
$ServerPackages = @('dotenv', 'express', 'nodemailer')

$Root = Split-Path $PSScriptRoot -Parent
if (-not $Iscc) {
  $Iscc = @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $Iscc -or -not (Test-Path $Iscc)) { throw 'Inno Setup was not found. Install it, or give the path to ISCC.exe with -Iscc.' }

function Get-Checked([string]$Url, [string]$File, [string]$Sha) {
  if (-not (Test-Path $File) -or (Get-FileHash $File -Algorithm SHA256).Hash -ne $Sha) {
    Write-Host "Downloading $Url"
    Invoke-WebRequest $Url -OutFile $File -UseBasicParsing
  }
  if ((Get-FileHash $File -Algorithm SHA256).Hash -ne $Sha) { throw "Wrong checksum: $File" }
}
function Invoke-Native([string]$What, [scriptblock]$Command) {
  Write-Host $What
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)" }
}

New-Item -ItemType Directory -Force $Work | Out-Null
$nodeZip = Join-Path $Work "node-$NodeVersion.zip"
$winsw = Join-Path $Work "winsw-$WinswVersion.exe"
Get-Checked "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip" $nodeZip $NodeSha
Get-Checked "https://github.com/winsw/winsw/releases/download/v$WinswVersion/WinSW.NET462.exe" $winsw $WinswSha
$node = Join-Path $Work "node-v$NodeVersion-win-x64"
if (-not (Test-Path "$node\node.exe")) { Expand-Archive $nodeZip $Work -Force }
$npm = "$node\node_modules\npm\bin\npm-cli.js"
$env:PATH = "$node;$env:PATH"

# Build in a copy, so the working folder is left as it is.
$src = Join-Path $Work 'src'
$stage = Join-Path $Work 'stage'
foreach ($dir in $src, $stage) {
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  New-Item -ItemType Directory $dir | Out-Null
}
foreach ($item in 'server', 'src', 'server.ts', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'docs') {
  Copy-Item (Join-Path $Root $item) $src -Recurse
}
Push-Location $src
try {
  $packageVersion = (Get-Content package.json -Raw | ConvertFrom-Json).version
  if (-not $Version) { $Version = $packageVersion }
  if ($Version -ne $packageVersion) {
    # The running Guiderr reads its version from package.json.
    $json = (Get-Content package.json -Raw).Replace("""version"": ""$packageVersion""", """version"": ""$Version""")
    [IO.File]::WriteAllText("$src\package.json", $json)
  }
  Invoke-Native 'npm ci' { & "$node\node.exe" $npm ci --no-audit --no-fund --loglevel=error }
  Invoke-Native 'Build the web page' { & "$node\node.exe" $npm run build }
  $app = New-Item -ItemType Directory "$stage\app"
  foreach ($item in 'server', 'src', 'dist', 'server.ts', 'package.json') { Copy-Item $item $app -Recurse }

  # Only the server's own packages, in the versions of package-lock.json.
  & "$node\node.exe" -e @'
const fs = require('fs'); const keep = process.argv.slice(1);
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const drop = [...Object.keys(pkg.dependencies).filter((d) => !keep.includes(d)), ...Object.keys(pkg.devDependencies || {})];
fs.writeFileSync('drop.txt', drop.join('\n'));
'@ @ServerPackages
  $drop = Get-Content drop.txt
  Invoke-Native 'Keep only the packages the server needs' { & "$node\node.exe" $npm uninstall --no-audit --no-fund --ignore-scripts --loglevel=error @drop }
  Copy-Item node_modules $app -Recurse
} finally {
  Pop-Location
}
New-Item -ItemType Directory "$stage\node" | Out-Null
Copy-Item "$node\node.exe", "$node\LICENSE" "$stage\node"
Copy-Item $winsw "$stage\guiderr-service.exe"
Copy-Item "$PSScriptRoot\guiderr-service.xml", (Join-Path $Root 'LICENSE') $stage

$out = Join-Path $Root 'dist-windows'
Invoke-Native 'Inno Setup' { & $Iscc /Qp "/DAppVersion=$Version" "/DStage=$stage" "/O$out" "$PSScriptRoot\guiderr.iss" }
Get-Item "$out\Guiderr-Setup-$Version.exe" | ForEach-Object {
  '{0}  {1:N1} MB  SHA256 {2}' -f $_.FullName, ($_.Length / 1MB), (Get-FileHash $_ -Algorithm SHA256).Hash.ToLower()
}
