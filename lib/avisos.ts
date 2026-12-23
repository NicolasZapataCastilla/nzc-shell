import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { literalDePowerShell } from "./literal-powershell.ts";
import { escribirSeguro } from "./escribir.ts";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { circulo, leerSesiones, nombreDePestana } from "./sesiones.ts";
import { fileURLToPath } from "node:url";

export const TIPOS = [
	{ id: "termino", nombre: "Terminó", cuando: "el agente terminó todo lo que le pediste" },
	{ id: "error", nombre: "Error", cuando: "el modelo falló y el agente se detuvo" },
	{ id: "pregunta", nombre: "Te pregunta", cuando: "el agente se detuvo a esperar tu respuesta o tu permiso" },
	{ id: "contexto", nombre: "Contexto lleno", cuando: "la conversación llegó al 90 % de lo que el modelo puede leer" },
	{ id: "sesion", nombre: "Otra sesión", cuando: "llegó un pedido o una respuesta de otra sesión" },
] as const;
export type TipoAviso = (typeof TIPOS)[number]["id"];

export const SONIDOS = ["termino", "error", "pregunta", "contexto", "sesion"] as const;
export const NOMBRE_SONIDO: Record<string, string> = {
	termino: "tres notas que suben",
	error: "dos notas graves que bajan",
	pregunta: "dos campanadas agudas",
	contexto: "tono grave largo",
	sesion: "dos golpes suaves",
};

export type ConfigAvisos = { activos: boolean; sonidos: Record<TipoAviso, string>; escritorio: boolean };

const PREDETERMINADA: ConfigAvisos = {
	activos: true,
	escritorio: true,
	sonidos: { termino: "termino", error: "error", pregunta: "pregunta", contexto: "contexto", sesion: "sesion" },
};

const CARPETA_SONIDOS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "assets", "sonidos");
const ARCHIVO = join(process.env.PI_CODING_AGENT_DIR ? resolve(process.env.PI_CODING_AGENT_DIR) : join(homedir(), ".pi", "agent"), "avisos.json");

export function leerAvisos(): ConfigAvisos {
	try {
		const d = JSON.parse(readFileSync(ARCHIVO, "utf8")) as Partial<ConfigAvisos>;
		return { activos: d.activos !== false, sonidos: { ...PREDETERMINADA.sonidos, ...(d.sonidos ?? {}) }, escritorio: d.escritorio !== false };
	} catch {
		return { activos: PREDETERMINADA.activos, sonidos: { ...PREDETERMINADA.sonidos }, escritorio: PREDETERMINADA.escritorio };
	}
}

export function guardarAvisos(c: ConfigAvisos): void {
	try {
		escribirSeguro(ARCHIVO, JSON.stringify(c, null, 2) + "\n");
	} catch {
	}
}

export function wavValido(ruta: string): boolean {
	try {
		return /\.wav$/i.test(ruta) && resolve(ruta) === ruta && statSync(ruta).isFile() && statSync(ruta).size <= 2 * 1024 * 1024;
	} catch {
		return false;
	}
}

export function archivoDe(valor: string): string | undefined {
	if (valor === "silencio") return undefined;
	if ((SONIDOS as readonly string[]).includes(valor)) return join(CARPETA_SONIDOS, `${valor}.wav`);
	return wavValido(valor) ? valor : undefined;
}

