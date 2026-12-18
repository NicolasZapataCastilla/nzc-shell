$GitMinimo = [version]'2.31.0'
$EnlaceGit = 'https://git-scm.com/downloads/win'

function Probar-Git {
	$ErrorActionPreference = 'Continue'
	$falta = "Git para Windows $GitMinimo o más nuevo, con su Git Bash: $EnlaceGit"
	$git = Get-Command git -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
	if (-not $git) { return [pscustomobject]@{ Ok = $false; Version = $null; Bash = $null; Falta = $falta } }
	$salida = "$(& $git.Source --version 2>$null)"
	if ($salida -notmatch '(\d+)\.(\d+)\.(\d+)') {
		return [pscustomobject]@{ Ok = $false; Version = $null; Bash = $null; Falta = "$falta (no se pudo leer la versión de $($git.Source))" }
	}
	$version = [version]"$($Matches[1]).$($Matches[2]).$($Matches[3])"
	if ($version -lt $GitMinimo) {
		return [pscustomobject]@{ Ok = $false; Version = "$version"; Bash = $null; Falta = "$falta (hay $version)" }
	}
	$exec = "$(& $git.Source --exec-path 2>$null)".Trim() -replace '/', '\'
	$raiz = if ($exec) { Split-Path (Split-Path (Split-Path $exec)) } else { $null }
	$bash = if ($raiz) { @('bin\bash.exe', 'usr\bin\bash.exe') | ForEach-Object { Join-Path $raiz $_ } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1 }
	if (-not $bash) {
		return [pscustomobject]@{ Ok = $false; Version = "$version"; Bash = $null; Falta = "el Git Bash de Git para Windows (el Git de $($git.Source) no lo trae): $EnlaceGit" }
	}
	[pscustomobject]@{ Ok = $true; Version = "$version"; Bash = $bash; Falta = $null }
}

function Espacio-Libre([string]$Ruta) {
	try {
		$disco = [IO.Path]::GetPathRoot([IO.Path]::GetFullPath($Ruta))
		$megas = [math]::Floor((New-Object IO.DriveInfo($disco)).AvailableFreeSpace / 1MB)
		[pscustomobject]@{ Disco = $disco; Megas = $megas }
	} catch { [pscustomobject]@{ Disco = ''; Megas = $null } }
}
