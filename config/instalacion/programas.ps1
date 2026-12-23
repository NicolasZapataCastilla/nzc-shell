. (Join-Path $PSScriptRoot 'plan.ps1')

$MarcaDeNzc = '.nzc-shell'
$FichaDePieza = '.nzc-pieza'

function Probar-Carpeta([string]$Carpeta) {
	$marca = Join-Path $Carpeta $MarcaDeNzc
	if (Test-Path -LiteralPath $Carpeta) {
		$item = Get-Item -LiteralPath $Carpeta -Force
		if (-not $item.PSIsContainer) { return "$Carpeta existe y no es una carpeta: no se toca." }
		if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { return "$Carpeta es un enlace a otra carpeta: no se usa." }
		$yo = [Security.Principal.WindowsIdentity]::GetCurrent()
		$dueno = (Get-Acl -LiteralPath $Carpeta).GetOwner([Security.Principal.SecurityIdentifier])
		$administradores = New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')
		if ($dueno -ne $yo.User -and -not ($dueno -eq $administradores -and $yo.Groups -contains $administradores)) {
			return "$Carpeta es de otra cuenta ($($dueno.Translate([Security.Principal.NTAccount]))): no se usa."
		}
		if (-not (Test-Path -LiteralPath $marca) -and @(Get-ChildItem -LiteralPath $Carpeta -Force).Count) {
			return "$Carpeta ya existe y no es de nzc-shell (no tiene su marca): no se toca."
		}
	}
	New-Item -ItemType Directory -Force -Path $Carpeta | Out-Null
	if (-not (Test-Path -LiteralPath $marca)) { [IO.File]::WriteAllText($marca, "nzc-shell`n", (New-Object Text.UTF8Encoding($false))) }
}

