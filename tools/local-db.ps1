# Starts or stops a project-local PostgreSQL cluster on port 5435 using an installed
# PostgreSQL server. No Docker, no system service changes, no admin rights.
# Adapted from the Chat-Image-Pipeline local DB helper.
# Usage: ./tools/local-db.ps1  |  ./tools/local-db.ps1 -Stop

param([switch]$Stop)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$dataDir = Join-Path $projectRoot '.pgdata'
$port = 5435
$dbUser = 'pakkakar'
$dbName = 'pakkakar'

$candidate = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
  Sort-Object { [int]($_.Name -replace '\D', '') } -Descending |
  Select-Object -First 1
if (-not $candidate) {
  throw 'PostgreSQL installation not found under C:\Program Files\PostgreSQL. Install PostgreSQL or set DATABASE_URL to your own server.'
}
$pgBin = Join-Path $candidate.FullName 'bin'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$pgIsReady = Join-Path $pgBin 'pg_isready.exe'
$createdb = Join-Path $pgBin 'createdb.exe'
$psql = Join-Path $pgBin 'psql.exe'

if ($Stop) {
  if (Test-Path (Join-Path $dataDir 'postmaster.pid')) {
    & $pgCtl -D $dataDir stop -m fast
    Write-Host 'Local PakkaKar database stopped.'
  } else {
    Write-Host 'Local PakkaKar database is not running.'
  }
  exit 0
}

if (-not (Test-Path $dataDir)) {
  Write-Host "Initializing PostgreSQL cluster in $dataDir ..."
  & (Join-Path $pgBin 'initdb.exe') -D $dataDir -U $dbUser --auth=trust --encoding=UTF8 --locale=C | Out-Null
}

& $pgIsReady -h 127.0.0.1 -p $port | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Starting PostgreSQL on 127.0.0.1:$port ..."
  Start-Process -FilePath (Join-Path $pgBin 'postgres.exe') `
    -ArgumentList @('-D', $dataDir, '-p', "$port", '-c', 'listen_addresses=127.0.0.1') `
    -WindowStyle Hidden
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    & $pgIsReady -h 127.0.0.1 -p $port | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
  }
}

$env:PGPASSWORD = $dbUser
& $psql -h 127.0.0.1 -p $port -U $dbUser -d postgres -tAc "ALTER USER $dbUser PASSWORD '$dbUser';" | Out-Null
$databaseExists = & $psql -h 127.0.0.1 -p $port -U $dbUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$dbName';"
if ($databaseExists -notmatch '1') {
  & $createdb -h 127.0.0.1 -p $port -U $dbUser $dbName
}

Write-Host ''
Write-Host "Local database ready: postgresql://${dbUser}:${dbUser}@127.0.0.1:${port}/${dbName}?schema=public"
Write-Host 'Run migrations with: npm run db:deploy'
exit 0
