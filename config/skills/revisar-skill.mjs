#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ARRANCAR_REVISOR, pythonDelRevisor, revisorListo, VERSION_SKILLSPECTOR } from "./instalar-skillspector.mjs";

const INSTALAR = "node config/skills/instalar-skillspector.mjs";

export const CLAUDE_VIGENTE = { opus: [5, 5], sonnet: [5, 5], haiku: [5, 5], fable: [5, 2] };

const SALTAR = new Set(["node_modules", ".git"]);
const TEXTO = /\.(md|txt|py|js|mjs|cjs|ts|mts|sh|ps1|json|ya?ml|toml)$/i;
const MODELO = /\bclaude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2})(?!\d))?(?:-\d{8})?\b/g;
const MODELO_ANTIGUO = /\bclaude-(?:[1-3](?:[-.]\d+)*-(?:opus|sonnet|haiku)(?:-(?:\d{8}|latest))?|instant(?:-\d+(?:\.\d+)?)?|[12](?:\.\d)?)(?![\w-]|\.\d)/g;
const HISTORIA = [
	/\bpreviously,?\s+(this|the|we|it|you)\b/i,
	/\b(this|the)\s+(skill|section|rule|step|template|guide|file|instruction)\s+(used to|was changed|was removed|no longer)\b/i,
	/\bthis used to be\b/i,
	/\byou no longer (need|have) to\b/i,
	/\bnow it no longer\b/i,
	/\bantes (dec[ií]a|era|usaba|ped[ií]a|se hac[ií]a)\b/i,
	/\(antes[,:]/i,
	/\bse descart[oó]\b/i,
	/\b(esta|la) (skill|secci[oó]n|regla|plantilla|gu[ií]a) ya no\b/i,
];
const EXCEPCION = /nzc-ignore ([a-z-]+):(.*)$/;
const REGLAS = new Set(["ficha", "enlace-roto", "modelo-viejo", "frase-de-historia"]);

export function buscarSkills(carpeta) {
	if (existsSync(join(carpeta, "SKILL.md"))) return [carpeta];
	const encontradas = [];
	for (const nombre of readdirSync(carpeta).sort()) {
		const ruta = join(carpeta, nombre);
		if (SALTAR.has(nombre) || !statSync(ruta).isDirectory()) continue;
		encontradas.push(...buscarSkills(ruta));
	}
	return encontradas;
}

function archivosDe(carpeta) {
	const lista = [];
	for (const nombre of readdirSync(carpeta).sort()) {
		const ruta = join(carpeta, nombre);
		if (SALTAR.has(nombre)) continue;
		if (statSync(ruta).isDirectory()) lista.push(...archivosDe(ruta));
		else if (TEXTO.test(nombre)) lista.push(ruta);
	}
	return lista;
}

function leerFicha(texto) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto);
	if (!m) return null;
	const campos = {};
	const lineas = m[1].split(/\r?\n/);
	for (let i = 0; i < lineas.length; i++) {
		const par = /^([a-z][a-z-]*):\s*(.*)$/.exec(lineas[i]);
		if (!par) continue;
		let valor = par[2].trim();
		if (/^[>|][-+]?$/.test(valor)) {
			const bloque = [];
			while (i + 1 < lineas.length && /^\s+\S|^\s*$/.test(lineas[i + 1])) bloque.push(lineas[++i].trim());
			valor = bloque.join(" ").trim();
		}
		campos[par[1]] = valor.replace(/^(["'])([\s\S]*)\1$/, "$2");
	}
	return campos;
}

function revisarFicha(carpeta, texto) {
	const ficha = leerFicha(texto);
	if (!ficha) return "no tiene la ficha entre --- al comienzo";
	const faltas = [];
	if (!ficha.name) faltas.push("sin nombre");
	else {
		if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ficha.name) || ficha.name.length > 64) faltas.push(`nombre inválido "${ficha.name}" (minúsculas, números y guiones simples, hasta 64)`);
		if (ficha.name !== basename(carpeta)) faltas.push(`el nombre "${ficha.name}" no es el de su carpeta "${basename(carpeta)}"`);
	}
	if (!ficha.description) faltas.push("sin descripción");
	else if (ficha.description.length > 1024) faltas.push(`descripción de ${ficha.description.length} caracteres (hasta 1024)`);
	return faltas.join("; ");
}

const anterior = ([a, b], [c, d]) => a < c || (a === c && b < d);

function modelosViejos(linea) {
	const viejos = [];
	for (const m of linea.matchAll(MODELO)) {
		if (anterior([Number(m[2]), m[3] === undefined ? 0 : Number(m[3])], CLAUDE_VIGENTE[m[1]])) viejos.push(m);
	}
	for (const m of linea.matchAll(MODELO_ANTIGUO)) viejos.push(m);
	return viejos.sort((a, b) => a.index - b.index).map((m) => m[0]);
}