export function describirSonido(valor: string): string {
	if (valor === "silencio") return "silencio";
	if (NOMBRE_SONIDO[valor]) return NOMBRE_SONIDO[valor]!;
	return "archivo propio: " + valor.split(/[\\/]/).pop();
}

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
while ($null -ne ($linea = [Console]::In.ReadLine())) {
  if ($linea -eq '') { continue }
  try { $p = New-Object System.Media.SoundPlayer $linea; $p.PlaySync(); $p.Dispose() } catch { }
}
`;
let reproductor: ChildProcessWithoutNullStreams | undefined;
let ultimo = 0;

function reproductorListo(): ChildProcessWithoutNullStreams | undefined {
	if (process.platform !== "win32") return undefined;
	if (reproductor && !reproductor.killed && reproductor.exitCode === null) return reproductor;
	try {
		const codificado = Buffer.from(SCRIPT, "utf16le").toString("base64");
		reproductor = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", codificado], { windowsHide: true });
		reproductor.on("error", () => (reproductor = undefined));
		reproductor.on("exit", () => (reproductor = undefined));
		reproductor.stdout.resume();
		reproductor.stderr.resume();
		reproductor.unref();
		(reproductor.stdin as unknown as { unref?: () => void }).unref?.();
		return reproductor;
	} catch {
		return undefined;
	}
}

export function reproducir(archivo: string | undefined): void {
	if (!archivo || !existsSync(archivo)) return;
	reproductorListo()?.stdin.write(archivo + "\n");
}

export function avisar(tipo: TipoAviso): void {
	const c = leerAvisos();
	const ahora = Date.now();
	if (ahora - ultimo < 800) return;
	ultimo = ahora;
	if (c.activos) reproducir(archivoDe(c.sonidos[tipo]));
	if (c.escritorio) notificarSiNoMiras(tituloDeEstaSesion(), TEXTO_ESCRITORIO[tipo]);
}

const TEXTO_ESCRITORIO: Record<TipoAviso, string> = {
	termino: "Terminó lo que le pediste.",
	error: "Se detuvo por un error del modelo.",
	pregunta: "Te pregunta algo y espera tu respuesta.",
	contexto: "La conversación llegó al 90 % de lo que el modelo puede leer.",
	sesion: "Llegó un pedido o una respuesta de otra sesión.",
};

function tituloDeEstaSesion(): string {
	try {
		const yo = leerSesiones().find((x) => x.pid === process.pid);
		if (yo) return `${circulo(yo.numero)} ${nombreDePestana(yo)}`;
	} catch {
	}
	return process.cwd().split(/[\\/]/).filter(Boolean).pop() ?? "Organización agéntica";
}

const TERMINALES = ["WindowsTerminal", "OpenConsole", "powershell", "pwsh", "cmd"];

export const SEGUNDOS_AVISO = 5;

export function scriptNotificacion(titulo: string, mensaje: string, revisarFrente = true): string {
	const q = literalDePowerShell;
	return [
		"$ErrorActionPreference = 'SilentlyContinue'",
		revisarFrente
			? [
					"Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class Frente { [DllImport(\"user32.dll\")] public static extern IntPtr GetForegroundWindow(); [DllImport(\"user32.dll\")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); }'",
					"$p = 0; $null = [Frente]::GetWindowThreadProcessId([Frente]::GetForegroundWindow(), [ref]$p)",
					`$nombre = (Get-Process -Id $p).ProcessName; if (@(${TERMINALES.map((t) => `'${t}'`).join(",")}) -contains $nombre) { exit }`,
				].join("\n")
			: "",
		"[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null",
		"[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null",
		`$t = [System.Security.SecurityElement]::Escape(${q(titulo)})`,
		`$m = [System.Security.SecurityElement]::Escape(${q(mensaje)})`,
		"$xml = New-Object Windows.Data.Xml.Dom.XmlDocument",
		"$xml.LoadXml(\"<toast><visual><binding template='ToastGeneric'><text>$t</text><text>$m</text></binding></visual><audio silent='true'/></toast>\")",
		"$aviso = [Windows.UI.Notifications.ToastNotification]::new($xml)",
		"$notificador = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe')",
		"$notificador.Show($aviso)",
		`Start-Sleep -Seconds ${SEGUNDOS_AVISO}`,
		"$notificador.Hide($aviso)",
	]
		.filter(Boolean)
		.join("\n");
}

export function notificarSiNoMiras(titulo: string, mensaje: string, siempre = false): void {
	if (process.platform !== "win32") return;
	try {
		const codificado = Buffer.from(scriptNotificacion(titulo, mensaje, !siempre), "utf16le").toString("base64");
		const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", codificado], { windowsHide: true, stdio: "ignore" });
		p.on("error", () => {});
		p.unref();
	} catch {
	}
}

export function cerrarReproductor(): void {
	try {
		reproductor?.stdin.end();
		reproductor?.kill();
	} catch {
	}
	reproductor = undefined;
}
