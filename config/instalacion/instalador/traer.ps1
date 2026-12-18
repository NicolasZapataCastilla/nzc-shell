param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Opciones = @())

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if ([Environment]::Is64BitOperatingSystem -and -not [Environment]::Is64BitProcess) {
	& (Join-Path $env:WINDIR 'sysnative\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath @Opciones
	exit $LASTEXITCODE
}
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)

. (Join-Path $PSScriptRoot 'requisitos.ps1')
$datos = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'instalador.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
$version = $datos.version

Write-Host "Instalador de nzc-shell $version" -ForegroundColor Cyan
Write-Host ''

$git = Probar-Git
if (-not $git.Ok) {
	Write-Host "Falta $($git.Falta)." -ForegroundColor Red
	Write-Host 'No se bajó ni se cambió nada. Instálalo y vuelve a abrir este instalador.'
	exit 1
}

$temporal = [IO.Path]::GetTempPath()
$libre = Espacio-Libre $temporal
if ($null -ne $libre.Megas -and $libre.Megas -lt $datos.megasDelCodigo) {
	Write-Host "Falta espacio en $($libre.Disco): el código necesita unos $($datos.megasDelCodigo) MB y hay $($libre.Megas) MB." -ForegroundColor Red
	Write-Host 'No se bajó ni se cambió nada.'
	exit 1
}

$clon = Join-Path $temporal ("nzc-shell-$version-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
Write-Host "Para mostrarte el plan, baja el código de nzc-shell $version (unos $($datos.megasDelCodigo) MB) a una carpeta temporal, que se borra al terminar, instales o no."
$salida = 1
try {
	$reloj = [Diagnostics.Stopwatch]::StartNew()
	$antes = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
	try {
		$traer = & git -c advice.detachedHead=false clone --quiet --depth 1 --branch "v$version" --recurse-submodules --shallow-submodules $datos.repositorio $clon 2>&1 | ForEach-Object { "$_" }
		$codigoClon = $LASTEXITCODE
		$guardado = if ($codigoClon -eq 0) { "$(& git -C $clon rev-parse HEAD 2>$null)".Trim() } else { '' }
	} finally { $ErrorActionPreference = $antes }
	if ($codigoClon -ne 0) {
		Write-Host "No se pudo bajar el código de nzc-shell ${version}: $($traer -join ' ')" -ForegroundColor Red
		Write-Host 'Revisa la conexión a internet y vuelve a abrir este instalador. No se cambió nada.'
	} elseif ($guardado -ne $datos.guardado) {
		Write-Host "La versión $version que está en $($datos.repositorio) no es la que trae este instalador (guardado $guardado, se esperaba $($datos.guardado)): no se usa." -ForegroundColor Red
		Write-Host 'No se instaló nada. Baja el instalador otra vez de la página de la versión.'
	} else {
		Write-Host ('Código bajado y comprobado en {0:0.0} s.' -f $reloj.Elapsed.TotalSeconds) -ForegroundColor Green
		& (Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File (Join-Path $clon 'instalar.ps1') @Opciones
		$salida = $LASTEXITCODE
	}
} finally {
	if (Test-Path -LiteralPath $clon) {
		Remove-Item -LiteralPath $clon -Recurse -Force -ErrorAction SilentlyContinue
		if (Test-Path -LiteralPath $clon) { Write-Host "No se pudo borrar la carpeta temporal $clon; puedes borrarla tú." -ForegroundColor Yellow }
		else { Write-Host 'Carpeta temporal borrada.' }
	}
}
exit $salida
