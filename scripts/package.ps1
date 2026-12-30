#requires -Version 7.0
# 在项目内生成单文件、源码和站点包。仅依赖 PowerShell 7 和 Node。
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$release = Join-Path $project 'release'
$dist = Join-Path $project 'dist'

function Write-GuanyiArchive {
    param([string] $BaseDir, [string[]] $Items, [string] $Target)
    $files = foreach ($relative in $Items) {
        $entry = Get-Item -LiteralPath (Join-Path $BaseDir $relative) -Force
        if ($entry.PSIsContainer) {
            Get-ChildItem -LiteralPath $entry.FullName -Recurse -File |
                Where-Object { $_.Name -ne 'debug.log' -and -not $_.LinkType }
        } else { $entry }
    }
    $stream = [System.IO.File]::Open($Target, [System.IO.FileMode]::Create)
    try {
        $archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create, $true, [Text.Encoding]::UTF8)
        try {
            foreach ($file in $files) {
                $name = [System.IO.Path]::GetRelativePath($BaseDir,$file.FullName).Replace('\','/')
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$name,[System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
            }
        } finally { $archive.Dispose() }
    } finally { $stream.Dispose() }
}

Push-Location -LiteralPath $project
try {
    node scripts/standalone.mjs
    if ($LASTEXITCODE -ne 0) { throw '生成站点失败。' }
    node --test "tests/*.test.cjs"
    if ($LASTEXITCODE -ne 0) { throw '测试失败，已停止打包。' }
    New-Item -ItemType Directory -Path $release -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $project '观易-离线体验.html') -Destination (Join-Path $release '观易-离线版.html')
    $site = Get-Content -LiteralPath 'scripts/site.json' -Raw -Encoding utf8 | ConvertFrom-Json
    $runtime = @($site.static) + @($site.generated)
    $source = @('src','scripts','tests','data','docs','README.md','LICENSE','package.json','.gitattributes','.gitignore')
    if (Test-Path -LiteralPath '.github/workflows/release.yml') { $source += '.github/workflows/release.yml' }
    Write-GuanyiArchive -BaseDir $dist -Items $runtime -Target (Join-Path $release '观易-网站.zip')
    Write-GuanyiArchive -BaseDir $project -Items $source -Target (Join-Path $release '观易-源码.zip')
    Get-ChildItem -LiteralPath $release -File | Select-Object Name,Length
} finally { Pop-Location }
