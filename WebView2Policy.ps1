# Registry operation only. Never run CC Switch or copy plugin files elevated.
param(
    [Parameter(Mandatory=$true)][ValidateSet('Enable','Disable')][string]$Action,
    [Parameter(Mandatory=$true)][string]$ExpectedUser
)
$ErrorActionPreference = 'Stop'
if ([System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value -ne $ExpectedUser) { exit 11 }
$dir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'CCSwitch-Glass\extension'
if ($dir.Contains(',') -or $dir.Contains('"')) { exit 12 }
$flags = '--embedded-browser-webview-enable-extension --load-extension="' + $dir + '"'
$reg = 'Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
$name = 'cc-switch.exe'
if ($Action -eq 'Enable') {
    foreach ($file in @('manifest.json','glass.js','glass.css','library.js','gallery.js','wallpaper.js','decoder.js','folder.js','catalog-worker.js','workshop.json')) {
        if (-not (Test-Path -LiteralPath (Join-Path $dir $file) -PathType Leaf)) { exit 13 }
    }
    foreach ($hive in @([Microsoft.Win32.Registry]::LocalMachine,[Microsoft.Win32.Registry]::CurrentUser)){
        $item=$hive.OpenSubKey($reg)
        if ($null -ne $item) {
            try {
                foreach ($id in @('*','com.ccswitch.desktop',$name)) {
                    $entry=$item.GetValue($id)
                    if ($null -ne $entry -and !($hive -eq [Microsoft.Win32.Registry]::CurrentUser -and $id -eq $name -and $entry -ceq $flags)) { exit 14 }
                }
            } finally { $item.Dispose() }
        }
    }
    $item=[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($reg)
    try {
        $prior=$item.GetValue($name)
        if ($null -ne $prior -and $prior -cne $flags){ exit 14 }
        $item.SetValue($name,$flags,[Microsoft.Win32.RegistryValueKind]::String)
        if ($item.GetValue($name) -cne $flags) { exit 15 }
    } finally { $item.Dispose() }
} else {
    $item=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($reg,$true)
    if ($null -ne $item) {
        try {
            $prior=$item.GetValue($name)
            if ($null -ne $prior -and $prior -cne $flags){ exit 14 }
            if ($prior -ceq $flags) { $item.DeleteValue($name,$false) }
        } finally { $item.Dispose() }
    }
}
exit 0
