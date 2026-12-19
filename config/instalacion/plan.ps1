$CarpetaDelPlan = $PSScriptRoot
. (Join-Path $CarpetaDelPlan 'requisitos.ps1')

function Leer-Bajadas {
	[IO.File]::ReadAllText((Join-Path $CarpetaDelPlan 'bajadas.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
}

function Carpeta-De-Nzc { [Environment]::ExpandEnvironmentVariables((Leer-Bajadas).carpeta) }

function Megas([double]$Valor) { [math]::Max(1, [math]::Round($Valor)) }

function Buscar-Chrome([string[]]$Rutas) {
	if (-not $Rutas) {
		$Rutas = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Google\Chrome\Application\chrome.exe' }
		foreach ($raiz in 'HKEY_CURRENT_USER', 'HKEY_LOCAL_MACHINE') {
			$valor = (Get-ItemProperty -LiteralPath "Registry::$raiz\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" -ErrorAction SilentlyContinue).'(default)'
			if ($valor) { $Rutas += $valor.Trim('"') }
		}
	}
	$Rutas | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
}

function Hay-Terminal { [bool](Get-AppxPackage -Name Microsoft.WindowsTerminal -ErrorAction SilentlyContinue) }

function Leer-Extras { @((Leer-Bajadas).extras) }

function Megas-De-Extra([string]$Id) { ((Leer-Bajadas).bajadas | Where-Object { $_.cuando -eq $Id } | Measure-Object -Property megas -Sum).Sum }

function Bajada-Instalada($Bajada, [string]$Carpeta, [string]$Version) {
	if (-not $Bajada.destino) { return $false }
	$marca = if ($Bajada.marca) { $Bajada.marca } else { '.nzc-pieza' }
	Test-Path -LiteralPath (Join-Path (Join-Path $Carpeta $Bajada.destino.Replace('{version}', $Version)) $marca)
}

function Version-Activa([string]$Carpeta) {
	$puntero = Join-Path $Carpeta 'actual.txt'
	if (-not (Test-Path -LiteralPath $puntero)) { return '' }
	"$(Get-Content -LiteralPath $puntero -TotalCount 1)".Trim()
}

function Extra-Instalado([string]$Id, [string]$Carpeta, [string]$Version) {
	$piezas = @((Leer-Bajadas).bajadas | Where-Object { $_.cuando -eq $Id -and $_.destino })
	if (-not $piezas) { return $false }
	foreach ($b in $piezas) { if (-not (Bajada-Instalada $b $Carpeta $Version)) { return $false } }
	$true
}

function Megas-Necesarios($Bajadas, [string]$Carpeta, [string]$Version) {
	$faltan = @($Bajadas | Where-Object { $_ -and -not (Bajada-Instalada $_ $Carpeta $Version) })
	if (-not $faltan) { return 0 }
	[math]::Ceiling(($faltan | Measure-Object -Property disco -Sum).Sum + ($faltan | Measure-Object -Property megas -Maximum).Maximum)
}

function Nombres-De-Extras([string[]]$Ids) {
	$nombres = @(Leer-Extras | Where-Object { $Ids -contains $_.id } | ForEach-Object { $_.nombre })
	if ($nombres.Count -le 1) { return "$($nombres -join '')" }
	"$(($nombres | Select-Object -First ($nombres.Count - 1)) -join ', ') y $($nombres[-1])"
}

function Piezas-Del-Plan([string[]]$Extras = @(), [string[]]$Instalados = @(), [string]$Navegador = '', [bool]$ConTerminal, [switch]$Revisar) {
	$todas = @((Leer-Bajadas).bajadas)
	$porPreguntar = if ($Revisar) { @(Leer-Extras | Where-Object { $Instalados -notcontains $_.id } | ForEach-Object { $_.id }) } else { @() }
	$conNavegador = ($Extras + $Instalados + $porPreguntar) -contains 'navegador'
	$casosChrome = @()
	if ($conNavegador -and $Navegador -eq 'instalar') { $casosChrome += 'instalar-chrome' }
	if ($conNavegador -and $Navegador -eq 'pruebas') { $casosChrome += 'sin-chrome' }
	$nucleo = @($todas | Where-Object { $_.cuando -eq 'siempre' -or (-not $ConTerminal -and $_.cuando -eq 'sin-terminal') })
	$deExtras = { param($ids) @($todas | Where-Object { $ids -contains $_.cuando -or ($ids -contains 'navegador' -and $casosChrome -contains $_.cuando) }) }
	$elegidas = @(& $deExtras $Extras)
	$preguntadas = @(& $deExtras $porPreguntar)
	if (-not ($Extras -contains 'navegador') -and $Instalados -contains 'navegador') { $elegidas += @($todas | Where-Object { $casosChrome -contains $_.cuando }) }
	[pscustomobject]@{ Nucleo = $nucleo; Elegidas = $elegidas; Preguntadas = $preguntadas; Bajan = @($nucleo + $elegidas); ConNavegador = $conNavegador }
}

function Instalacion-Anterior([string]$Casa = $env:USERPROFILE, [string]$Ubicacion = 'Environment', [string]$Npm = (Join-Path $env:APPDATA 'npm')) {
	$datos = Join-Path $Casa '.organizacion-agentica'
	$binViejo = Join-Path $datos 'bin'
	$normal = { param($r) ([Environment]::ExpandEnvironmentVariables($r)).TrimEnd('\').ToLowerInvariant() }
	$registro = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($Ubicacion)
	$path = if ($registro) { try { [string]$registro.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) } finally { $registro.Close() } } else { '' }
	$linea = @($path -split ';' | Where-Object { $_ -and (& $normal $_) -eq (& $normal $binViejo) }) | Select-Object -First 1
	$atajos = @(foreach ($n in 'nzc.cmd', 'nzc') {
		$ruta = Join-Path $binViejo $n
		if ((Test-Path -LiteralPath $ruta -PathType Leaf) -and ((Get-Content -LiteralPath $ruta -Raw) -match 'config[\\/]lanzador[\\/]nzc\.mjs')) { $ruta }
	})
	$nombrar = [System.Collections.Generic.List[string]]::new()
	$hooks = try { (& git config --global --get core.hooksPath 2>$null) -join '' } catch { '' }
	if ($hooks -match '[\\/]config[\\/]git-hooks[\\/]?$') { $nombrar.Add("los hooks de Git de todos tus repositorios (core.hooksPath = $hooks): se quitan con git config --global --unset core.hooksPath") }
	$ajustesClaude = Join-Path $Casa '.claude\settings.json'
	if ((Test-Path -LiteralPath $ajustesClaude) -and ((Get-Content -LiteralPath $ajustesClaude -Raw) -match 'config[\\/]+claude-code[\\/]+(frenar-claves|recordar-odd)\.mjs')) { $nombrar.Add("los hooks de nzc-shell en Claude Code (frenar-claves y recordar-odd, en $ajustesClaude): se quitan borrando sus entradas UserPromptSubmit y SessionStart") }
	$handy = Join-Path $datos 'handy'
	if (Test-Path -LiteralPath (Join-Path $handy 'handy.exe')) { $nombrar.Add("el dictado anterior, en ${handy}, con su regla del cortafuegos: se quita cerrando Handy, borrando esa carpeta y la regla «Handy sin internet (organizacion agentica)» de ese programa, como administrador") }
	if (-not $linea -and -not $atajos -and -not $nombrar.Count) { return $null }
	if (Test-Path -LiteralPath (Join-Path $Npm 'node_modules\@earendil-works\pi-coding-agent')) { $nombrar.Add('Pi en tu npm global: si no lo usas aparte, se quita con npm uninstall -g @earendil-works/pi-coding-agent') }
	[pscustomobject]@{ Linea = $linea; Atajos = $atajos; Carpeta = $binViejo; Nombrar = @($nombrar) }
}

function Armar-Plan([string]$Version, [string]$Carpeta, $Git, [string[]]$Extras = @(), [string[]]$Instalados = @(), [ValidateSet('', 'equipo', 'instalar', 'pruebas', 'propio')][string]$Navegador = '', [bool]$ConTerminal, $Libre, $Anterior, [switch]$Revisar) {
	$piezas = Piezas-Del-Plan -Extras $Extras -Instalados $Instalados -Navegador $Navegador -ConTerminal $ConTerminal -Revisar:$Revisar
	$nucleo = @($piezas.Nucleo); $elegidas = @($piezas.Elegidas); $preguntadas = @($piezas.Preguntadas); $conNavegador = $piezas.ConNavegador
	$filas = $nucleo + $elegidas + $preguntadas
	$ancho = ($filas | ForEach-Object { $_.nombre.Length } | Measure-Object -Maximum).Maximum
	$lugarDe = { param($b) if ($b.lugar) { "$($b.lugar)" } else { "$($b.destino.Replace('{version}', $Version))\" } }
	$anchoLugar = ($filas | ForEach-Object { (& $lugarDe $_).Length } | Measure-Object -Maximum).Maximum
	$fila = { param($b) '  {0}  {1,6}  {2}  {3}' -f $b.nombre.PadRight($ancho), "$(Megas $b.megas) MB", (& $lugarDe $b).PadRight($anchoLugar), $b.para }
	$suma = { param($lista) [math]::Round(($lista | Measure-Object -Property megas -Sum).Sum) }
	$bajan = $nucleo + $elegidas
	$fueraDelEquipo = @($bajan | Where-Object { $_.lugar })

	"Plan de instalación de nzc-shell $Version"
	''
	'Requisitos:'
	"  Git $($Git.Version), con su bash: está"
	if ($conNavegador) {
		switch ($Navegador) {
			'equipo' { '  Google Chrome: está' }
			'instalar' { if ($Revisar -and ($Extras + $Instalados) -notcontains 'navegador') { '  Google Chrome: no está; si eliges el navegador del agente, se ofrece instalarlo' } else { '  Google Chrome: no está; se instala con el instalador oficial de Google' } }
			'pruebas' { '  Google Chrome: no está; en su lugar baja Chrome for Testing, solo para nzc-shell' }
			'propio' { '  Google Chrome: no está; se usa el Chrome for Testing que ya está en la carpeta' }
			default { '  Google Chrome: no está; el navegador del agente no se usa sin él' }
		}
	}
	if ($ConTerminal) { '  Windows Terminal: está' } else { '  Windows Terminal: no está; baja el portátil, solo para nzc-shell' }
	''
	"El núcleo, unos $(& $suma $nucleo) MB, todo dentro de ${Carpeta}:"
	$nucleo | ForEach-Object { & $fila $_ }
	''
	if ($elegidas) {
		"Extras elegidos, unos $(& $suma $elegidas) MB$(if ($fueraDelEquipo) { ", dentro de esa carpeta salvo $(($fueraDelEquipo | ForEach-Object { $_.nombre }) -join ', ')" }):"
		$elegidas | ForEach-Object { & $fila $_ }
	} elseif (-not $Revisar) { 'Extras: ninguno elegido; se suman cuando quieras volviendo a correr el instalador.' }
	if ($Instalados) { "Ya instalados, se mantienen: $(Nombres-De-Extras $Instalados)." }
	if ($preguntadas) {
		if ($elegidas -or $Instalados) { '' }
		'Extras, cada uno con su pregunta al instalar (s o n):'
		$preguntadas | ForEach-Object { & $fila $_ }
	}
	''
	$conFirma = @(($bajan + $preguntadas) | Where-Object { $_.firma })
	$huellas = if ($conFirma) { "Cada bajada se comprueba con su huella antes de usarla; $(($conFirma | ForEach-Object { "$($_.nombre), con la firma de $($_.firma)" }) -join ', ')." } else { 'Cada bajada se comprueba con su huella antes de usarla.' }
	if ($Revisar) { $huellas } else { "En total baja unos $(& $suma $bajan) MB. $huellas" }
	$necesarios = Megas-Necesarios $bajan $Carpeta $Version
	$hay = if ($Libre -and $null -ne $Libre.Megas) { " en $($Libre.Disco) (hay $($Libre.Megas) MB)" } else { ' (no se pudo leer cuánto hay en ese disco)' }
	if ($Revisar) { "Espacio: el núcleo necesita unos $necesarios MB libres$hay; con todos los extras, unos $(Megas-Necesarios ($bajan + $preguntadas) $Carpeta $Version) MB." }
	elseif ($Libre -and $null -ne $Libre.Megas -and $Libre.Megas -lt $necesarios) { "Espacio: necesita unos $necesarios MB libres en $($Libre.Disco) y hay $($Libre.Megas) MB: faltan $($necesarios - $Libre.Megas) MB." }
	else { "Espacio: necesita unos $necesarios MB libres$hay." }
	''
	if ($Anterior) {
		'Hay una instalación anterior de nzc-shell, hecha desde un clon del repositorio.'
		if ($Anterior.Linea -or $Anterior.Atajos) {
			'  Se quita al instalar, porque con ella nzc abriría la versión vieja:'
			if ($Anterior.Linea) { "    * la línea $($Anterior.Linea) del PATH de tu usuario" }
			if ($Anterior.Atajos) { "    * los atajos nzc de $($Anterior.Carpeta)" }
		}
		if ($Anterior.Nombrar) {
			'  Queda, por si lo usas fuera de nzc-shell:'
			$Anterior.Nombrar | ForEach-Object { "    * $_" }
		}
		''
	}
	'Fuera de esa carpeta cambia solo:'
	'  * una línea en el PATH de tu usuario, para el comando nzc'
	$bajan | Where-Object { $_.fuera } | ForEach-Object { "  * $($_.fuera)" }
	$preguntadas | Where-Object { $_.fuera } | ForEach-Object {
		$extra = if ($_.cuando -eq 'instalar-chrome') { 'navegador' } else { $_.cuando }
		"  * si eliges $(Nombres-De-Extras @($extra)): $($_.fuera)"
	}
	if ($ConTerminal) { '  * un perfil aparte de nzc-shell en Windows Terminal, sin tocar tus ajustes' }
	'No cambia:'
	"  * tus programas y sus versiones ($(if ($conNavegador -and $Navegador -eq 'equipo') { 'Git, Node.js, Claude Code y Chrome' } else { 'Git, Node.js y Claude Code' })), ni su configuración"
	'  * tus cuentas de IA: se conectan dentro de nzc-shell'
	'Sin telemetría.'
	'Para quitarlo todo después: nzc desinstalar.'
}
