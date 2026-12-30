#requires -Version 7.0
# 在项目内生成单文件、源码和站点包。仅依赖 PowerShell 7 和 Node。
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$release = Join-Path $project 'release'
$dist = Join-Path $project 'dist'

function Write-GuanyiArchive {
    param([string] $BaseDir, [string[]] $Items, [string] $Target)
    [Array]::Sort($Items, [StringComparer]::Ordinal)
    $files = foreach ($relative in $Items) {
        $entry = Get-Item -LiteralPath (Join-Path $BaseDir $relative) -Force
        if ($entry.PSIsContainer -or $entry.LinkType) { throw "打包只接受普通文件：$relative" }
        $entry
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
    # 正常发行只收录版本管理中的项目文件。源码包解压后无 .git，按指定目录收录。
    if ((Test-Path -LiteralPath '.git') -and (Get-Command git -ErrorAction SilentlyContinue)) {
        $source = @(git -c core.quotePath=false ls-files -- src data scripts docs tests .github/workflows/release.yml README.md LICENSE package.json .gitattributes .gitignore)
        if ($LASTEXITCODE -ne 0) { throw '无法读取仓库中的源码清单。' }
    } else {
        $source = @('README.md','LICENSE','package.json','.gitattributes','.gitignore')
        if (Test-Path -LiteralPath '.github/workflows/release.yml') { $source += '.github/workflows/release.yml' }
        $source += @(Get-ChildItem -LiteralPath src,data,scripts,docs,tests -Recurse -File | ForEach-Object {
            [IO.Path]::GetRelativePath($project,$_.FullName).Replace('\','/')
        })
    }
    $source = @($source | Where-Object {
        $_ -notmatch '(^|/)(\.env|debug\.log|观易复盘-|周易校对记录-|观易-卦记备份|观易-.*\.png)|\.gybackup$'
    })
    foreach ($name in $site.static) {
        if ("src/$name" -notin $source) { throw "源码包缺少站点文件，请检查版本管理清单：$name" }
    }
    Write-GuanyiArchive -BaseDir $dist -Items $runtime -Target (Join-Path $release '观易-网站.zip')
    Write-GuanyiArchive -BaseDir $project -Items $source -Target (Join-Path $release '观易-源码.zip')
    Get-ChildItem -LiteralPath $release -File | Select-Object Name,Length
} finally { Pop-Location }
