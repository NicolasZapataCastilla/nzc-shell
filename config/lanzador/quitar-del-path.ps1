param(
	[Parameter(Mandatory = $true)][string]$Carpeta,
	[string]$Ubicacion = 'Environment',
	[switch]$SinSeparador
)

$ErrorActionPreference = 'Stop'
$registro = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($Ubicacion, $true)
if (-not $registro) { 'no estaba'; return }
try {
	$actual = [string]$registro.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
	$tipo = if ($registro.GetValueNames() -contains 'Path') { $registro.GetValueKind('Path') } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }
	$exacta = if ($SinSeparador) { $actual -eq $Carpeta -or $actual.EndsWith(";$Carpeta", [StringComparison]::Ordinal) } else { $actual.EndsWith(";$Carpeta", [StringComparison]::Ordinal) }
	if ($exacta) {
		$nuevo = $actual.Substring(0, $actual.Length - $Carpeta.Length - $(if ($SinSeparador) { 0 } else { 1 }))
	} else {
		$normal = { param($r) ([Environment]::ExpandEnvironmentVariables($r)).TrimEnd('\').ToLowerInvariant() }
		$buscada = & $normal $Carpeta
		$entradas = @($actual -split ';' | Where-Object { $_ })
		$quedan = @($entradas | Where-Object { (& $normal $_) -ne $buscada })
		if ($quedan.Count -eq $entradas.Count) { 'no estaba'; return }
		$nuevo = $quedan -join ';'
	}
	$registro.SetValue('Path', $nuevo, $tipo)
} finally { $registro.Close() }

if (-not ('AvisoEntorno' -as [type])) {
	Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class AvisoEntorno {
	[DllImport("user32.dll", CharSet = CharSet.Unicode)]
	private static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, UIntPtr wParam, string lParam, uint flags, uint timeout, out UIntPtr result);
	public static void Avisar() {
		UIntPtr r;
		SendMessageTimeout((IntPtr)0xFFFF, 0x001A, UIntPtr.Zero, "Environment", 0x0002, 2000, out r);
	}
}
'@
}
[AvisoEntorno]::Avisar()
'quitada'