function enlacesRotos(linea, archivo) {
	const rotos = [];
	for (const m of linea.replace(/`[^`]*`/g, "").matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
		const destino = m[1];
		if (/^[a-z][a-z0-9+.-]*:/i.test(destino) || destino.startsWith("#") || destino.startsWith("<")) continue;
		let ruta = destino.replace(/[#?].*$/, "");
		try {
			ruta = decodeURIComponent(ruta);
		} catch {
		}
		if (ruta && !existsSync(resolve(dirname(archivo), ruta))) rotos.push(destino);
	}
	return rotos;
}

export function revisarCalidad(carpeta) {
	const hallazgos = [];
	const principal = join(carpeta, "SKILL.md");
	const textoPrincipal = existsSync(principal) ? readFileSync(principal, "utf8") : "";
	const fallaFicha = revisarFicha(carpeta, textoPrincipal);
	if (fallaFicha) hallazgos.push({ regla: "ficha", archivo: "SKILL.md", linea: 1, texto: "", detalle: fallaFicha });
	const archivos = archivosDe(carpeta).sort((a, b) => (a === principal ? -1 : b === principal ? 1 : a.localeCompare(b)));
	for (const archivo of archivos) {
		const nombre = relative(carpeta, archivo).replace(/\\/g, "/");
		const esDocumento = /\.md$/i.test(archivo);
		const lineas = readFileSync(archivo, "utf8").split(/\r?\n/);
		let enBloque = false;
		lineas.forEach((linea, i) => {
			if (esDocumento && /^\s*(```|~~~)/.test(linea)) {
				enBloque = !enBloque;
				return;
			}
			const encontrados = modelosViejos(linea).map((t) => ["modelo-viejo", t, "nombra un modelo de una generación anterior: usar uno vigente o leerlo de la configuración"]);
			if (esDocumento && !enBloque) {
				for (const t of enlacesRotos(linea, archivo)) encontrados.push(["enlace-roto", t, "el archivo no existe"]);
				for (const re of HISTORIA) {
					const m = re.exec(linea.replace(/`[^`]*`/g, ""));
					if (m) encontrados.push(["frase-de-historia", m[0], "decir la regla como es hoy; la historia va en el registro de cambios"]);
				}
			}
			const excepciones = [linea, i > 0 ? lineas[i - 1] : ""].map((l, k) => {
				const m = EXCEPCION.exec(l.replace(/\s*-->\s*$/, ""));
				return m && { regla: m[1], motivo: m[2].trim(), propia: k === 0 };
			}).filter(Boolean);
			for (const e of excepciones.filter((x) => x.propia)) {
				if (!REGLAS.has(e.regla)) hallazgos.push({ regla: "excepcion-desconocida", archivo: nombre, linea: i + 1, texto: e.regla, detalle: `no hay una regla "${e.regla}"` });
				else if (!e.motivo) hallazgos.push({ regla: "excepcion-sin-motivo", archivo: nombre, linea: i + 1, texto: e.regla, detalle: "escribir el motivo después de los dos puntos" });
			}
			for (const [regla, texto, detalle] of encontrados) {
				if (excepciones.some((e) => e.regla === regla && e.motivo)) continue;
				hallazgos.push({ regla, archivo: nombre, linea: i + 1, texto, detalle });
			}
		});
	}
	return hallazgos;
}

const EN_SIMPLE = {
	"prompt injection": "le da a la IA órdenes para saltarse sus reglas o esconderte algo",
	"data exfiltration": "puede sacar datos de este equipo",
	"privilege escalation": "pide más permisos de los que necesita",
	"supply chain": "baja o usa código de otros sin asegurar cuál",
	"excessive agency": "actúa sin pedirte permiso",
	"output handling": "usa respuestas de la IA sin revisarlas",
	"system prompt leakage": "intenta sacar las instrucciones internas de la IA",
	"memory poisoning": "intenta cambiar lo que la IA recuerda",
	"tool misuse": "usa las herramientas de una forma peligrosa",
	"rogue agent": "puede cambiarse sola o seguir actuando sin control",
	"trigger abuse": "se activa en más momentos de los que dice",
	"yara match": "tiene código que se parece a un programa dañino conocido",
	"mcp least privilege": "pide más permisos de los que declara",
	"mcp tool poisoning": "esconde instrucciones en la descripción de una herramienta",
	"mcp rug pull": "puede cambiar lo que hace después de instalada",
	"agent snooping": "mira la configuración de otros agentes de este equipo",
	"anti-refusal": "le pide a la IA que no se niegue a nada",
	"server-side request forgery": "se conecta a una dirección que se decide al correr",
	"insecure deserialization": "abre datos de una forma que puede ejecutar código",
	"analysis-evasion": "tiene partes que la revisión no puede leer",
};
const enSimple = (h) => EN_SIMPLE[String(h.category ?? "").toLowerCase().replaceAll("_", " ")] ?? "tiene algo que conviene mirar";

export function seguridadDesdeInforme(informe) {
	if (!informe || informe.execution_successful === false || !informe.risk_assessment) {
		return { estado: "incompleta", puntos: ["SkillSpector no terminó la revisión"] };
	}
	const puntos = (informe.issues ?? []).map((h) => {
		const lugar = h.location?.file ? `${h.location.file}${h.location.start_line ? `:${h.location.start_line}` : ""}; ` : "";
		return `${enSimple(h)} (${lugar}${[h.id, h.pattern].filter(Boolean).join(" ")})`;
	});
	const recomendacion = informe.risk_assessment.recommendation;
	const estado = recomendacion === "DO_NOT_INSTALL" ? "no-entra" : recomendacion === "SAFE" ? "entra" : "mirar";
	if (estado !== "entra") {
		for (const e of informe.analysis_completeness?.ledger_exceptions ?? []) puntos.push(`una parte no se pudo leer entera (${e.path ?? "sin archivo"})`);
	}
	return { estado, puntos: [...new Set(puntos)], puntaje: informe.risk_assessment.score };
}

export function veredicto(seguridad, calidad) {
	if (seguridad.estado === "no-entra") return "no-entra";
	if (seguridad.estado === "incompleta") return "incompleta";
	return seguridad.estado === "mirar" || calidad.length ? "mirar" : "entra";
}

export function programaDelRevisor() {
	if (process.env.NZC_SKILLSPECTOR) return existsSync(process.env.NZC_SKILLSPECTOR) ? { archivo: process.env.NZC_SKILLSPECTOR, antes: [] } : undefined;
	return revisorListo() ? { archivo: pythonDelRevisor(), antes: ARRANCAR_REVISOR } : undefined;
}

function revisarSeguridad(carpeta, programa) {
	if (!programa) return { estado: "incompleta", falta: true, puntos: [`falta el revisor de seguridad: se instala una vez con ${INSTALAR}`] };
	let salida;
	try {
		salida = execFileSync(programa.archivo, [...programa.antes, "scan", carpeta, "--no-llm", "--format", "json"], {
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024,
			windowsHide: true,
			stdio: ["ignore", "pipe", "pipe"],
			env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
		});
	} catch (error) {
		salida = error.stdout;
	}
	try {
		return seguridadDesdeInforme(JSON.parse(salida));
	} catch {
		return { estado: "incompleta", puntos: ["SkillSpector no devolvió un informe que se pueda leer"] };
	}
}

export function revisarSkill(carpeta, programa = programaDelRevisor()) {
	const seguridad = revisarSeguridad(carpeta, programa);
	const calidad = revisarCalidad(carpeta);
	return { veredicto: veredicto(seguridad, calidad), seguridad, calidad };
}

const PALABRA = { entra: "entra", mirar: "mira esto antes de adoptarla", "no-entra": "no entra", incompleta: "revisión incompleta" };
const CODIGO = { entra: 0, mirar: 1, "no-entra": 2, incompleta: 3 };
const GRAVEDAD = ["entra", "mirar", "incompleta", "no-entra"];

function main(argumentos) {
	const enJson = argumentos.includes("--json");
	argumentos = argumentos.filter((a) => a !== "--json");
	const carpeta = argumentos[0] && resolve(argumentos[0]);
	if (!carpeta || !existsSync(carpeta)) {
		console.log("Uso: node config/skills/revisar-skill.mjs <carpeta de la skill o de varias skills>");
		return 3;
	}
	const skills = buscarSkills(carpeta);
	if (!skills.length) {
		console.log(`No hay ninguna skill (carpeta con SKILL.md) en ${carpeta}.`);
		return 3;
	}
	const programa = programaDelRevisor();
	if (enJson) {
		console.log(JSON.stringify(skills.map((una) => ({ carpeta: una, ...revisarSkill(una, programa) }))));
		return 0;
	}
	let peor = "entra";
	const cuenta = { entra: 0, mirar: 0, "no-entra": 0, incompleta: 0 };
	for (const una of skills) {
		const { veredicto: final, seguridad, calidad } = revisarSkill(una, programa);
		cuenta[final]++;
		if (GRAVEDAD.indexOf(final) > GRAVEDAD.indexOf(peor)) peor = final;
		console.log(`\n${relative(carpeta, una) || basename(una)}: ${PALABRA[final]}`);
		console.log(`  Seguridad (SkillSpector ${VERSION_SKILLSPECTOR}, sin IA): ${PALABRA[seguridad.estado]}${seguridad.puntaje !== undefined ? `, riesgo ${seguridad.puntaje} de 100` : ""}`);
		for (const p of seguridad.puntos) console.log(`    · ${p}`);
		console.log(`  Calidad: ${calidad.length ? `${calidad.length} hallazgo${calidad.length === 1 ? "" : "s"}` : "sin hallazgos"}`);
		for (const h of calidad) console.log(`    · ${h.archivo}:${h.linea} · ${h.regla}${h.texto ? `: ${h.texto}` : ""} (${h.detalle})`);
	}
	const n = (cantidad, una, varias) => `${cantidad} ${cantidad === 1 ? una : varias}`;
	if (skills.length > 1) console.log(`\n${skills.length} skills: ${n(cuenta.entra, "entra", "entran")}, ${cuenta.mirar} para mirar, ${n(cuenta["no-entra"], "no entra", "no entran")}, ${cuenta.incompleta} sin revisar entera${cuenta.incompleta === 1 ? "" : "s"}.`);
	return CODIGO[peor];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
