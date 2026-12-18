import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TOPE_DE_ARCHIVOS = 5000;

export function elementosPorDefecto({ env = process.env, casa = env.USERPROFILE ?? homedir() } = {}) {
	const local = env.LOCALAPPDATA ?? join(casa, "AppData", "Local");
	const roaming = env.APPDATA ?? join(casa, "AppData", "Roaming");
	const desinstalar = "Microsoft\\Windows\\CurrentVersion\\Uninstall";
	return [
		{ nombre: "Variables de la persona (PATH)", tipo: "registro", ruta: "HKCU\\Environment" },
		{ nombre: "Variables del equipo (PATH)", tipo: "registro", ruta: "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment" },
		{ nombre: "Programas de la persona", tipo: "subclaves", ruta: `HKCU\\Software\\${desinstalar}` },
		{ nombre: "Programas del equipo", tipo: "subclaves", ruta: `HKLM\\SOFTWARE\\${desinstalar}` },
		{ nombre: "Programas del equipo de 32 bits", tipo: "subclaves", ruta: `HKLM\\SOFTWARE\\WOW6432Node\\${desinstalar}` },
		{ nombre: "Letras de la persona", tipo: "registro", ruta: "HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts" },
		{ nombre: "Archivos de letras de la persona", tipo: "nombres", ruta: join(local, "Microsoft", "Windows", "Fonts") },
		{ nombre: "Arranque de la consola de comandos", tipo: "registro", ruta: "HKCU\\Software\\Microsoft\\Command Processor" },
		{ nombre: "Accesos del menú Inicio", tipo: "nombres", ruta: join(roaming, "Microsoft", "Windows", "Start Menu", "Programs") },
		{ nombre: "Escritorio", tipo: "nombres", ruta: join(casa, "Desktop") },
		{ nombre: "Perfil de Windows PowerShell", tipo: "archivo", ruta: join(casa, "Documents", "WindowsPowerShell", "Microsoft.PowerShell_profile.ps1") },
		{ nombre: "Perfil de PowerShell", tipo: "archivo", ruta: join(casa, "Documents", "PowerShell", "Microsoft.PowerShell_profile.ps1") },
		{ nombre: "Configuración de Git", tipo: "archivo", ruta: join(casa, ".gitconfig") },
		{ nombre: "Configuración de Git (.config)", tipo: "archivo", ruta: join(casa, ".config", "git", "config") },
		{ nombre: "Configuración de npm", tipo: "archivo", ruta: join(casa, ".npmrc") },
		{ nombre: "Paquetes globales de npm", tipo: "nombres", ruta: join(roaming, "npm", "node_modules") },
		{ nombre: "Ajustes de Claude Code", tipo: "archivo", ruta: join(casa, ".claude", "settings.json") },
		{ nombre: "Programas de la persona en .local", tipo: "nombres", ruta: join(casa, ".local", "bin") },
		{ nombre: "Ajustes de Pi", tipo: "archivo", ruta: join(casa, ".pi", "agent", "settings.json") },
		{ nombre: "Carpeta de Pi", tipo: "nombres", ruta: join(casa, ".pi", "agent") },
		{ nombre: "Carpeta de Engram", tipo: "nombres", ruta: join(casa, ".engram") },
		{ nombre: "Ajustes de Windows Terminal", tipo: "archivo", ruta: join(local, "Packages", "Microsoft.WindowsTerminal_8wekyb3d8bbwe", "LocalState", "settings.json") },
		{ nombre: "Fragmentos de Windows Terminal", tipo: "carpeta", ruta: join(local, "Microsoft", "Windows Terminal", "Fragments") },
	];
}

export async function tomarFoto(elementos = elementosPorDefecto()) {
	const claves = elementos.filter((e) => e.tipo === "registro" || e.tipo === "subclaves");
	const registro = claves.length > 0 ? await leerRegistro(claves) : [];
	const foto = {};
	for (const e of elementos) {
		if (e.tipo === "registro" || e.tipo === "subclaves") foto[e.nombre] = registro[claves.indexOf(e)];
		else if (e.tipo === "archivo") foto[e.nombre] = sinTropiezos(() => huellaDeArchivo(e.ruta));
		else if (e.tipo === "carpeta") foto[e.nombre] = sinTropiezos(() => huellasDeCarpeta(e.ruta));
		else if (e.tipo === "nombres") foto[e.nombre] = sinTropiezos(() => nombresDeCarpeta(e.ruta));
		else throw new Error(`tipo desconocido: ${ (e).tipo}`);
	}
	return foto;
}

