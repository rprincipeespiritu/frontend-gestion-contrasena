$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    node build.mjs --production
    if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación de producción.' }
    $manifest = Get-Content -LiteralPath 'dist-production/manifest.json' -Raw | ConvertFrom-Json
    if ($manifest.name -ne 'CifraLock') { throw 'El paquete no es de producción.' }
    $files = @('manifest.json', 'popup.html', 'popup.css', 'popup.js', 'vault.js', 'sites.js', 'fill.js', 'background.js', 'session.js', 'config.js', 'content.js', 'crypto.js', 'icon-16.png', 'icon-32.png', 'icon-48.png', 'icon-128.png')
    New-Item -ItemType Directory -Path 'release' -Force | Out-Null
    $archivePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "release/cifralock-$($manifest.version)-production.zip"))
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $stream = [IO.File]::Open($archivePath, [IO.FileMode]::Create)
    $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($file in $files) {
            $sourcePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "dist-production/$file"))
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $sourcePath, $file) | Out-Null
        }
    } finally { $zip.Dispose(); $stream.Dispose() }
    Get-FileHash -LiteralPath $archivePath -Algorithm SHA256 | Format-List
    Write-Output "Paquete: $archivePath"
} finally { Pop-Location }
