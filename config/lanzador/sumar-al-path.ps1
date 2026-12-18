param(
	[Parameter(Mandatory = $true)][string]$Carpeta,
	[string]$Ubicacion = 'Environment'
)

$ErrorActionPreference = 'Stop'
$registro = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($Ubicacion)
try {
	$actual = [string]$registro.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
	$normal = { param($r) ([Environment]::ExpandEnvironmentVariables($r)).TrimEnd('\').ToLowerInvariant() }
	$buscada = & $normal $Carpeta
	$entradas = @($actual -split ';' | Where-Object { $_ })
	if ($entradas | Where-Object { (& $normal $_) -eq $buscada }) { 'ya estaba'; return }
	$sinSeparador = $actual -eq '' -or $actual.EndsWith(';')
	$nuevo = if ($sinSeparador) { "$actual$Carpeta" } else { "$actual;$Carpeta" }
	$registro.SetValue('Path', $nuevo, [Microsoft.Win32.RegistryValueKind]::ExpandString)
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
if ($sinSeparador) { 'sumada sin separador' } else { 'sumada' }