function Probar-Firma([string]$Ruta, [string]$Firmante) {
	$firma = Get-AuthenticodeSignature -LiteralPath $Ruta
	if ($firma.Status -ne 'Valid' -or -not $firma.SignerCertificate) { return $false }
	$nombre = [regex]::Escape($Firmante)
	[bool]($firma.SignerCertificate.Subject -match "(^|,\s*)(CN|O)=`"?$nombre`"?(\s*,|$)")
}

function Pieza-Esta([string]$Destino, [string]$Id, [string]$Huella) {
	try {
		$ficha = [IO.File]::ReadAllText((Join-Path $Destino $FichaDePieza)) | ConvertFrom-Json
		$ficha.id -eq $Id -and $ficha.huella -eq $Huella
	} catch { $false }
}

function Resultado([bool]$Ok, [string]$Mensaje) { [pscustomobject]@{ Ok = $Ok; Mensaje = $Mensaje } }

function Instalar-Zip([string]$Id, [string]$Url, [string]$Sha256, [string]$CarpetaDelZip, [string]$Destino, [string]$Cache) {
	if (Pieza-Esta $Destino $Id $Sha256) { return Resultado $true "${Id}: ya está" }
	New-Item -ItemType Directory -Force -Path $Cache | Out-Null
	$zip = Join-Path $Cache "$Id-$PID.zip"
	$trabajo = "$Destino.armando-$PID"
	try {
		try { Invoke-WebRequest -Uri $Url -OutFile $zip -UseBasicParsing }
		catch { return Resultado $false "${Id}: no se pudo bajar ($($_.Exception.Message))" }
		$huella = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
		if ($huella -ne $Sha256) { return Resultado $false "${Id}: la huella no coincide ($huella); no se usa" }
		if (Test-Path -LiteralPath $trabajo) { Remove-Item -LiteralPath $trabajo -Recurse -Force }
		New-Item -ItemType Directory -Force -Path $trabajo | Out-Null
		$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
		& $tar -xf $zip -C $trabajo 2>$null
		$contenido = if ($CarpetaDelZip) { Join-Path $trabajo $CarpetaDelZip } else { $trabajo }
		if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $contenido)) { return Resultado $false "${Id}: no se pudo descomprimir" }
		[IO.File]::WriteAllText((Join-Path $contenido $FichaDePieza), "{`"id`":`"$Id`",`"huella`":`"$Sha256`"}`n", (New-Object Text.UTF8Encoding($false)))
		$viejo = "$Destino.viejo-$PID"
		if (Test-Path -LiteralPath $Destino) { [IO.Directory]::Move($Destino, $viejo) }
		[IO.Directory]::Move($contenido, $Destino)
		if (Test-Path -LiteralPath $viejo) { Remove-Item -LiteralPath $viejo -Recurse -Force }
		Resultado $true "${Id}: instalado, huella comprobada"
	} finally {
		Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
		if (Test-Path -LiteralPath $trabajo) { Remove-Item -LiteralPath $trabajo -Recurse -Force -ErrorAction SilentlyContinue }
	}
}

function Instalar-GoogleChrome($Bajada, [string]$Cache) {
	New-Item -ItemType Directory -Force -Path $Cache | Out-Null
	$instalador = Join-Path $Cache 'chrome_installer.exe'
	try {
		try { Invoke-WebRequest -Uri $Bajada.url -OutFile $instalador -UseBasicParsing }
		catch { return Resultado $false "Google Chrome: no se pudo bajar su instalador ($($_.Exception.Message))" }
		if (-not (Probar-Firma $instalador $Bajada.firma)) { return Resultado $false "Google Chrome: el instalador bajado no tiene la firma de $($Bajada.firma); no se usa" }
		$proceso = Start-Process -FilePath $instalador -ArgumentList '/silent', '/install' -Wait -PassThru
		$chrome = Buscar-Chrome
		if (-not $chrome) { return Resultado $false "Google Chrome: su instalador terminó (código $($proceso.ExitCode)) pero Chrome no aparece" }
		Resultado $true "Google Chrome: instalado en $chrome, firma de $($Bajada.firma) comprobada"
	} finally { Remove-Item -LiteralPath $instalador -Force -ErrorAction SilentlyContinue }
}

function Instalar-Programas([string]$Raiz, [string]$Carpeta, [string]$Version, [string]$Navegador, [string[]]$Extras = @(), [switch]$SinTerminal) {
	$problema = Probar-Carpeta $Carpeta
	if ($problema) { Write-Host "  $problema" -ForegroundColor Red; return $false }
	$bajadas = (Leer-Bajadas).bajadas
	$deId = { param($id) $bajadas | Where-Object { $_.id -eq $id } | Select-Object -First 1 }
	$cache = Join-Path $Carpeta 'cache'
	$todo = $true
	$alRecibo = { param($tipo, [string[]]$datos) & (Join-Path $carpetaNode 'node.exe') (Join-Path $Raiz 'config\instalacion\recibo.mjs') anotar $Carpeta $tipo @datos | Out-Null }
	$anotar = { param($r, $inicio) Write-Host "  $(if (-not $r.Ok) { '✖ ' })$($r.Mensaje) ($([math]::Round(((Get-Date) - $inicio).TotalSeconds, 1)) s)" -ForegroundColor $(if ($r.Ok) { 'Green' } else { 'Red' }) }

	$node = & $deId 'node'
	$carpetaNode = Join-Path $Carpeta ($node.destino.Replace('{version}', $Version))
	$inicio = Get-Date
	$r = Instalar-Zip -Id $node.id -Url $node.url -Sha256 $node.sha256 -CarpetaDelZip $node.carpetaDelZip -Destino $carpetaNode -Cache $cache
	& $anotar $r $inicio
	if (-not $r.Ok) { return $false }

	$heredadas = Get-ChildItem Env: | Where-Object { $_.Name -match '^(NODE_OPTIONS|NODE_PATH|npm_config_.*|COREPACK_.*)$' }
	$heredadas | ForEach-Object { Remove-Item "Env:$($_.Name)" }
	try {
		$argumentos = @((Join-Path $Raiz 'config\instalacion\programas.mjs'), $Carpeta, $Version)
		if ($Extras) { $argumentos += "--extras=$($Extras -join ',')" }
		if ($Extras -contains 'navegador' -and $Navegador -eq 'pruebas') { $argumentos += '--chrome-para-pruebas' }
		if ($SinTerminal) { $argumentos += '--sin-terminal' }
		& (Join-Path $carpetaNode 'node.exe') @argumentos | ForEach-Object { Write-Host $_ }
		if ($LASTEXITCODE -ne 0) { $todo = $false }
	} finally { $heredadas | ForEach-Object { Set-Item "Env:$($_.Name)" $_.Value } }

	if ($Extras -contains 'navegador' -and $Navegador -eq 'instalar') {
		$inicio = Get-Date
		$r = Instalar-GoogleChrome (& $deId 'chrome-equipo') $cache
		& $anotar $r $inicio
		if (-not $r.Ok) { $todo = $false }
		else { & $alRecibo chrome @() }
	}
	if ($Extras -contains 'dictado') {
		$inicio = Get-Date
		$handy = Join-Path $Carpeta (& $deId 'dictado').destino
		& (Join-Path $Raiz 'config\entorno\handy\instalar.ps1') -Destino $handy
		& $anotar (Resultado (Test-Path (Join-Path $handy 'handy.exe')) 'dictado (Handy)') $inicio
		if (-not (Test-Path (Join-Path $handy 'handy.exe'))) { $todo = $false }
		$regla = 'Handy sin internet (organizacion agentica)'
		$programa = Join-Path $handy 'handy.exe'
		if ((netsh advfirewall firewall show rule name="$regla" verbose | Out-String) -match [regex]::Escape($programa)) { & $alRecibo cortafuegos @("nombre=$regla", "programa=$programa") }
	}
	$todo
}
