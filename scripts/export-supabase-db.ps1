<#
.SYNOPSIS
  Exporta el esquema completo y los datos actuales de Supabase a archivos SQL locales.

.DESCRIPTION
  Genera en la carpeta de salida:
    - 01_schema.sql                   (tablas, índices, vistas, funciones/RPCs, triggers y políticas RLS)
    - 02_data.sql                     (datos actuales en formato INSERT/SQL listos para restaurar)
    - full_backup_schema_and_data.sql (respaldo consolidado: esquema + datos)

  Usa `pg_dump` de forma prioritaria (sin requerir Docker) y hace fallback automático a
  `supabase db dump --db-url` si `pg_dump` no está disponible en PATH.

.EXAMPLE
  $env:SUPABASE_DB_URL = "postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"
  .\scripts\export-supabase-db.ps1

.EXAMPLE
  .\scripts\export-supabase-db.ps1 -IncludeAuthStorage -OutDir "exports\prod-backup"
#>

[CmdletBinding()]
param(
  [string]$DbUrl = $env:SUPABASE_DB_URL,
  [string]$OutDir = "",
  [string]$Schemas = "public",
  [switch]$IncludeAuthStorage
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($DbUrl)) {
  Write-Error @"
Falta la cadena de conexión Postgres de Supabase.
Define `$env:SUPABASE_DB_URL` o pásala con `-DbUrl`:
  `$env:SUPABASE_DB_URL = "postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"
  .\scripts\export-supabase-db.ps1

Obtenla en Supabase Dashboard -> Project Settings -> Database -> Connection string (Session pooler / Direct).
"@
  exit 1
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
if ([string]::IsNullOrWhiteSpace($OutDir)) {
  $OutDir = Join-Path "exports" "supabase-backup-$timestamp"
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$resolvedOutDir = (Resolve-Path $OutDir).Path

$schemaList = @($Schemas.Split(",") | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
if ($IncludeAuthStorage) {
  foreach ($extra in @("auth", "storage")) {
    if ($schemaList -notcontains $extra) {
      $schemaList += $extra
    }
  }
}
$joinedSchemas = $schemaList -join ","

$schemaFile = Join-Path $resolvedOutDir "01_schema.sql"
$dataFile = Join-Path $resolvedOutDir "02_data.sql"
$fullFile = Join-Path $resolvedOutDir "full_backup_schema_and_data.sql"

$pgDumpCmd = Get-Command pg_dump -ErrorAction SilentlyContinue
$supabaseCmd = Get-Command supabase -ErrorAction SilentlyContinue

if ($pgDumpCmd) {
  Write-Host "Usando pg_dump: $($pgDumpCmd.Source)" -ForegroundColor Cyan
  $schemaFlags = @()
  foreach ($s in $schemaList) {
    $schemaFlags += "--schema=$s"
  }

  Write-Host "Exportando esquema ($joinedSchemas) -> $schemaFile"
  & $pgDumpCmd.Source $DbUrl @schemaFlags --schema-only --no-owner --no-privileges --file=$schemaFile
  if ($LASTEXITCODE -ne 0) {
    throw "pg_dump falló al exportar esquema (código $LASTEXITCODE)."
  }

  Write-Host "Exportando datos actuales ($joinedSchemas) -> $dataFile"
  & $pgDumpCmd.Source $DbUrl @schemaFlags --data-only --column-inserts --no-owner --no-privileges --file=$dataFile
  if ($LASTEXITCODE -ne 0) {
    throw "pg_dump falló al exportar datos (código $LASTEXITCODE)."
  }
}
elseif ($supabaseCmd) {
  Write-Host "pg_dump no encontrado; usando Supabase CLI: $($supabaseCmd.Source)" -ForegroundColor Cyan
  Write-Host "Exportando esquema ($joinedSchemas) -> $schemaFile"
  & $supabaseCmd.Source db dump --db-url $DbUrl -s $joinedSchemas -f $schemaFile
  if ($LASTEXITCODE -ne 0) {
    throw "supabase db dump falló al exportar esquema (código $LASTEXITCODE)."
  }

  Write-Host "Exportando datos actuales ($joinedSchemas) -> $dataFile"
  & $supabaseCmd.Source db dump --db-url $DbUrl -s $joinedSchemas --data-only -f $dataFile
  if ($LASTEXITCODE -ne 0) {
    throw "supabase db dump falló al exportar datos (código $LASTEXITCODE)."
  }
}
else {
  Write-Error "No se encontró 'pg_dump' (PostgreSQL client) ni 'supabase' CLI en PATH. Instala PostgreSQL client tools o Supabase CLI."
  exit 1
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$schemaSql = [System.IO.File]::ReadAllText($schemaFile, $utf8NoBom)
$dataSql = [System.IO.File]::ReadAllText($dataFile, $utf8NoBom)
$header = "-- Cronos Gym Supabase Full Backup (Schema + Data)`n-- Exported: $(Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK')`n-- Schemas: $joinedSchemas`n`n"
[System.IO.File]::WriteAllText($fullFile, $header + $schemaSql + "`n" + $dataSql, $utf8NoBom)

Write-Host "`nExportación completada en: $resolvedOutDir" -ForegroundColor Green
Get-ChildItem -Path $resolvedOutDir -File | ForEach-Object {
  $hash = (Get-FileHash -Path $_.FullName -Algorithm SHA256).Hash.Substring(0, 12)
  [PSCustomObject]@{
    Archivo = $_.Name
    Bytes   = $_.Length
    SHA256  = $hash
  }
} | Format-Table -AutoSize

Write-Host "Comando para restaurar en una base destino limpia:" -ForegroundColor Yellow
Write-Host "  psql `"<TARGET_POSTGRES_URL>`" -v ON_ERROR_STOP=1 -f `"$fullFile`""
