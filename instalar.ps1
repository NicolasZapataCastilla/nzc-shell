param(
	[switch]$SoloRevisar,
	[string[]]$RutasChrome,
	[string]$CarpetaPi = (Join-Path $env:USERPROFILE '.organizacion-agentica\agent'),
	[string]$CarpetaPerfil = (Join-Path $env:LOCALAPPDATA 'Microsoft\Windows Terminal\Fragments\OrganizacionAgentica'),
	[double]$MegasLibres = -1
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if ([Environment]::Is64BitOperatingSystem -and -not [Environment]::Is64BitProcess) {
	Write-Host 'Este PowerShell es de 32 bits: el instalador sigue en el de 64 bits.' -ForegroundColor Yellow
	$argumentos = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
	foreach ($opcion in $PSBoundParameters.GetEnumerator()) {
		if ($opcion.Value -is [switch]) { if ($opcion.Value) { $argumentos += "-$($opcion.Key)" } }
		else { $argumentos += "-$($opcion.Key)", $opcion.Value }
	}
	& (Join-Path $env:WINDIR 'sysnative\WindowsPowerShell\v1.0\powershell.exe') @argumentos
	exit $LASTEXITCODE
}
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Raiz = $PSScriptRoot
$Marca = '__NZC_SHELL__'

$Tiempos = New-Object Collections.Generic.List[object]
$Reloj = $null
function Cerrar-Paso {
	if (-not $script:Reloj) { return }
	$segundos = $script:Reloj.Elapsed.TotalSeconds
	$script:Tiempos.Add([pscustomobject]@{ Paso = $script:PasoActual; Segundos = $segundos })
	Write-Host ('  Tardó {0:0.0} s' -f $segundos) -ForegroundColor DarkGray
	$script:Reloj = $null
}
function Paso([string]$Texto) {
	Cerrar-Paso
	Write-Host ''; Write-Host $Texto -ForegroundColor Cyan
	$script:PasoActual = $Texto
	$script:Reloj = [Diagnostics.Stopwatch]::StartNew()
}
function Bien([string]$Texto) { Write-Host "  $Texto" -ForegroundColor Green }
function Aviso([string]$Texto) { Write-Host "  $Texto" -ForegroundColor Yellow }
function Tiene([string]$Programa) { [bool](Get-Command $Programa -ErrorAction SilentlyContinue) }
function Leer([string]$Ruta) { [IO.File]::ReadAllText($Ruta, [Text.Encoding]::UTF8) }
function Escribir([string]$Ruta, [string]$Texto) { [IO.File]::WriteAllText($Ruta, $Texto, (New-Object Text.UTF8Encoding($false))) }
function Nativo([scriptblock]$Bloque) {
	$antes = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
	try { & $Bloque 2>&1 | ForEach-Object { "$_" } } finally { $ErrorActionPreference = $antes }
}
function Anotar-En-Recibo([string]$Tipo, [string[]]$Datos) {
	$r = (Nativo { node (Join-Path $Raiz 'config\instalacion\recibo.mjs') anotar $carpetaNzc $Tipo @Datos }) -join ' '
	if ($LASTEXITCODE -ne 0) { Aviso "No quedó en el recibo ($r): al desinstalar, quítalo a mano" }
}
function CopiarSiFalta([string]$Origen, [string]$Destino) {
	if (Test-Path $Destino) { return $false }
	Copy-Item $Origen $Destino; return $true
}

. (Join-Path $Raiz 'config\instalacion\plan.ps1')
function Preguntar([string]$Texto) {
	$respuesta = Read-Host $Texto
	if ($null -eq $respuesta) { return '' }
	$respuesta.Trim().ToLowerInvariant()
}
$git = Probar-Git
if (-not $git.Ok) {
	Write-Host "Falta $($git.Falta)." -ForegroundColor Red
	Write-Host 'No se instaló nada. Instálalo, cierra y abre la terminal, y vuelve a correr este instalador.'
	exit 1
}
$version = ((Leer (Join-Path $Raiz 'package.json')) | ConvertFrom-Json).version
$carpetaNzc = Carpeta-De-Nzc
$extras = @(Leer-Extras)
$instalados = @($extras | Where-Object { Extra-Instalado $_.id $carpetaNzc $version } | ForEach-Object { $_.id })
$versionEnUso = Version-Activa $carpetaNzc
$elegidos = @()
if ($versionEnUso -and $versionEnUso -ne $version) {
	$elegidos = @($extras | Where-Object { $instalados -notcontains $_.id -and (Extra-Instalado $_.id $carpetaNzc $versionEnUso) } | ForEach-Object { $_.id })
	if ($elegidos) { Write-Host "Se mantienen los extras de la versión ${versionEnUso}: $(Nombres-De-Extras $elegidos)." }
}
$hayChrome = [bool](Buscar-Chrome $RutasChrome)
$cft = (Leer-Bajadas).bajadas | Where-Object { $_.id -eq 'chrome' }
$cftPropio = Bajada-Instalada $cft $carpetaNzc $version
$navegador = if ($hayChrome) { 'equipo' } elseif ($cftPropio) { 'propio' } else { 'instalar' }
if ($SoloRevisar) {
	if ($navegador -eq 'instalar') {
		Write-Host "Si eliges el navegador del agente y falta Google Chrome, se ofrece instalarlo y, si no lo quieres, $($cft.nombre) ($(Megas $cft.megas) MB) dentro de la carpeta de nzc-shell. El plan muestra la primera opción."
	}
} else {
	$porPreguntar = @($extras | Where-Object { $instalados -notcontains $_.id -and $elegidos -notcontains $_.id })
	if ($porPreguntar) {
		Write-Host 'nzc-shell trae un núcleo (el agente, su memoria y la búsqueda web) y extras que eliges ahora. Para cada uno, escribe s para sumarlo o n para no.'
		foreach ($extra in $porPreguntar) {
			Write-Host "  Extra: $($extra.pregunta) (unos $(Megas (Megas-De-Extra $extra.id)) MB)."
			if ((Preguntar "¿Sumar $($extra.nombre)? s o n") -eq 's') { $elegidos += $extra.id }
		}
	}
	if (($elegidos + $instalados) -contains 'navegador' -and $navegador -eq 'instalar') {
		Write-Host 'Falta Google Chrome: el navegador del agente lo necesita.' -ForegroundColor Yellow
		if ((Preguntar '¿Instalar Google Chrome en el equipo, con el instalador oficial de Google? Escribe s para sí o n para no') -ne 's') {
			Write-Host "Como alternativa, nzc-shell puede bajar $($cft.nombre) ($(Megas $cft.megas) MB) dentro de su carpeta, solo para nzc-shell, sin instalarlo en el equipo."
			if ((Preguntar '¿Bajar Chrome for Testing? Escribe s para sí o n para no') -eq 's') { $navegador = 'pruebas' }
			else {
				Write-Host 'Sin Google Chrome ni Chrome for Testing, el navegador del agente no se instala; el resto sí.' -ForegroundColor Yellow
				$elegidos = @($elegidos | Where-Object { $_ -ne 'navegador' })
				$navegador = ''
			}
		}
	}
}
Write-Host ''
$conTerminal = Hay-Terminal
$libre = if ($MegasLibres -ge 0) { [pscustomobject]@{ Disco = (Espacio-Libre $carpetaNzc).Disco; Megas = [math]::Floor($MegasLibres) } } else { Espacio-Libre $carpetaNzc }
$anterior = Instalacion-Anterior
Armar-Plan -Version $version -Carpeta $carpetaNzc -Git $git -Extras $elegidos -Instalados $instalados -Navegador $navegador -ConTerminal $conTerminal -Libre $libre -Anterior $anterior -Revisar:$SoloRevisar | ForEach-Object { Write-Host $_ }
Write-Host ''
if ($SoloRevisar) {
	Write-Host 'Modo revisión: no se bajó ni se cambió nada.' -ForegroundColor Green
	exit 0
}
$necesarios = Megas-Necesarios (Piezas-Del-Plan -Extras $elegidos -Instalados $instalados -Navegador $navegador -ConTerminal $conTerminal).Bajan $carpetaNzc $version
if ($null -ne $libre.Megas -and $libre.Megas -lt $necesarios) {
	Write-Host "Falta espacio en $($libre.Disco): libera unos $($necesarios - $libre.Megas) MB y vuelve a correr este instalador." -ForegroundColor Red
	Write-Host 'No se instaló nada.'
	exit 1
}
if ((Preguntar '¿Instalar? Escribe s para instalar o n para salir') -ne 's') {
	Write-Host 'No se instaló nada.'
	exit 0
}
$conExtras = $elegidos + $instalados
Bien "Sí: se instala el núcleo$(if ($conExtras) { " con $(Nombres-De-Extras $conExtras)" } else { ', sin extras' })."

Write-Host "nzc-shell ${version}: instalando en $carpetaNzc" -ForegroundColor Cyan
$enTerminal = $conTerminal
$relojTotal = [Diagnostics.Stopwatch]::StartNew()

. (Join-Path $Raiz 'config\instalacion\programas.ps1')
Paso "1. Programas propios, en $carpetaNzc"
if (-not (Instalar-Programas -Raiz $Raiz -Carpeta $carpetaNzc -Version $version -Navegador $navegador -Extras $conExtras -SinTerminal:(-not $enTerminal))) {
	Write-Host ''
	Write-Host 'No quedó todo instalado: mira el mensaje de arriba y vuelve a correr este instalador (lo que ya está no se vuelve a bajar).' -ForegroundColor Red
	exit 1
}
$env:Path = "$(Join-Path $carpetaNzc "versiones\$version\node");$env:Path"

Paso "2. El código de la versión $version"
if (-not (Test-Path (Join-Path $Raiz 'memoriam\pi\package.json'))) {
	Write-Host '  Memoriam no llegó con el clon: trayéndola...'
	Nativo { git -C $Raiz submodule update --init } | Out-Null
	if ($LASTEXITCODE -ne 0) { throw 'No se pudo traer Memoriam. Revisa la conexión a internet y vuelve a correr.' }
}
$versionesMjs = Join-Path $Raiz 'config\instalacion\versiones.mjs'
$copia = (Nativo { node $versionesMjs copiar $Raiz $carpetaNzc $version }) -join ' '
if ($LASTEXITCODE -ne 0) {
	Write-Host "  No se pudo copiar el código: $copia" -ForegroundColor Red
	exit 1
}
Bien "Copiado: $copia"
$activa = (Nativo { node $versionesMjs activar $carpetaNzc $version }) -join ' '
if ($LASTEXITCODE -ne 0) {
	Write-Host "  $activa" -ForegroundColor Red
	if ($LASTEXITCODE -eq 3) {
		Remove-Item -LiteralPath (Join-Path $carpetaNzc "versiones\$version") -Recurse -Force -ErrorAction SilentlyContinue
		Write-Host '  Se borró lo que se instaló de esta versión.' -ForegroundColor Red
	}
	Write-Host 'No se cambió nada fuera de la carpeta de nzc-shell.' -ForegroundColor Red
	exit 1
}
Bien "Comprobada: $activa"
$CodigoBarras = (Join-Path $carpetaNzc "versiones\$version\nzc-shell") -replace '\\', '/'

Paso "3. Carpeta de Pi de nzc-shell: $CarpetaPi"
New-Item -ItemType Directory -Force -Path (Join-Path $CarpetaPi 'themes'), (Join-Path $CarpetaPi 'agents') | Out-Null
$ajustes = Join-Path $CarpetaPi 'settings.json'
$memoriamPi = "$CodigoBarras/memoriam/pi"
if (Test-Path $ajustes) {
	$texto = Leer $ajustes
	$json = $texto | ConvertFrom-Json
	$antes = @($json.packages)
	$nuevos = @()
	foreach ($p in $antes) {
		if ($p -isnot [string] -or $p.StartsWith('npm:')) { $nuevos += $p }
		elseif ($p -match '/memoriam/pi$') { $nuevos += $memoriamPi }
		elseif (Test-Path (Join-Path $p 'extensions\explorador.ts')) { $nuevos += $CodigoBarras }
		elseif (-not (Test-Path $p)) { $nuevos += $CodigoBarras }
		else { $nuevos += $p }
	}
	if (-not ($nuevos -contains $memoriamPi)) { $nuevos = @($nuevos[0]) + $memoriamPi + @($nuevos | Select-Object -Skip 1) }
	if (-not ($nuevos -contains $CodigoBarras)) { $nuevos += $CodigoBarras }
	if (($antes -join '|') -ne ($nuevos -join '|')) {
		Copy-Item $ajustes "$ajustes.antes-de-instalar" -Force
		$json.packages = $nuevos
		Escribir $ajustes ($json | ConvertTo-Json -Depth 20)
		Bien 'settings.json ya existía: rutas de los paquetes corregidas (copia en settings.json.antes-de-instalar)'
	} else { Bien 'settings.json ya existía con las rutas de esta carpeta' }
} else {
	Escribir $ajustes ((Leer (Join-Path $Raiz 'config\entorno\settings.json')).Replace($Marca, $CodigoBarras))
	Bien 'settings.json nuevo, con las rutas de esta carpeta'
}
Copy-Item (Join-Path $Raiz 'config\entorno\themes\tokyonight.json') (Join-Path $CarpetaPi 'themes\') -Force
$copiados = 0
if (CopiarSiFalta (Join-Path $Raiz 'config\entorno\keybindings.json') (Join-Path $CarpetaPi 'keybindings.json')) { $copiados++ }
if (CopiarSiFalta (Join-Path $Raiz 'config\pi\mcp.json') (Join-Path $CarpetaPi 'mcp.json')) { $copiados++ }
if (CopiarSiFalta (Join-Path $Raiz 'config\pi\web-search.json') (Join-Path $CarpetaPi 'web-search.json')) { $copiados++ }
Get-ChildItem (Join-Path $Raiz 'config\entorno\agents\*.md') | ForEach-Object {
	if (CopiarSiFalta $_.FullName (Join-Path $CarpetaPi "agents\$($_.Name)")) { $copiados++ }
}
Bien "Tema al día; $copiados archivo(s) nuevos (lo que ya estaba no se pisa)"
$claves = (Nativo { node (Join-Path $Raiz 'config\pi\completar-claves.mjs') $CarpetaPi }) -join ' '
if ($LASTEXITCODE -eq 0) { Bien $claves } else { Aviso "No se pudieron completar las claves: $claves" }
$puestos = (Nativo { node (Join-Path $Raiz 'config\pi\actualizar-puestos.mjs') $CarpetaPi }) -join ' '
if ($LASTEXITCODE -eq 0) { Bien $puestos } else { Aviso "No se pudieron revisar los puestos: $puestos" }

$perfilMjs = Join-Path $Raiz 'config\windows-terminal\perfil.mjs'
$inicioDelPerfil = Join-Path $carpetaNzc 'bin\iniciar.ps1'
if ($enTerminal) {
	Paso "6. Windows Terminal: perfil aparte ($CarpetaPerfil)"
	$registroLetras = 'Software\Microsoft\Windows NT\CurrentVersion\Fonts'
	$conJetBrains = @("HKCU:\$registroLetras", "HKLM:\$registroLetras") | Where-Object { (Test-Path $_) -and ((Get-Item $_).GetValueNames() -like 'JetBrains Mono*') }
	$letra = if ($conJetBrains) { 'JetBrains Mono' } else { 'Cascadia Mono' }
	$perfil = (Nativo { node $perfilMjs fragmento $CarpetaPerfil $letra $inicioDelPerfil }) -join ' '
	if ($LASTEXITCODE -ne 0) { Aviso "No se pudo escribir el perfil: $perfil" }
	else {
		Bien "Perfil «Organización agéntica» $perfil, con la letra $letra. Tus ajustes de Windows Terminal no cambian."
		Anotar-En-Recibo fragmento "carpeta=$CarpetaPerfil"
	}
} else {
	$lugarDe = { param($id) Join-Path $carpetaNzc (((Leer-Bajadas).bajadas | Where-Object { $_.id -eq $id }).destino) }
	$carpetaTerminal = & $lugarDe 'terminal'
	Paso "6. Windows Terminal portátil ($carpetaTerminal)"
	$portatil = (Nativo { node $perfilMjs portatil $carpetaTerminal (& $lugarDe 'letra') $inicioDelPerfil }) -join ' '
	if ($LASTEXITCODE -ne 0) { Aviso "No quedó listo el Windows Terminal portátil: $portatil" }
	else { Bien "Portátil, solo para nzc-shell: $portatil" }
}

Paso '10. El comando nzc (abre nzc-shell desde cualquier terminal)'
$bin = Join-Path $carpetaNzc 'bin'
$atajos = (Nativo { node (Join-Path $Raiz 'config\lanzador\instalar-nzc.mjs') $bin }) -join ' '
if ($LASTEXITCODE -ne 0) { Aviso "No se crearon los atajos: $atajos" }
else {
	Bien "Atajos en ${bin}: $atajos"
	$path = (Nativo { powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Raiz 'config\lanzador\sumar-al-path.ps1') -Carpeta $bin }) -join ' '
	if ($LASTEXITCODE -ne 0) { Aviso "No se pudo sumar $bin al PATH: $path" }
	elseif ($path -match 'ya estaba') { Bien 'La carpeta ya estaba en el PATH del usuario' }
	else {
		Bien 'Carpeta sumada al PATH del usuario: nzc funciona en las terminales que se abran desde ahora'
		Anotar-En-Recibo path @("entrada=$bin", "separador=$(if ($path -match 'sin separador') { 'no' } else { 'si' })")
	}
	if (-not (($env:Path -split ';') -contains $bin)) { $env:Path = "$env:Path;$bin" }
}
if ($anterior -and ($anterior.Linea -or $anterior.Atajos)) {
	if ($anterior.Linea) {
		$quitada = (Nativo { powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Raiz 'config\lanzador\quitar-del-path.ps1') -Carpeta $anterior.Linea }) -join ' '
		if ($LASTEXITCODE -ne 0) { Aviso "No se pudo quitar la línea anterior $($anterior.Linea) del PATH: $quitada" }
		else { Bien "Quitada del PATH la línea de la instalación anterior: $($anterior.Linea)" }
	}
	foreach ($a in $anterior.Atajos) { Remove-Item -LiteralPath $a -Force -ErrorAction SilentlyContinue }
	if ($anterior.Atajos) {
		if (-not @(Get-ChildItem -LiteralPath $anterior.Carpeta -Force -ErrorAction SilentlyContinue).Count) { Remove-Item -LiteralPath $anterior.Carpeta -Force -ErrorAction SilentlyContinue }
		Bien "Quitados los atajos nzc de la instalación anterior, en $($anterior.Carpeta)"
	}
}

Cerrar-Paso
Write-Host ''
Write-Host 'Lo que tardó cada paso:'
foreach ($t in $Tiempos) { Write-Host ('  {0,6:0.0} s  {1}' -f $t.Segundos, $t.Paso) }
Write-Host ('  {0,6:0.0} s  en total' -f $relojTotal.Elapsed.TotalSeconds)
Write-Host ''
Write-Host 'nzc-shell quedó instalado.' -ForegroundColor Green
Write-Host 'Falta, a mano:'
Write-Host "  * Conecta al menos una cuenta de IA, dentro de nzc-shell: /ayuda, Modelos, Conectar una cuenta$(if ($conExtras -contains 'claude') { ' (para Claude, elige Claude)' })."
if ($enTerminal) { Write-Host '  * Abre nzc-shell: en Windows Terminal, la flecha junto a las pestañas y "Organización agéntica"; o escribe nzc en una terminal nueva.' }
else { Write-Host '  * Abre nzc-shell: escribe nzc en una terminal nueva (PowerShell, por ejemplo); se abre en su propia ventana.' }
