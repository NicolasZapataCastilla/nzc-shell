$lanzadorNzc = Join-Path (Split-Path $PSScriptRoot) 'lanzador\nzc.mjs'
$nodeNzc = 'node'
try {
	$raizNzc = Split-Path (Split-Path $PSScriptRoot)
	$versionNzc = (Get-Content -LiteralPath (Join-Path $raizNzc 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
	$programasNzc = $env:NZC_SHELL_CARPETA
	if (-not $programasNzc) { $programasNzc = [Environment]::ExpandEnvironmentVariables((Get-Content -LiteralPath (Join-Path $raizNzc 'config\instalacion\bajadas.json') -Raw -Encoding UTF8 | ConvertFrom-Json).carpeta) }
	$propioNzc = Join-Path $programasNzc "versiones\$versionNzc\node\node.exe"
	if (Test-Path -LiteralPath $propioNzc) { $nodeNzc = $propioNzc }
} catch {}

$condaExe = $env:CONDA_EXE
if (-not $condaExe -or -not (Test-Path $condaExe)) {
	$bat = Get-Command conda.bat -ErrorAction SilentlyContinue
	if ($bat) { $condaExe = Join-Path (Split-Path (Split-Path (Split-Path $bat.Source))) 'Scripts\conda.exe' }
}
if ($condaExe -and (Test-Path $condaExe)) {
	$global:CondaExeEntorno = $condaExe
	function global:conda {
		Remove-Item function:\conda -ErrorAction SilentlyContinue
		(& $global:CondaExeEntorno 'shell.powershell' 'hook') | Out-String | Where-Object { $_ } | Invoke-Expression
		conda @args
	}
}

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$carpetaEntorno = Join-Path $env:USERPROFILE '.organizacion-agentica'
$archivoRecientes = Join-Path $carpetaEntorno 'carpetas-recientes.json'

function Leer-Recientes {
	try {
		$datos = Get-Content -LiteralPath $archivoRecientes -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
		@($datos | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) })
	} catch { @() }
}

function Carpeta-Inicial {
	try {
		$espacios = Get-Content -LiteralPath (Join-Path $carpetaEntorno 'espacios.json') -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
		$espacio = @($espacios.proyectos | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) })[0]
		if ($espacio) { return $espacio }
	} catch {}
	$reciente = @(Leer-Recientes)[0]
	if ($reciente) { return $reciente }
	return $env:USERPROFILE
}

