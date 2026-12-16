$ErrorActionPreference = "Stop"
$launcher = $PSScriptRoot
$repo = Split-Path $launcher -Parent
$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "Victor.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path $launcher "Victor.cmd"
$shortcut.WorkingDirectory = $repo
$shortcut.IconLocation = Join-Path $launcher "victor.ico"
$shortcut.WindowStyle = 1
$shortcut.Description = "Start Victor"
$shortcut.Save()
Write-Output "Victor is on the desktop: $shortcutPath"
