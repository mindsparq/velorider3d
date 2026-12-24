# ReForge Studio — hardware probe (Windows PowerShell 5+). Read-only.
$cpu  = Get-CimInstance Win32_Processor | Select-Object -First 1
$ramG = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
$gpus = Get-CimInstance Win32_VideoController | Select-Object Name, AdapterRAM, DriverVersion
$disk = Get-PSDrive -Name ((Get-Location).Drive.Name) | Select-Object Free

Write-Host "== ReForge Studio system probe =="
Write-Host ("CPU:  {0} ({1} threads)" -f $cpu.Name.Trim(), $cpu.NumberOfLogicalProcessors)
Write-Host ("RAM:  {0} GB" -f $ramG)
foreach ($g in $gpus) { Write-Host ("GPU:  {0}  driver {1}" -f $g.Name, $g.DriverVersion) }
Write-Host ("Disk free: {0} GB" -f [math]::Round($disk.Free / 1GB, 1))
Write-Host ""

$integrated = ($gpus.Name -join ';') -match 'Intel|UHD|Iris|Vega|Radeon\(TM\) Graphics'
Write-Host "== Recommendation (heuristic; confirm by profiling) =="
if ($ramG -lt 8) {
  Write-Host "- Tier: VERY LOW. Godot 4 Compatibility renderer or Three.js. Avoid Unity editor."
} elseif ($integrated -or $ramG -lt 16) {
  Write-Host "- Tier: LOW. Godot 4 (Compatibility; Mobile if Vulkan OK) recommended. Unity 6 URP-Low workable."
} else {
  Write-Host "- Tier: MEDIUM+. Godot 4 Forward+ or Unity 6 URP both fine."
}
Write-Host "- See skills\reforge-studio\references\06-engine-choice-budget-pc.md"
