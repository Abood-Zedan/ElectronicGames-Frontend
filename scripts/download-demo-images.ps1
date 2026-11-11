# Development/demo imagery only. Verify usage permissions before production.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$imageDirectory = Join-Path $projectRoot 'public\images'
New-Item -ItemType Directory -Path $imageDirectory -Force | Out-Null
$imageDirectory = (Resolve-Path -LiteralPath $imageDirectory).Path
Add-Type -AssemblyName System.Drawing

function Get-ValidatedImageInfo {
    param([Parameter(Mandatory)][string]$Path)
    $stream = $null
    $image = $null
    $bitmap = $null
    try {
        $stream = [System.IO.File]::OpenRead($Path)
        $image = [System.Drawing.Image]::FromStream($stream, $false, $true)
        $bitmap = [System.Drawing.Bitmap]::new($image)
        if ($image.Width -le 0 -or $image.Height -le 0) { throw 'Invalid dimensions.' }
        if ($image.RawFormat.Guid -eq ([System.Drawing.Imaging.ImageFormat]::Png).Guid) {
            $extension = '.png'
        } elseif ($image.RawFormat.Guid -eq ([System.Drawing.Imaging.ImageFormat]::Jpeg).Guid) {
            $extension = '.jpg'
        } else {
            throw 'Expected a valid PNG or JPEG image.'
        }
        [pscustomobject]@{
            Width = $image.Width
            Height = $image.Height
            Bytes = (Get-Item -LiteralPath $Path).Length
            Extension = $extension
        }
    } finally {
        if ($bitmap) { $bitmap.Dispose() }
        if ($image) { $image.Dispose() }
        if ($stream) { $stream.Dispose() }
    }
}

function Save-DemoImage {
    param(
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][uri]$Url
    )
    $temporaryPath = $null
    try {
        if ($Name -notmatch '^[a-z0-9-]+$') { throw 'Invalid asset name.' }
        if ($Url.Scheme -ne 'https') { throw 'Only HTTPS URLs are allowed.' }
        $existingFiles = @(Get-ChildItem -LiteralPath $imageDirectory -File |
            Where-Object { $_.BaseName -eq $Name })
        if ($existingFiles.Count -gt 0) {
            foreach ($file in $existingFiles) {
                $info = Get-ValidatedImageInfo -Path $file.FullName
                Write-Host ("Preserved: {0}" -f $file.Name)
                [pscustomobject]@{
                    Name = $Name; File = $file.Name; Status = 'Existing; preserved'
                    Width = $info.Width; Height = $info.Height; Bytes = $info.Bytes
                    KiB = [math]::Round($info.Bytes / 1KB, 2)
                    Url = $Url.AbsoluteUri; Error = $null
                }
            }
            return
        }
        $temporaryPath = Join-Path $imageDirectory (
            '.{0}-{1}.download' -f $Name, [guid]::NewGuid().ToString('N'))
        Write-Host ("Downloading: {0}" -f $Name)
        $response = Invoke-WebRequest -Uri $Url.AbsoluteUri -OutFile $temporaryPath `
            -PassThru -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 25 -ErrorAction Stop
        $contentType = [string]$response.Headers['Content-Type']
        if ($contentType -match '(?i)text/html|application/xhtml\+xml') {
            throw ("The server returned HTML: {0}" -f $contentType)
        }
        $info = Get-ValidatedImageInfo -Path $temporaryPath
        $destination = Join-Path $imageDirectory ($Name + $info.Extension)
        # This overload refuses to overwrite, including files created mid-download.
        [System.IO.File]::Move($temporaryPath, $destination)
        $temporaryPath = $null
        Write-Host ("Validated: {0} ({1} x {2}, {3} bytes)" -f
            ([IO.Path]::GetFileName($destination)), $info.Width, $info.Height, $info.Bytes)
        [pscustomobject]@{
            Name = $Name; File = [IO.Path]::GetFileName($destination)
            Status = 'Downloaded; validated'
            Width = $info.Width; Height = $info.Height; Bytes = $info.Bytes
            KiB = [math]::Round($info.Bytes / 1KB, 2)
            Url = $Url.AbsoluteUri; Error = $null
        }
    } catch {
        $message = $_.Exception.Message
        Write-Warning ("Asset '{0}' failed: {1}" -f $Name, $message)
        [pscustomobject]@{
            Name = $Name; File = $null; Status = 'Failed'
            Width = $null; Height = $null; Bytes = $null; KiB = $null
            Url = $Url.AbsoluteUri; Error = $message
        }
    } finally {
        if ($temporaryPath -and [System.IO.File]::Exists($temporaryPath)) {
            [System.IO.File]::Delete($temporaryPath)
        }
    }
}

# Each request is separate and failure does not prevent subsequent downloads.
$results = @(
    Save-DemoImage -Name 'ps5' -Url 'https://store.sony.co.nz/on/demandware.static/-/Sites-sony-master-catalog/default/dw1b537bbb/images/PLAYSTATION5W/PLAYSTATION5W.png'
    Save-DemoImage -Name 'controller' -Url 'https://gmedia.playstation.com/is/image/SIEPDC/dualsense-controller-image-block-01-ps5-26jun20?fmt=png-alpha&wid=600'
    Save-DemoImage -Name 'headset' -Url 'https://resource.logitechg.com/w_600,c_limit,q_auto,f_png/d_transparent.gif/content/dam/gaming/en/products/pro-x/pro-headset-gallery-1.png'
    Save-DemoImage -Name 'keyboard' -Url 'https://resource.logitechg.com/w_600,c_limit,q_auto,f_png/d_transparent.gif/content/dam/gaming/en/products/pro-keyboard/pro-clicky-gallery-1.png'
    Save-DemoImage -Name 'mouse' -Url 'https://resource.logitechg.com/w_600,c_limit,q_auto,f_png/d_transparent.gif/content/dam/gaming/en/non-braid/hyjal-g502-hero/2025/g502-hero-mouse-top-angle-gallery-1.png'
    Save-DemoImage -Name 'switch' -Url 'https://pisces.bbystatic.com/image2/BestBuy_US/images/products/6470/6470923_sd.jpg;maxHeight=600;maxWidth=600'
    Save-DemoImage -Name 'xbox' -Url 'https://assets.xboxservices.com/assets/d3/b8/d3b82872-cea1-4f26-81c8-c8da49a27362.jpg?n=Xbox-Wireless-Controller_Image-Hero-1084_White_1920x831_01.jpg'
    Save-DemoImage -Name 'monitor' -Url 'https://dlcdnwebimgs.asus.com/gain/45d87ea6-4e9a-4510-8a7f-d9954b0c0e64/w692'
)
$results | Format-Table Name, File, Status, Width, Height, Bytes, KiB -AutoSize
$reportPath = Join-Path $PSScriptRoot (
    'image-download-report-{0}-{1}.json' -f (Get-Date -Format 'yyyyMMdd-HHmmss'), [guid]::NewGuid().ToString('N').Substring(0,8))
[IO.File]::WriteAllText($reportPath, ($results | ConvertTo-Json -Depth 4))
Write-Host ("Report: {0}" -f $reportPath)
