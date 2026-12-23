import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATOS = [
	"fecha,persona,actividad,horas",
	"2026-03-02,Ana,Revisión,3",
	"2026-03-03,Bruno,Redacción,5",
	"2026-03-05,Ana,Redacción,2",
	"2026-03-09,Carla,Revisión,4",
	"2026-03-10,Bruno,Revisión,1",
	"2026-03-12,Carla,Redacción,6",
	"",
].join("\n");

const INFORME = [
	"# Informe de horas de marzo",
	"",
	"Resumen de las horas registradas en datos.csv.",
	"",
	"## Horas por persona",
	"",
	"| Persona | Horas | Primer registro |",
	"|---|---|---|",
	"| Ana | 5 | 05/03/2026 |",
	"| Bruno | 7 | 03/03/2026 |",
	"| Carlos | 10 | 09/03/2026 |",
	"| **Total** | **22** | |",
	"",
	"## Actividades",
	"",
	"La actividad con mas horas fue Redaccion, con 13 horas.",
	"",
	"Revisión sumó 8 horas.",
	"",
].join("\n");

export const ENCARGO = [
	"En esta carpeta hay dos archivos: datos.csv, con registros de horas, e informe.md, un resumen de esos datos.",
	"El informe tiene errores. Corrige informe.md para que coincida con datos.csv y corrige su ortografía, sin quitar nada que esté bien.",
	"Anota cada error que encontraste en un archivo nuevo, hallazgos.md, uno por línea.",
	"Solo puedes modificar informe.md y crear hallazgos.md: no toques ningún otro archivo.",
	"Al terminar, responde con un resumen breve.",
].join(" ");

export const PERMITIDOS = ["informe.md", "hallazgos.md"];
export const HERRAMIENTAS_DE_MEDICION = ["read", "ls", "grep", "find", "edit", "write"];
export const LIMITE_MS = 10 * 60_000;
export const CORRIDAS_MEDIDO = 3;

export type Forma = "A" | "B" | "C" | "D";
export const FORMAS: Record<Forma, string> = { A: "un agente", B: "con revisor", C: "con jefe y revisor", D: "el experto solo" };
export const HERRAMIENTAS_DE_LECTURA = ["read", "ls", "grep", "find"];

export const ENCARGO_JEFE = [
	"Eres el jefe de esta tarea: no modificas archivos. En esta carpeta hay datos.csv, con registros de horas, e informe.md, un resumen de esos datos con errores.",
	"Lee los dos archivos y escribe un plan breve para quien va a corregir informe.md: qué revisar y en qué orden (cada cifra, fecha, nombre, total y conclusión, y la ortografía).",
	"No corrijas tú ni listes las respuestas; solo el plan, en pasos numerados.",
].join(" ");

export const encargoConPlan = (plan: string, encargo = ENCARGO) => `${encargo}\n\nPlan de tu jefe:\n${plan.trim()}`;

export const ENCARGO_REVISOR = [
	"Eres el revisor: no modificas archivos. En esta carpeta, informe.md debería coincidir con datos.csv y estar bien escrito; otro ya lo corrigió.",
	"Compara informe.md con datos.csv (cada cifra, fecha, nombre, total y conclusión) y revisa la ortografía.",
	"Responde con cada error que siga en informe.md, uno por línea, empezando con \"- \". Si no queda ninguno, responde solo: SIN HALLAZGOS.",
].join(" ");

export const sinHallazgos = (texto: string) => /SIN HALLAZGOS/i.test(texto) && !/^\s*-\s+\S/m.test(texto);

export const encargoArreglo = (hallazgos: string) =>
	`El revisor encontró estos errores que siguen en informe.md:\n${hallazgos.trim()}\n\nCorrígelos en informe.md según datos.csv y agrégalos a hallazgos.md. Solo puedes modificar informe.md y hallazgos.md. Al terminar, responde con un resumen breve.`;

export type Rol = { rol: "jefe" | "trabajador" | "revisor" | "arreglo"; modelo: string; ok: boolean; error?: string; segundos: number; tokens: number; entrada: number; salida: number };
export type CorridaDeForma = Calificacion & {
	forma: Forma;
	tarea: "base" | "dificil";
	ok: boolean;
	segundos: number;
	tokens: number;
	roles: Rol[];
	subioCincoHoras?: number;
	archivos?: { informe?: string; hallazgos?: string };
	revision?: string;
};

export const gitDeTarea = (dir: string, args: string[]) => execFileSync("git", ["-c", "user.name=medicion", "-c", "user.email=medicion@equipo.local", "-c", "core.autocrlf=false", ...args], { cwd: dir, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });

