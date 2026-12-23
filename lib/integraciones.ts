import { basename, dirname, resolve } from "node:path";

export function nombreVisible(proyecto: string, cwd: string): string {
	let dir = resolve(cwd);
	for (let i = 0; i < 12; i++) {
		const nombre = basename(dir);
		if ([nombre, sinCodigo(nombre)].some((n) => n.toLowerCase() === proyecto.toLowerCase())) return nombre;
		const arriba = dirname(dir);
		if (arriba === dir) break;
		dir = arriba;
	}
	return proyecto;
}

const ACCIONES: Record<string, string> = {
	search: "buscando", save: "guardando", update: "actualizando", delete: "borrando", context: "leyendo",
	"session summary": "resumiendo", "start session": "abriendo sesión", "end session": "cerrando sesión",
	"save prompt": "guardando", doctor: "revisando", consolidate: "ordenando", timeline: "leyendo",
};
const PALABRAS: [RegExp, string][] = [
	[/^ready$/, "listo"], [/^offline$/, "sin conexión"], [/^ambiguous project$/, "proyecto ambiguo"],
	[/\bsaved\b/, "guardado"], [/\bprompt saved\b/, "guardado"], [/\bupdated\b/, "actualizado"], [/\bdeleted\b/, "borrado"],
	[/\bloaded\b/, "cargado"], [/\bempty\b/, "vacío"], [/\b1 result\b/, "1 resultado"], [/\bresults?\b/, "resultados"], [/\bdone\b/, "hecho"],
	[/\bstarted\b/, "sesión abierta"], [/\bended\b/, "sesión cerrada"], [/\bchecked\b/, "revisado"],
	[/\bobservation\b/, "nota"], [/\bcaptured\b/, "capturado"], [/\bok\b/, "bien"],
];

export function estadoEnEspanol(estado: string): string {
	const t = estado.trim();
	const accion = /^(.+?)…$/u.exec(t);
	if (accion) return `${ACCIONES[accion[1]!] ?? "trabajando"}…`;
	if (t.startsWith("✗")) return "✗ error";
	if (t.startsWith("project checks")) return "revisado";
	const sinCodigos = t
		.replace(/\s*#\d+\b/g, "")
		.replace(/^✓ judged\b.*$/, "✓ revisado")
		.replace(/^✓ (rel-[0-9a-f]+|compared)$/, "✓ comparado")
		.replace(/\bneeds? review\b/, "por revisar")
		.replace(/\breviewed\b/, "revisado");
	return PALABRAS.reduce((s, [r, es]) => s.replace(r, es), sinCodigos);
}

export const sinCodigo = (nombre: string) => nombre.replace(/^\d\d_\d\d_N\d\d\s+/, "") || nombre;

export function renglonMemoria(texto: string, cwd: string): string {
	if (/^🧠\s*memory disabled/u.test(texto)) return "🧠 Memoriam | apagada";
	const m = /^🧠\s+(.+?)\s+·\s+(.+)$/u.exec(texto);
	if (!m) return texto;
	return `🧠 Memoriam | ${sinCodigo(nombreVisible(m[1]!, cwd))} · ${estadoEnEspanol(m[2]!)}`;
}
