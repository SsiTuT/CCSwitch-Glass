# Create a private local index of covers. Do not load or run Wallpaper Engine projects.
param([string]$Workshop,[Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$output=Join-Path $Destination 'workshop.json'
if ((Test-Path -LiteralPath $output) -and ((Get-Item -LiteralPath $output -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Unexpected link.'}
function Read-CoverThumbnail([string]$FilePath) {
    $image=$null; $bmp=$null; $context=$null; $stream=$null
    try {
        $image=[Drawing.Image]::FromFile($FilePath)
        $width=480; $height=270
        $scale=[Math]::Max($width/$image.Width,$height/$image.Height)
        $bmp=[Drawing.Bitmap]::new($width,$height)
        $context=[Drawing.Graphics]::FromImage($bmp)
        $context.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $w=[int][Math]::Ceiling($image.Width*$scale)
        $h=[int][Math]::Ceiling($image.Height*$scale)
        $context.DrawImage($image,[int](($width-$w)/2),[int](($height-$h)/2),$w,$h)
        $stream=[IO.MemoryStream]::new()
        $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Jpeg)
        return 'data:image/jpeg;base64,'+[Convert]::ToBase64String($stream.ToArray())
    } finally {
        foreach($obj in @($context,$bmp,$image,$stream)) { if($null -ne $obj){$obj.Dispose()} }
    }
}
$records=@()
if($Workshop -and (Test-Path -LiteralPath $Workshop -PathType Container)) {
    $records=@(foreach($sub in (Get-ChildItem -LiteralPath $Workshop -Directory | Sort-Object Name -Descending)){
        if($sub.Name -notmatch '^\d+$' -or ($sub.Attributes -band [IO.FileAttributes]::ReparsePoint)){continue}
        try {
            $json=Get-Item -LiteralPath (Join-Path $sub.FullName 'project.json')
            if ($json.Attributes -band [IO.FileAttributes]::ReparsePoint) {continue}
            $meta=Get-Content -Raw -LiteralPath $json.FullName -Encoding UTF8 | ConvertFrom-Json
            $preview=[string]$meta.preview
            if($preview -notmatch '^[^\\/:]+[.](jpg|jpeg|png|gif|bmp)$'){continue}
            $img=Get-Item -LiteralPath (Join-Path $sub.FullName $preview)
            if ($img.Attributes -band [IO.FileAttributes]::ReparsePoint) {continue}
            $format=([string]$meta.type).ToUpperInvariant()
            if ($format -ne 'VIDEO' -or ([string]$meta.file) -notmatch '\.(mp4|m4v|mov|mkv|webm)$') { continue }
            $tags=@($meta.tags | Where-Object {$_ -is [string] -and $_.Length -gt 0 -and $_.Length -le 45})
            if(!$tags.Count){$tags=@('Unspecified')}
            [pscustomobject]@{
                id='we:'+$sub.Name
                format=$format
                tags=$tags
                label=[string]$meta.title
                cover=Read-CoverThumbnail $img.FullName
            }
        } catch { Write-Verbose 'Cover unavailable.' }
    })
}
$data=ConvertTo-Json -InputObject $records -Depth 4 -Compress
[IO.File]::WriteAllText($output,$data,[Text.UTF8Encoding]::new($false))
if ((Split-Path $Destination -Leaf) -eq 'extension' -and $Destination -ne (Join-Path $PSScriptRoot 'extension')) {
    # The offline preview opens directly on the gallery. Keep all personal media out of source control.
    $preview=Join-Path (Split-Path $Destination -Parent) 'Gallery.html'
    if ((Test-Path -LiteralPath $preview) -and ((Get-Item -LiteralPath $preview -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Unexpected link.'}
    $html=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Preview.html'))
    $html=$html.Replace('<script src="test/demo.js"></script>',('<script type="application/json" id="ccg-catalog">'+$data.Replace('<','\u003c')+'</script><script src="extension/demo.js"></script>'))
    [IO.File]::WriteAllText($preview,$html,[Text.UTF8Encoding]::new($false))
}
Write-Output ("Indexed {0} local covers" -f $records.Count)
