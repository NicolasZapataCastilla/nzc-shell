param([string]$Destino = "$env:USERPROFILE\.organizacion-agentica\handy")

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Version = '0.10.0'
$Instalador = "Handy_${Version}_x64-setup.exe"
$UrlInstalador = "https://github.com/cjpais/Handy/releases/download/v$Version/$Instalador"
$HuellaInstalador = 'd4c02386d6b4b2a8ef8e53a7ce5c6c417d554005e91b3529def3920e0e786d03'
$Modelo = 'parakeet-tdt-0.6b-v3-Q8_0.gguf'
$UrlModelo = "https://huggingface.co/handy-computer/parakeet-tdt-0.6b-v3-gguf/resolve/85ac09ea12fc4b1112fa76810059364bc6adc9de/$Modelo"
$HuellaModelo = '5859f77944efcd8eafa23a6350731960b2b55b2203df51f319665c807d802cc7'
$Regla = 'Handy sin internet (organizacion agentica)'

function Huella([string]$Ruta) { (Get-FileHash -Algorithm SHA256 $Ruta).Hash.ToLower() }

function Descargar([string]$Url, [string]$Ruta, [string]$Esperada) {
	if ((Test-Path $Ruta) -and (Huella $Ruta) -eq $Esperada) { Write-Host "    Ya estaba y es correcto: $(Split-Path $Ruta -Leaf)"; return }
	Write-Host "    Descargando $(Split-Path $Ruta -Leaf)..."
	Invoke-WebRequest -Uri $Url -OutFile $Ruta -UseBasicParsing
	$h = Huella $Ruta
	if ($h -ne $Esperada) { Remove-Item $Ruta -Force; throw "La huella de $(Split-Path $Ruta -Leaf) no coincide ($h). No se instala nada." }
	Write-Host "    Huella verificada."
}

Write-Host "  Dictado: cerrando Handy si estaba abierto desde $Destino"
Get-Process handy -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Destino, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force
Start-Sleep -Seconds 1

Write-Host "  Dictado: instalador de Handy v$Version"
$Temporal = Join-Path $env:TEMP 'handy-instalar'
New-Item -ItemType Directory -Force $Temporal | Out-Null
$RutaInstalador = Join-Path $Temporal $Instalador
Descargar $UrlInstalador $RutaInstalador $HuellaInstalador

Write-Host "  Dictado: instalando en modo portátil en $Destino"
$p = Start-Process -FilePath $RutaInstalador -ArgumentList '/S', '/PORTABLE', "/D=$Destino" -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "El instalador terminó con código $($p.ExitCode)." }
if (-not ((Get-Content (Join-Path $Destino 'portable') -ErrorAction SilentlyContinue) -like 'Handy Portable Mode*')) { throw 'No quedó en modo portátil.' }

Write-Host "  Dictado: modelo de voz en español"
$Modelos = Join-Path $Destino 'Data\models'
New-Item -ItemType Directory -Force $Modelos | Out-Null
Descargar $UrlModelo (Join-Path $Modelos $Modelo) $HuellaModelo

Write-Host "  Dictado: ajustes de nzc-shell"
$Ajustes = Join-Path $Destino 'Data\settings_store.json'
if (Test-Path $Ajustes) { Copy-Item $Ajustes "$Ajustes.anterior" -Force }
Copy-Item (Join-Path $PSScriptRoot 'settings_store.json') $Ajustes -Force

Write-Host "  Dictado: regla del cortafuegos que le cierra internet a Handy"
$Programa = Join-Path $Destino 'handy.exe'
function ExisteRegla { (netsh advfirewall firewall show rule name="$Regla" verbose | Out-String) -match [regex]::Escape($Programa) }
if (ExisteRegla) {
	Write-Host '    La regla ya existe.'
} else {
	$Comando = "New-NetFirewallRule -DisplayName '$Regla' -Direction Outbound -Program '$Programa' -Action Block -Profile Any | Out-Null"
	$Admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
	if ($Admin) { Invoke-Expression $Comando }
	else {
		Write-Host '    Windows va a pedir permiso de administrador para crear la regla.'
		$Codificado = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($Comando))
		try { Start-Process powershell -Verb RunAs -Wait -ArgumentList '-NoProfile', '-EncodedCommand', $Codificado }
		catch { Write-Warning "Se canceló el permiso de administrador: $($_.Exception.Message)" }
	}
	if (ExisteRegla) { Write-Host '    Regla creada.' }
	else { Write-Warning 'No se creó la regla del firewall. Handy funciona igual, pero sin el bloqueo de internet.' }
}

Remove-Item $Temporal -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "  Dictado: listo; Handy se abre y se cierra junto con nzc-shell."
