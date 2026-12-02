$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$missing = New-Object System.Collections.Generic.List[string]
$files = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)

function Add-PackageFile([string]$relativePath) {
    if ([string]::IsNullOrWhiteSpace($relativePath)) { return }
    $clean = $relativePath -replace '^\./', ''
    $clean = $clean.Replace('/', [IO.Path]::DirectorySeparatorChar)
    [void]$files.Add($clean)
}

try {
    $manifestPath = Join-Path $root 'system\module-manifest.json'
    if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) { throw 'Hiányzik: system\module-manifest.json' }
    $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.application -ne 'WEBOS' -or [string]$manifest.version -ne '38') {
        throw 'A moduljegyzék nem a WEBOS Build 38 kiadáshoz tartozik.'
    }
    Add-PackageFile 'WEBOS.html'
    Add-PackageFile 'WEBOS_LOCAL_SERVER.ps1'
    Add-PackageFile 'wallpaper.jpg'
    Add-PackageFile 'profilimage.png'
    Add-PackageFile 'person.png'
    Add-PackageFile 'assets/js/bootstrap.js'
    Add-PackageFile 'assets/images/mti-export-template.jpg'
    Add-PackageFile 'assets/images/event-export-template.jpg'
    foreach ($p in $manifest.markup) { Add-PackageFile ([string]$p) }
    foreach ($p in $manifest.stylesheets) { Add-PackageFile ([string]$p) }
    foreach ($p in $manifest.scripts) { if ([string]$p -ne '@runtime-parts') { Add-PackageFile ([string]$p) } }
    Add-PackageFile ([string]$manifest.runtimeParts)
    Add-PackageFile ([string]$manifest.contentStructure)
    Add-PackageFile ([string]$manifest.loginDatabase)
    $runtimePath = Join-Path $root (($manifest.runtimeParts -replace '^\./', '').Replace('/', [IO.Path]::DirectorySeparatorChar))
    $runtime = Get-Content -LiteralPath $runtimePath -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($p in $runtime.parts) { Add-PackageFile ([string]$p) }

    foreach ($relative in $files) {
        $full = Join-Path $root $relative
        if (-not (Test-Path -LiteralPath $full -PathType Leaf)) { [void]$missing.Add($relative) }
    }
    if ($missing.Count -gt 0) {
        Write-Host 'HIBA: A WEBOS csomag hiányos. A következő fájlok nem találhatók:' -ForegroundColor Red
        foreach ($item in $missing) { Write-Host ('  - ' + $item) -ForegroundColor Red }
        exit 1
    }
    Write-Host ('WEBOS Build 38 ellenőrzés kész: ' + $files.Count + ' szükséges fájl rendben.') -ForegroundColor Green
    exit 0
}
catch {
    Write-Host ('WEBOS előellenőrzési hiba: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
