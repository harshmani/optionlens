$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

Write-Host 'Checking Docker Desktop engine...'
$serverVersion = docker info --format '{{.ServerVersion}}' 2>$null

if ($LASTEXITCODE -ne 0) {
  Write-Host 'Starting Docker Desktop...'
  docker desktop start
  if ($LASTEXITCODE -ne 0) {
    throw 'Could not start Docker Desktop. Open Docker Desktop manually and try again.'
  }

  $engineDeadline = (Get-Date).AddMinutes(2)
  do {
    Start-Sleep -Seconds 2
    $serverVersion = docker info --format '{{.ServerVersion}}' 2>$null
  } while ($LASTEXITCODE -ne 0 -and (Get-Date) -lt $engineDeadline)

  if ($LASTEXITCODE -ne 0) {
    throw 'Docker Desktop did not become ready within 2 minutes. Check Docker Desktop and run docker info.'
  }
}

Write-Host "Docker engine is ready (version $serverVersion)."
Write-Host 'Building and starting OptionLens containers...'
docker compose up --build -d

if ($LASTEXITCODE -ne 0) {
  Write-Host 'Compose could not start all services. Recent service logs:'
  docker compose logs --tail=80
  throw 'OptionLens did not start. Review the logs above.'
}

Write-Host 'Waiting up to 3 minutes for all four services to become healthy...'
$ready = $false
$healthDeadline = (Get-Date).AddMinutes(3)
do {
  $containerIds = @(docker compose ps --all --quiet)
  if ($LASTEXITCODE -eq 0 -and $containerIds.Count -ge 4) {
    $ready = $true
    foreach ($containerId in $containerIds) {
      $state = docker inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' $containerId
      if ($LASTEXITCODE -ne 0 -or $state.Trim() -notmatch '^running\|(healthy|none)$') {
        $ready = $false
        break
      }
    }
  }

  if (-not $ready) { Start-Sleep -Seconds 3 }
} while (-not $ready -and (Get-Date) -lt $healthDeadline)

if (-not $ready) {
  Write-Host 'Services did not all become healthy. Current status:'
  docker compose ps --all
  Write-Host 'Recent service logs:'
  docker compose logs --tail=80
  throw 'OptionLens did not become ready. Review the status and logs above.'
}

Write-Host ''
Write-Host 'Current service status:'
docker compose ps --all
Write-Host ''
Write-Host 'Recent startup logs:'
docker compose logs --tail=30 postgres mongo api web
Write-Host ''
Write-Host 'Open http://localhost:3001 after the web and API services are running.'
Write-Host 'To follow logs: docker compose logs -f'
Write-Host 'To stop the app: docker compose down (this keeps database data).'