export function compararFotos(antes, despues) {
	const nombres = [...Object.keys(antes), ...Object.keys(despues).filter((n) => !(n in antes))];
	return nombres
		.map((nombre) => ({ nombre, antes: antes[nombre] ?? null, despues: despues[nombre] ?? null }))
		.filter((d) => ordenado(d.antes) !== ordenado(d.despues));
}

export function describirDiferencias(diferencias) {
	if (diferencias.length === 0) return "Las dos fotos son iguales.";
	const lineas = ["Cambió lo de fuera de la carpeta:"];
	for (const { nombre, antes, despues } of diferencias) {
		lineas.push(`* ${nombre}`);
		for (const detalle of detalles(antes, despues)) lineas.push(`    ${detalle}`);
	}
	return lineas.join("\n");
}

function detalles(antes, despues) {
	if (antes === null) return ["apareció"];
	if (despues === null) return ["desapareció"];
	if (Array.isArray(antes) && Array.isArray(despues)) {
		return [
			...despues.filter((x) => !antes.includes(x)).map((x) => `nuevo: ${x}`),
			...antes.filter((x) => !despues.includes(x)).map((x) => `quitado: ${x}`),
		];
	}
	if (esObjeto(antes) && esObjeto(despues)) {
		const lineas = [];
		for (const k of Object.keys(despues)) {
			if (!(k in antes)) lineas.push(`nuevo: ${k}${valorLegible(despues[k])}`);
			else if (ordenado(antes[k]) !== ordenado(despues[k])) lineas.push(`cambió: ${k}${cambioLegible(antes[k], despues[k])}`);
		}
		for (const k of Object.keys(antes)) if (!(k in despues)) lineas.push(`quitado: ${k}${valorLegible(antes[k])}`);
		return lineas;
	}
	return ["cambió su contenido"];
}

function valorLegible(v) {
	return esObjeto(v) && "valor" in v ? ` = «${v.valor}»` : "";
}

function cambioLegible(a, b) {
	if (!esObjeto(a) || !esObjeto(b) || typeof a.valor !== "string" || typeof b.valor !== "string") return "";
	if (!a.valor.includes(";") && !b.valor.includes(";")) return `: «${a.valor}» a «${b.valor}»`;
	const antes = a.valor.split(";");
	const despues = b.valor.split(";");
	const partes = [
		...despues.filter((x) => !antes.includes(x)).map((x) => `entró «${x}»`),
		...antes.filter((x) => !despues.includes(x)).map((x) => `salió «${x}»`),
	];
	return `: ${partes.length > 0 ? partes.join(", ") : "mismas partes en otro orden"}`;
}