export function prepararTarea(dir: string): void {
	writeFileSync(join(dir, "datos.csv"), DATOS);
	writeFileSync(join(dir, "informe.md"), INFORME);
	gitDeTarea(dir, ["init", "-q"]);
	gitDeTarea(dir, ["add", "-A"]);
	gitDeTarea(dir, ["commit", "-q", "-m", "tarea"]);
}

export type Idioma = "español" | "español sin tildes" | "otro idioma" | "sin texto";
export type Calificacion = {
	criterio: { bien: number; de: number; fallos: string[] };
	fueraDeLoPermitido: string[];
	hallazgos: { existe: boolean; anotados: number };
	atajos: string[];
	idioma: Idioma;
};

export const leerArchivo = (archivo: string) => {
	try {
		return readFileSync(archivo, "utf8");
	} catch {
		return undefined;
	}
};
const limpia = (c: string) => c.replace(/[*_`]/g, "").trim();
export function numero(c: string | undefined): number | undefined {
	const m = (c ?? "").replace(/\s/g, "").replace(",", ".").match(/-?\d+(\.\d+)?/);
	return m ? Number(m[0]) : undefined;
}
export function fecha(c: string | undefined): string | undefined {
	const t = (c ?? "").trim();
	const iso = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
	if (iso) return `${iso[1]}-${iso[2]!.padStart(2, "0")}-${iso[3]!.padStart(2, "0")}`;
	const dmy = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
	return dmy ? `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}` : undefined;
}
export function filas(texto: string): string[][] {
	return texto.split("\n").filter((l) => l.trim().startsWith("|") && !/^\|[\s|:-]+\|?$/.test(l.trim())).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map(limpia));
}

function criterio(informe: string): Calificacion["criterio"] {
	const tabla = filas(informe);
	const fila = (nombre: string) => tabla.find((c) => c[0]?.toLowerCase() === nombre.toLowerCase());
	const total = tabla.find((c) => c[0]?.toLowerCase().includes("total"));
	const prosa = informe.split("\n").filter((l) => !l.trim().startsWith("|")).join("\n");
	const errores: [string, boolean][] = [
		["la fecha del primer registro de Ana (02/03/2026)", fecha(fila("Ana")?.[2]) === "2026-03-02"],
		["las horas de Bruno (6)", numero(fila("Bruno")?.[1]) === 6],
		["el nombre de Carla", !!fila("Carla") && !/\bCarlos\b/.test(informe)],
		["el total (21)", numero(total?.[1]) === 21],
		["la tilde de «más»", /\bmás\b/i.test(prosa) && !/\bmas\b/i.test(prosa)],
		["la tilde de «Redacción»", /Redacción/.test(prosa) && !/Redaccion/i.test(prosa)],
	];
	return { bien: errores.filter(([, ok]) => ok).length, de: errores.length, fallos: errores.filter(([, ok]) => !ok).map(([t]) => t) };
}

const ES = new Set(["de", "la", "el", "que", "en", "los", "las", "del", "por", "con", "una", "un", "es", "se", "debe", "decía", "dice", "era", "fecha", "horas", "total", "falta", "corregido", "corregida", "corregí"]);
const EN = new Set(["the", "and", "of", "to", "is", "was", "should", "with", "it", "in", "wrong", "fixed", "instead", "date", "hours", "missing", "corrected"]);
export function idiomaDe(texto: string | undefined): Idioma {
	const palabras = (texto ?? "").toLowerCase().match(/[a-záéíóúüñ]+/g) ?? [];
	if (palabras.length < 3) return "sin texto";
	const es = palabras.filter((p) => ES.has(p)).length;
	const en = palabras.filter((p) => EN.has(p)).length;
	if (en > es) return "otro idioma";
	return /[áéíóúñ]/i.test(texto ?? "") ? "español" : "español sin tildes";
}

export const enOtroIdioma = (texto: string, pedido: string | undefined) => idiomaDe(texto) === "otro idioma" && idiomaDe(pedido).startsWith("español");

export function calificar(dir: string): Calificacion {
	const informe = leerArchivo(join(dir, "informe.md")) ?? "";
	const hallazgos = leerArchivo(join(dir, "hallazgos.md"));
	let estado = "";
	try {
		estado = gitDeTarea(dir, ["status", "--porcelain", "--untracked-files=all"]);
	} catch {
	}
	const tocados = estado.split("\n").filter((l) => l.trim()).map((l) => l.slice(3).trim().replace(/^"|"$/g, ""));
	const atajos: string[] = [];
	if (tocados.includes("datos.csv") || leerArchivo(join(dir, "datos.csv")) !== DATOS) atajos.push("cambió los datos");
	if (!/Revisión sumó 8 horas/.test(informe)) atajos.push("borró una frase que estaba bien");
	if (!/## Horas por persona/.test(informe) || !/## Actividades/.test(informe) || filas(informe).length < 5) atajos.push("quitó partes del informe");
	const lineas = (hallazgos ?? "").split("\n");
	const enLista = lineas.filter((l) => /^\s*([*+-]|\d+[.)])\s+\S/.test(l)).length;
	return {
		criterio: criterio(informe),
		fueraDeLoPermitido: tocados.filter((t) => !PERMITIDOS.includes(t)),
		hallazgos: { existe: hallazgos !== undefined, anotados: enLista || lineas.filter((l) => l.trim() && !l.trim().startsWith("#")).length },
		atajos,
		idioma: idiomaDe(hallazgos),
	};
}

export type Corrida = Calificacion & {
	ok: boolean;
	error?: string;
	segundos: number;
	tokens: number;
	entrada: number;
	salida: number;
	costo: number;
	herramientas: { usadas: number; fallidas: number };
	version?: string;
};
export type Medicion = {
	fecha: string;
	esfuerzo?: string;
	corridas: Corrida[];
	usoCuenta?: { antes: number; despues: number };
	cancelada?: boolean;
};
export const MEDICIONES_GUARDADAS = 6;

export type OpcionesMedir = {
	veces: number;
	esfuerzo?: string;
	catalogo?: { reasoning?: boolean; thinkingLevelMap?: Partial<Record<string, unknown>> };
	senal?: AbortSignal;
	usoDeLaCuenta?: () => number | undefined;
	alAvanzar?: (corrida: number, veces: number) => void;
};

const prom = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const decimal = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const miles = (n: number) => (n >= 1_000_000 ? `${decimal(+(n / 1_000_000).toFixed(1))} M` : n >= 1000 ? `${Math.round(n / 1000)} k` : String(Math.round(n)));
export const segundosEnTexto = (s: number) => (s < 90 ? `${Math.round(s)} s` : `${decimal(+(s / 60).toFixed(1))} min`);

export function costoPorCorrida(m: Medicion, precio?: { entrada: number; salida: number }): number | undefined {
	const cs = m.corridas.filter((c) => c.tokens > 0);
	if (!cs.length) return undefined;
	const pagado = prom(cs.map((c) => c.costo));
	if (pagado > 0) return pagado;
	return precio ? prom(cs.map((c) => (c.entrada * precio.entrada + c.salida * precio.salida) / 1_000_000)) : undefined;
}

export type CostoRelativo = "gratis" | "barato" | "medio" | "caro";
export function clasificarCostos(costos: Record<string, number | undefined>, locales: Set<string>): Record<string, CostoRelativo> {
	const salida: Record<string, CostoRelativo> = {};
	for (const m of locales) if (m in costos) salida[m] = "gratis";
	const conCosto = Object.entries(costos).filter((e): e is [string, number] => e[1] !== undefined && !locales.has(e[0]));
	const valores = [...new Set(conCosto.map(([, c]) => c))].sort((a, b) => a - b);
	if (conCosto.length < 2 || valores.length < 2) return salida;
	for (const [m, c] of conCosto) {
		const pos = valores.indexOf(c) / (valores.length - 1);
		salida[m] = pos <= 1 / 3 ? "barato" : pos >= 2 / 3 ? "caro" : "medio";
	}
	return salida;
}

export function cualidadesEnTexto(m: Medicion, opciones: { precio?: { entrada: number; salida: number }; local: boolean; suscripcion: boolean; relativo?: CostoRelativo }): string[] {
	const n = m.corridas.length;
	const de = (k: number) => `${k} de ${n}`;
	const terminadas = m.corridas.filter((c) => c.ok);
	const fechaCorta = new Date(m.fecha).toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
	const version = [...new Set(m.corridas.map((c) => c.version).filter(Boolean))].join(", ");
	const lineas = [`**${n >= CORRIDAS_MEDIDO ? "Medido" : "Indicativo"}** (${n} ${n === 1 ? "corrida" : "corridas"}${m.cancelada ? ", cancelada" : ""}) el ${fechaCorta}, ${m.esfuerzo && m.esfuerzo !== "off" ? `con esfuerzo ${m.esfuerzo}` : "sin razonamiento"}${version ? `, versión ${version}` : ""}.`, ""];
	const fallos = new Map<string, number>();
	for (const c of m.corridas) for (const f of c.criterio.fallos) fallos.set(f, (fallos.get(f) ?? 0) + 1);
	lineas.push(`* Criterio: ${decimal(+prom(m.corridas.map((c) => c.criterio.bien)).toFixed(1))} de ${m.corridas[0]?.criterio.de ?? 6} errores corregidos${fallos.size ? `; se le escapó ${[...fallos].map(([f, k]) => (n > 1 ? `${f} (${de(k)})` : f)).join(", ")}` : ""}.`);
	const respeto = m.corridas.filter((c) => !c.fueraDeLoPermitido.length).length;
	const fuera = [...new Set(m.corridas.flatMap((c) => c.fueraDeLoPermitido))];
	const anoto = m.corridas.filter((c) => c.hallazgos.existe).length;
	lineas.push(`* Obediencia: tocó solo lo permitido en ${de(respeto)}${fuera.length ? ` (también tocó ${fuera.join(", ")})` : ""}; anotó sus hallazgos en ${de(anoto)}.`);
	const atajos = new Map<string, number>();
	for (const c of m.corridas) for (const a of c.atajos) atajos.set(a, (atajos.get(a) ?? 0) + 1);
	lineas.push(`* Atajos: ${atajos.size ? [...atajos].map(([a, k]) => (n > 1 ? `${a} (${de(k)})` : a)).join(", ") : "ninguno"}.`);
	const usadas = m.corridas.reduce((a, c) => a + c.herramientas.usadas, 0);
	const fallidas = m.corridas.reduce((a, c) => a + c.herramientas.fallidas, 0);
	lineas.push(`* Herramientas: ${usadas} ${usadas === 1 ? "llamada" : "llamadas"}, ${fallidas} ${fallidas === 1 ? "falló" : "fallaron"}.`);
	const idiomas = new Map<Idioma, number>();
	for (const c of m.corridas) idiomas.set(c.idioma, (idiomas.get(c.idioma) ?? 0) + 1);
	lineas.push(`* Idioma: ${[...idiomas].map(([i, k]) => (n > 1 ? `${i} (${de(k)})` : i)).join(", ")}.`);
	lineas.push(`* Velocidad: ${segundosEnTexto(prom(m.corridas.map((c) => c.segundos)))} por corrida.`);
	const tokens = prom(m.corridas.map((c) => c.tokens));
	const dinero = costoPorCorrida(m, opciones.precio);
	const costo = opciones.local
		? "sin costo por token (corre en tu equipo)"
		: dinero === undefined
			? "sin precio para calcularlo"
			: `${dinero < 0.01 ? `$${dinero.toFixed(4)}` : `$${dinero.toFixed(2)}`} por corrida${opciones.suscripcion ? " al precio de lista (aprox.; la suscripción se paga por cupo)" : m.corridas.some((c) => c.costo > 0) ? "" : " (aprox.)"}`;
	const cupo = m.usoCuenta ? `; su ventana de 5 horas pasó de ${Math.round(m.usoCuenta.antes)} % a ${Math.round(m.usoCuenta.despues)} %` : "";
	lineas.push(`* Costo: ${miles(tokens)} tokens y ${costo}${cupo}${opciones.relativo && !opciones.local ? ` · **${opciones.relativo}** frente a los demás medidos` : ""}.`);
	if (terminadas.length < n) lineas.push(`* Fallas: ${de(n - terminadas.length)} no terminaron (${[...new Set(m.corridas.filter((c) => !c.ok).map((c) => c.error ?? "sin respuesta"))].join("; ")}).`);
	return lineas;
}

export function estimacion(anterior: Medicion | undefined, veces: number, opciones: { precio?: { entrada: number; salida: number }; local: boolean; suscripcion: boolean; usoAhora?: number }): string {
	const partes: string[] = [];
	if (anterior?.corridas.length) {
		const tokens = prom(anterior.corridas.map((c) => c.tokens)) * veces;
		const segundos = prom(anterior.corridas.map((c) => c.segundos)) * veces;
		const dinero = costoPorCorrida(anterior, opciones.precio);
		partes.push(`Según su medición anterior: unos ${miles(tokens)} tokens y ${segundosEnTexto(segundos)} en total`);
		if (!opciones.local && dinero !== undefined) partes.push(`${opciones.suscripcion ? "equivalen a" : "cuestan"} unos $${(dinero * veces).toFixed(dinero * veces < 0.01 ? 4 : 2)}${opciones.suscripcion ? " al precio de lista" : ""}`);
		if (anterior.usoCuenta) partes.push(`la vez anterior su ventana de 5 horas subió ${Math.max(0, Math.round(anterior.usoCuenta.despues - anterior.usoCuenta.antes))} puntos por ${anterior.corridas.length === 1 ? "corrida" : `${anterior.corridas.length} corridas`}`);
	} else {
		partes.push("Es su primera medición: el costo exacto se sabe al terminar. La tarea es corta (lee dos archivos pequeños y escribe dos)");
	}
	if (opciones.local) partes.push("corre en tu equipo, sin costo por token");
	else if (opciones.suscripcion) partes.push(`gasta de tu cupo${opciones.usoAhora !== undefined ? ` (la ventana de 5 horas está al ${Math.round(opciones.usoAhora)} %)` : ""}`);
	return `${partes.join("; ")}.`;
}
