# Deja el vigilante del Radar arrancando solo, sin ventana, al iniciar sesión en Windows.
#   pwsh -File scripts/radar-vigilante-instalar.ps1            # instala y arranca
#   pwsh -File scripts/radar-vigilante-instalar.ps1 -Quitar    # lo para y lo quita
param([switch]$Quitar)
$ErrorActionPreference = 'Stop'
$nombre = 'Locodea - Radar de contenido'
if ($Quitar) {
  Stop-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $nombre -Confirm:$false
  "Quitado: $nombre"; return
}
$node = (Get-Command node).Source
$guion = Join-Path $PSScriptRoot 'radar-vigilante.mjs'
$usuario = "$env:USERDOMAIN\$env:USERNAME"
$accion = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless `"$node`" `"$guion`""
$inicio = New-ScheduledTaskTrigger -AtLogOn -User $usuario
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew
$quien = New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $inicio -Settings $ajustes -Principal $quien -Force | Out-Null
Start-ScheduledTask -TaskName $nombre
"Instalado y en marcha: $nombre"
