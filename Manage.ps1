param([ValidateSet('Enable','Disable','Stage','Status','Launch')][string]$Action='Status')
$ErrorActionPreference='Stop'
$base=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'CCSwitch-Glass'
$dir=Join-Path $base 'extension'
$flags='--embedded-browser-webview-enable-extension --load-extension="' + $dir + '"'
$reg='HKEY_CURRENT_USER\Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
$name='cc-switch.exe'
$app=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\CC Switch\cc-switch.exe'
$prior=[Microsoft.Win32.Registry]::GetValue($reg,$name,$null)
if ($Action -eq 'Status') {
    [pscustomobject]@{
        Version=if(Test-Path -LiteralPath $app){(Get-Item -LiteralPath $app).VersionInfo.ProductVersion}
        PolicyEnabled=($prior -ceq $flags)
        OtherPolicy=($null -ne $prior -and $prior -cne $flags)
        ExtensionDirectory=$dir
        Running=[bool](Get-Process -Name 'cc-switch' -ErrorAction SilentlyContinue)
    }
    return
}
if ($null -ne $prior -and $prior -cne $flags) { throw 'Existing CC Switch arguments were left untouched.' }
if ($Action -ne 'Disable') {
    if (-not (Test-Path -LiteralPath $app -PathType Leaf)) { throw 'CC Switch was not found.' }
    if ($dir.Contains(',')) { throw 'Extension path cannot contain a comma.' }
    foreach ($path in @($base,$dir)) {
        if(Test-Path -LiteralPath $path) {
            if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected folder link.' }
        } else { [void][IO.Directory]::CreateDirectory($path) }
    }
    foreach ($file in @('glass.css','decoder.js','Mediabunny-LICENSE.txt','library.js','gallery.js','catalog-worker.js','wallpaper.js','glass.js','manifest.json')) {
        $source=Join-Path $PSScriptRoot ('extension\'+$file)
        $dest=Join-Path $dir $file
        if ($source -ieq $dest) { continue }
        if ((Test-Path -LiteralPath $dest) -and ((Get-Item -LiteralPath $dest -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected file link.' }
        Copy-Item -LiteralPath $source -Destination $dest -Force
        if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { throw 'Copy verification failed.' }
    }
    $steam=(Get-ItemProperty -LiteralPath 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
    $workshop=''
    if ($steam) {
        $folders=@($steam)
        $vdf=Join-Path $steam 'steamapps\libraryfolders.vdf'
        if (Test-Path -LiteralPath $vdf) {
            foreach ($line in (Get-Content -LiteralPath $vdf -Encoding UTF8)) {
                if($line -match '"path"\s+"([^"]+)"'){ $folders+=$Matches[1].Replace('\\','\') }
            }
        }
        foreach($folder in $folders) {
            if ($folder -notmatch '^[A-Za-z]:[\\/]') { continue }
            $candidate=Join-Path $folder 'steamapps\workshop\content\431960'
            if (Test-Path -LiteralPath $candidate -PathType Container) {
                $workshop=(Get-Item -LiteralPath $candidate).FullName
                break
            }
        }
    }
    $hint=Join-Path $dir 'folder.js'
    if ((Test-Path -LiteralPath $hint) -and ((Get-Item -LiteralPath $hint -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected link.' }
    $content='globalThis.CCGWorkshop = '+(ConvertTo-Json -InputObject $workshop -Compress)+';'
    [IO.File]::WriteAllText($hint,$content,[Text.UTF8Encoding]::new($false))
    $demo=Join-Path $dir 'demo.js'
    if ((Test-Path -LiteralPath $demo) -and ((Get-Item -LiteralPath $demo -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Unexpected link.'}
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'test\demo.js') -Destination $demo -Force
    & (Join-Path $PSScriptRoot 'BuildGallery.ps1') -Workshop $workshop -Destination $dir
    if ($Action -eq 'Stage') { return }
    if ($Action -eq 'Launch') {
        if (Get-Process -Name 'cc-switch' -ErrorAction SilentlyContinue) { throw 'Quit CC Switch from the system tray first.' }
        if ($env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS) { throw 'Other WebView2 arguments are already set.' }
        $start=New-Object System.Diagnostics.ProcessStartInfo
        $start.FileName=$app
        $start.WorkingDirectory=Split-Path -Parent $app
        $start.UseShellExecute=$false
        $start.EnvironmentVariables['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS']=$flags
        [void][Diagnostics.Process]::Start($start)
        return
    }
    if ($prior -ceq $flags) { Write-Output 'Enabled. Files refreshed.'; return }
} elseif ($null -eq $prior) { Write-Output 'Policy already disabled.'; return }
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$policy=Join-Path $PSScriptRoot 'WebView2Policy.ps1'
$exe=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments='-NoProfile -NonInteractive -File "'+$policy+'" -Action '+$Action+' -ExpectedUser '+$sid
$admin=Start-Process -FilePath $exe -Verb RunAs -WindowStyle Hidden -ArgumentList $arguments -Wait -PassThru
if ($admin.ExitCode -ne 0) { throw ("Could not change the CC Switch policy. Exit code " + $admin.ExitCode) }
$after=[Microsoft.Win32.Registry]::GetValue($reg,$name,$null)
if (($Action -eq 'Enable' -and $after -cne $flags) -or ($Action -eq 'Disable' -and $null -ne $after)) { throw 'Policy check failed.' }
Write-Output ($Action+' completed. The change applies to the next full start of CC Switch.')