function Guardar-Reciente([string]$ruta) {
	$lista = @($ruta) + @(Leer-Recientes | Where-Object { $_.TrimEnd('\') -ne $ruta.TrimEnd('\') }) | Select-Object -First 8
	try {
		New-Item -ItemType Directory -Force -Path $carpetaEntorno | Out-Null
		ConvertTo-Json -InputObject @($lista) | Set-Content -LiteralPath $archivoRecientes -Encoding UTF8
	} catch {}
}

$codigoVentanaCarpeta = @'
using System;
using System.Runtime.InteropServices;
public static class VentanaCarpeta {
	[ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] private class FileOpenDialog {}
	[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IFileDialog {
		[PreserveSig] int Show(IntPtr parent);
		void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
		void SetFileTypeIndex(uint iFileType);
		void GetFileTypeIndex(out uint piFileType);
		void Advise(IntPtr pfde, out uint pdwCookie);
		void Unadvise(uint dwCookie);
		void SetOptions(uint fos);
		void GetOptions(out uint pfos);
		void SetDefaultFolder(IShellItem psi);
		void SetFolder(IShellItem psi);
		void GetFolder(out IShellItem ppsi);
		void GetCurrentSelection(out IShellItem ppsi);
		void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
		void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
		void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
		void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
		void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
		void GetResult(out IShellItem ppsi);
	}
	[ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IShellItem {
		void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
		void GetParent(out IShellItem ppsi);
		void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
	}
	[DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
	private static extern void SHCreateItemFromParsingName(string pszPath, IntPtr pbc, ref Guid riid, out IShellItem ppv);

	public static string Elegir(string titulo, string inicial, IntPtr duena) {
		IFileDialog d = (IFileDialog)new FileOpenDialog();
		uint opciones;
		d.GetOptions(out opciones);
		d.SetOptions(opciones | 0x20 | 0x40); // FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM
		d.SetTitle(titulo);
		d.SetOkButtonLabel("Elegir carpeta");
		if (!string.IsNullOrEmpty(inicial)) {
			try {
				Guid g = typeof(IShellItem).GUID;
				IShellItem carpeta;
				SHCreateItemFromParsingName(inicial, IntPtr.Zero, ref g, out carpeta);
				d.SetFolder(carpeta);
			} catch { }
		}
		if (d.Show(duena) != 0) return null; // Cancelar o cerrar
		IShellItem resultado;
		d.GetResult(out resultado);
		string ruta;
		resultado.GetDisplayName(0x80058000, out ruta); // SIGDN_FILESYSPATH
		return ruta;
	}
}
'@

function Buscar-Carpeta {
	if (-not ('VentanaCarpeta' -as [type])) {
		$dll = Join-Path $carpetaEntorno 'ventana-carpeta-2.dll'
		if (Test-Path -LiteralPath $dll) { Add-Type -LiteralPath $dll }
		else { Add-Type -TypeDefinition $codigoVentanaCarpeta -OutputAssembly $dll; Add-Type -LiteralPath $dll }
	}
	$inicial = Carpeta-Inicial
	Add-Type -AssemblyName System.Windows.Forms
	$duena = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
	try { return [VentanaCarpeta]::Elegir('Elige la carpeta donde vas a trabajar', $inicial, $duena.Handle) }
	finally { $duena.Dispose() }
}

function Elegir-Carpeta {
	$buscar = 'Buscar otra carpeta…'
	$i = 0
	while ($true) {
		$recientes = @(Leer-Recientes)
		$opciones = @($recientes) + @($buscar)
		if ($i -ge $opciones.Count) { $i = 0 }
		Clear-Host
		Write-Host ''
		Write-Host '  ✦ Organización agéntica' -ForegroundColor Blue
		Write-Host ''
		Write-Host '  ¿En qué carpeta vas a trabajar?'
		Write-Host ''
		for ($k = 0; $k -lt $opciones.Count; $k++) {
			$texto = $opciones[$k]
			if ($k -eq 0 -and $recientes.Count -gt 0) { $texto += '   (la última)' }
			if ($k -eq $i) { Write-Host ('  › ' + $texto) -ForegroundColor Cyan }
			else { Write-Host ('    ' + $texto) -ForegroundColor Gray }
		}
		Write-Host ''
		Write-Host '  ↑ ↓ para moverte · Enter para abrir' -ForegroundColor DarkGray
		$tecla = [Console]::ReadKey($true)
		switch ($tecla.Key) {
			'UpArrow' { $i = ($i - 1 + $opciones.Count) % $opciones.Count }
			'DownArrow' { $i = ($i + 1) % $opciones.Count }
			'Enter' {
				if ($opciones[$i] -ne $buscar) { return $opciones[$i] }
				$elegida = Buscar-Carpeta
				if ($elegida) { return $elegida }
			}
		}
	}
}

function Hay-OtraSesion {
	$carpeta = Join-Path $carpetaEntorno 'sesiones'
	foreach ($f in Get-ChildItem -LiteralPath $carpeta -Filter '*.json' -File -ErrorAction SilentlyContinue) {
		$id = 0
		if ([int]::TryParse($f.BaseName, [ref]$id)) {
			$proceso = Get-Process -Id $id -ErrorAction SilentlyContinue
			if ($proceso -and $proceso.ProcessName -eq 'node') { return $true }
		}
	}
	return $false
}

$aqui = (Get-Location).ProviderPath
if ($aqui.TrimEnd('\') -eq $carpetaEntorno.TrimEnd('\')) {
	$ultima = @(Leer-Recientes)[0]
	if ($ultima -and -not (Hay-OtraSesion)) {
		$elegida = $ultima
	} else {
		[Console]::CursorVisible = $false
		try {
			$elegida = Elegir-Carpeta
		} finally {
			[Console]::CursorVisible = $true
		}
	}
	Set-Location -LiteralPath $elegida
	Clear-Host
}
Guardar-Reciente (Get-Location).ProviderPath

& $nodeNzc $lanzadorNzc
