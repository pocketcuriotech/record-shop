# Removes the record shop. Your crates and bins, in .crate-digger, are left alone.
$dest = Join-Path $env:LOCALAPPDATA 'RecordShop'
if (-not $env:LOCALAPPDATA -or -not (Test-Path (Join-Path $dest 'launcher.py'))) { Write-Host 'Record Shop is not installed.'; exit 0 }
foreach ($place in 'Desktop', 'Programs') {
    $link = Join-Path ([Environment]::GetFolderPath($place)) 'Record Shop.lnk'
    if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
}
Remove-Item -LiteralPath $dest -Recurse -Force
if (Test-Path $dest) { Write-Host 'Some files are in use. Close the shop and run this again.' } else { Write-Host 'Record Shop is removed. Your crates and bins are still saved.' }
