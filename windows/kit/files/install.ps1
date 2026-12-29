# Installs the record shop for the current Windows user. No administrator rights needed.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$from = $PSScriptRoot
$dest = Join-Path $env:LOCALAPPDATA 'RecordShop'
$py = Join-Path $dest 'python'
$version = '3.13.17'

try {
    if (-not [Environment]::Is64BitOperatingSystem) { throw 'This needs a 64-bit version of Windows.' }
    New-Item -ItemType Directory -Force -Path $dest | Out-Null

    if (-not (Test-Path (Join-Path $py 'pythonw.exe'))) {
        Write-Host 'Downloading Python from python.org (about 11 MB)...'
        $zip = Join-Path $env:TEMP "record-shop-python-$version.zip"
        Invoke-WebRequest -UseBasicParsing -Uri "https://www.python.org/ftp/python/$version/python-$version-embed-amd64.zip" -OutFile $zip
        Expand-Archive -Path $zip -DestinationPath $py -Force
        $sig = Get-AuthenticodeSignature (Join-Path $py 'pythonw.exe')
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notlike '*Python Software Foundation*') {
            Rename-Item $py "python-rejected-$(Get-Date -Format yyyyMMddHHmmss)"
            throw 'The Python download was damaged or not genuine. Please run this again.'
        }
    }

    Write-Host 'Setting up the shop...'
    foreach ($part in 'app', 'lib') {
        $new = Join-Path $dest "$part-new"; $now = Join-Path $dest $part; $old = Join-Path $dest "$part-previous"
        if (Test-Path $new) { Remove-Item -LiteralPath $new -Recurse -Force }
        Copy-Item -LiteralPath (Join-Path $from $part) -Destination $new -Recurse
        if (Test-Path $old) { Remove-Item -LiteralPath $old -Recurse -Force }
        if (Test-Path $now) { Move-Item -LiteralPath $now -Destination $old }
        Move-Item -LiteralPath $new -Destination $now
    }
    foreach ($file in 'launcher.py', 'icon.ico', 'uninstall.ps1', 'version.txt') { Copy-Item -LiteralPath (Join-Path $from $file) -Destination $dest -Force }

    $shell = New-Object -ComObject WScript.Shell
    foreach ($place in 'Desktop', 'Programs') {
        $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath($place)) 'Record Shop.lnk'))
        $link.TargetPath = Join-Path $py 'pythonw.exe'
        $link.Arguments = '"' + (Join-Path $dest 'launcher.py') + '"'
        $link.WorkingDirectory = $dest
        $link.IconLocation = (Join-Path $dest 'icon.ico') + ',0'
        $link.Description = 'Dig through crates of records'
        $link.Save()
    }

    Write-Host ''
    Write-Host 'Done! Record Shop is on your desktop and in the Start menu. Opening it now...' -ForegroundColor Green
    Start-Process -FilePath (Join-Path $py 'pythonw.exe') -ArgumentList ('"' + (Join-Path $dest 'launcher.py') + '"') -WorkingDirectory $dest
    Start-Sleep -Seconds 4
}
catch {
    Write-Host ''
    Write-Host 'The install did not finish:' -ForegroundColor Red
    Write-Host $_.Exception.Message
    Write-Host 'If the shop is open, close it and try again. Otherwise, send this message to Claude.'
    exit 1
}