function esObjeto(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function ordenado(v) {
	return JSON.stringify(v, (_k, x) => (esObjeto(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
}

function sinTropiezos(leer) {
	try {
		return leer();
	} catch (error) {
		return `no se pudo leer: ${ (error).code ?? String(error)}`;
	}
}

function entrada(ruta) {
	try {
		return lstatSync(ruta);
	} catch {
		return null;
	}
}

function huellaDeArchivo(ruta) {
	const e = entrada(ruta);
	if (!e) return null;
	if (e.isSymbolicLink()) return `enlace a ${readlinkSync(ruta)}`;
	if (!e.isFile()) return "no es un archivo";
	return createHash("sha256").update(readFileSync(ruta)).digest("hex");
}

function tipoDeEntrada(ruta) {
	const e = entrada(ruta);
	if (!e) return null;
	if (e.isSymbolicLink()) return `enlace a ${readlinkSync(ruta)}`;
	return e.isDirectory() ? "carpeta" : "archivo";
}

function nombresDeCarpeta(ruta) {
	if (tipoDeEntrada(ruta) !== "carpeta") return tipoDeEntrada(ruta);
	const nombres = {};
	for (const n of readdirSync(ruta).sort()) nombres[n] = tipoDeEntrada(join(ruta, n));
	return nombres;
}

function huellasDeCarpeta(ruta) {
	if (tipoDeEntrada(ruta) !== "carpeta") return tipoDeEntrada(ruta);
	const huellas = {};
	let cuenta = 0;
	const recorrer = ( carpeta,  prefijo) => {
		for (const n of readdirSync(carpeta).sort()) {
			if (++cuenta > TOPE_DE_ARCHIVOS) {
				huellas["(más archivos que el tope)"] = String(TOPE_DE_ARCHIVOS);
				return;
			}
			const completa = join(carpeta, n);
			const relativa = prefijo ? `${prefijo}/${n}` : n;
			const tipo = tipoDeEntrada(completa);
			if (tipo === "carpeta") {
				huellas[relativa] = "carpeta";
				recorrer(completa, relativa);
			} else huellas[relativa] = tipo === "archivo" ? huellaDeArchivo(completa) : tipo;
		}
	};
	recorrer(ruta, "");
	return huellas;
}

const LEER_REGISTRO = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$tipos = @{ String = 'REG_SZ'; ExpandString = 'REG_EXPAND_SZ'; MultiString = 'REG_MULTI_SZ'; DWord = 'REG_DWORD'; QWord = 'REG_QWORD'; Binary = 'REG_BINARY' }
$raices = @{ HKCU = 'CurrentUser'; HKLM = 'LocalMachine' }
$pedidos = ConvertFrom-Json $env:NZC_FOTO_CLAVES
$salida = New-Object System.Collections.ArrayList
foreach ($p in $pedidos) {
  $resultado = $null
  try {
    $raiz, $resto = $p.ruta -split '\\', 2
    $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey($raices[$raiz], [Microsoft.Win32.RegistryView]::Registry64)
    $k = $base.OpenSubKey($resto)
    if ($k) {
      if ($p.tipo -eq 'subclaves') {
        $resultado = @($k.GetSubKeyNames() | Sort-Object)
      } else {
        $valores = New-Object System.Collections.ArrayList
        foreach ($n in $k.GetValueNames()) {
          $tipo = [string]$k.GetValueKind($n)
          $v = $k.GetValue($n, $null, 'DoNotExpandEnvironmentNames')
          if ($v -is [byte[]]) { $v = [BitConverter]::ToString($v) }
          elseif ($v -is [string[]]) { $v = $v -join [char]10 }
          else { $v = [string]$v }
          $t = $tipos[$tipo]; if (-not $t) { $t = $tipo }
          [void]$valores.Add(@{ n = $n; t = $t; v = $v })
        }
        $resultado = @{ valores = $valores.ToArray() }
      }
      $k.Close()
    }
  } catch { $resultado = "no se pudo leer: $($_.Exception.Message)" }
  [void]$salida.Add($resultado)
}
[Console]::Out.Write((ConvertTo-Json -InputObject $salida.ToArray() -Depth 6 -Compress))
`;

function leerRegistro(claves) {
	if (process.platform !== "win32") return Promise.resolve(claves.map(() => null));
	const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
	const pedidos = JSON.stringify(claves.map((c) => ({ tipo: c.tipo, ruta: c.ruta })));
	return new Promise((listo, fallo) => {
		execFile(
			powershell,
			["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", LEER_REGISTRO],
			{ encoding: "utf8", env: { ...process.env, NZC_FOTO_CLAVES: pedidos }, maxBuffer: 64 * 1024 * 1024, windowsHide: true },
			(error, stdout, stderr) => {
				if (error) return fallo(new Error(`no se pudo leer el registro: ${stderr || error.message}`));
				const crudo = JSON.parse(stdout);
				listo(crudo.map(aValores));
			},
		);
	});
}

function aValores(r) {
	if (!esObjeto(r) || !("valores" in r)) return r;
	const valores = {};
	const lista =  (Array.isArray(r.valores) ? r.valores : [r.valores]);
	for (const { n, t, v } of lista) valores[n] = { tipo: t, valor: v };
	return valores;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [orden, a, b] = process.argv.slice(2);
	if (orden === "tomar" && a) {
		const foto = await tomarFoto();
		writeFileSync(a, `${JSON.stringify(foto, null, "\t")}\n`);
		console.log(`Foto guardada en ${a} (${Object.keys(foto).length} elementos).`);
	} else if (orden === "comparar" && a && b) {
		const diferencias = compararFotos(JSON.parse(readFileSync(a, "utf8")), JSON.parse(readFileSync(b, "utf8")));
		console.log(describirDiferencias(diferencias));
		process.exit(diferencias.length === 0 ? 0 : 1);
	} else {
		console.log("Uso: node foto.mjs tomar <archivo.json> | comparar <antes.json> <después.json>");
		process.exit(2);
	}
}
