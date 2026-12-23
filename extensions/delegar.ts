import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { borrar } from "../lib/borrar.ts";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { acciones } from "../lib/acciones.ts";
import { modeloNombrado, motivoSinSustento, type Nombrado, nombraAOtro } from "../lib/admision.ts";
import { COMO_MIRAR, tienePantalla } from "../lib/mirar.ts";
import { pedidoDeSkills, type SkillDisponible, skillsPedidas } from "../lib/ayudante.ts";
import { leerPuestos, type Puesto } from "../lib/puestos.ts";
import { huellaDeEncargo, RegistroDeEncargos } from "../lib/encargos.ts";
import { textoDeLaCarpetaTemporal } from "../lib/hallazgos.ts";
import { borrarTablero, crearTablero, encargoEnParalelo, leerTablero, type TableroVigente, tableroEnTexto, titulosDeTarjetas } from "../lib/tablero-de-tareas.ts";
import { lecturasDeRuta, leerContrato, PEDIDO_CONTRATO, revisarContrato } from "../lib/contrato.ts";
import { CON_EQUIPO, type Equipo, palabrasDeLaPersona, pedidoDeLaPersona, pedidoParaUnaParte, preguntaDelEquipo, quienRevisa } from "../lib/equipo.ts";
import { familiaDe, leerArchivoReparto, NOMBRE_DE_FAMILIA } from "../lib/reparto.ts";
import { autoresDeLaConversacion, esElNombrado, modelosQueEscribieron } from "../lib/reglas-reparto.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { modo } from "../lib/modo.ts";
import { elegir } from "../lib/selector.ts";
import { type Conversacion, correr, elNombrado, huellaDelTrabajo, medir, type Resultado, subagentes } from "../lib/subagentes.ts";

export const ES_SUBAGENTE = process.env.OA_SUBAGENTE === "1";
const TOPE_INFORME = 16 * 1024;
const MAX_TAREAS = 8;
const A_LA_VEZ = 4;
const MOTIVOS = ["construir", "mapear", "verificar", "escribir_en_paralelo", "contexto"] as const;

const REGLA = [
	"<delegar>",
	"You do the work yourself, in this conversation: you have the context and the judgment, and a helper spends minutes and thousands of tokens only to start. When in doubt, do it yourself. Never hand work to a cheaper model to save: it comes out worse and costs more.",
	"To make something new that people will use (a page, a screen, a document, a system), follow these steps. If the person told you not to ask or to decide yourself, steps 1 and 2 are yours: ask nothing and show no options, choose as a careful professional would, and list your choices when you deliver.",
	"1. Ask first what only the person can decide and changes the result: the real content and data, what must be possible to undo or correct, who uses it and on what device, what must never happen. The two or three that matter most, with preguntar, one at a time, your recommendation first. Skip what the request, the files or common sense already answer. Without an answer, take the safest choice and say so; mark invented data as an example.",
	"2. If it has a screen and nobody has decided its look, show two or three clearly different directions before building (layout, type, color and tone, with their real content; small sketches in one page saved in the temporary folder, never next to the project) and let them choose one. Skip it when a design already exists or the change is small.",
	"3. Read the skills that fit, then build it complete, not a draft.",
	"4. Use it as its user would, on their real screen (if you do not know it, a laptop window of 1366x650 and a phone) and with a real amount of data, not one example row. The main action must be in view without searching for it. Do the whole main task from the start, press the main button without choosing anything, leave fields empty, repeat and go back. Look at the screenshot as a demanding client. Correct everything in one round, then check again only what you corrected. If the same failure survives three fixes, stop patching and rethink it.",
	"delegar is only for:",
	"- mapear: understanding needs more than one round of reading or about 5 searches in a row; a read-only explorer returns a short summary.",
	"- escribir_en_paralelo: two or more independent units launched together, each over about 100 lines or several files, with no files in common and nothing they need from this conversation. Never split one behavior between writers. Decide yourself what they share (a format, a name, an interface) and give it in acuerdo; give each task a short titulo.",
	"- contexto: this conversation is full (the code measures it); a helper takes the next unit.",
	"- verificar: an independent review, once, at the end: with destino sale before the work leaves this computer (push, merge, publication), or with riesgo naming the one serious thing your own checks cannot show (lost data, security, money, a contract others use, concurrency). Give it facts and how to open the result; never tell it what does not count as a fault. You correct what you built, all in one round.",
	"- construir: another model builds and you direct. When the person asks for helpers, a team or a review, do it even if you would not: their exact words go in pidio. The person's setup decides which model each role uses: do not look for it in files. When they name one (GPT, Claude), give their words in pidio and that one does it if it is connected. The report names who did it; if it was another, say so when you deliver.",
	"A helper has not seen this conversation. Give it the goal, the paths to read instead of their content, the files it may touch, the exact checks to run and, in skills, the names of the skills that fit; the environment attaches the person's words. To correct what a helper wrote, send it one correction with everything, with continuar: it keeps what it already read.",
	"</delegar>",
].join("\n");

export function cambiosGit(cwd: string): Set<string> | undefined {
	try {
		const opciones = { cwd, encoding: "utf8" as const, timeout: 5000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] as ["ignore", "pipe", "ignore"] };
		const raiz = execFileSync("git", ["rev-parse", "--show-toplevel"], opciones).trim();
		const out = execFileSync("git", ["--no-optional-locks", "status", "--porcelain", "-uall"], opciones);
		return new Set(out.split("\n").filter(Boolean).map((l) => absoluta(raiz, l.slice(3).split(" -> ").pop()!)));
	} catch {
		return undefined;
	}
}
const norm = (f: string) => f.replace(/\\/g, "/").replace(/^\.\//, "");
export function absoluta(base: string, f: string): string {
	return resolve(base, f.trim().replace(/^"|"$/g, "")).replace(/\\/g, "/").toLowerCase();
}

function informe(r: Resultado): string {
	const gasto = r.gastados ? `; gastó ${r.gastados.toLocaleString("es-PE")} en total (entrada ${(r.entrada ?? 0).toLocaleString("es-PE")}, salida ${(r.salida ?? 0).toLocaleString("es-PE")})` : "";
	const tokens = r.tokens ? `, ${r.tokens.toLocaleString("es-PE")} tokens de contexto al final${gasto}` : "";
	const cabeza = `### ${r.puesto} (${r.modelo}${r.respaldo ? `, por respaldo` : ""}${tokens}) ${r.ok ? "terminó" : "falló"}`;
	let cuerpo = r.ok ? r.texto : `Error: ${r.error}${r.texto ? `\n${r.texto}` : ""}`;
	if (Buffer.byteLength(cuerpo, "utf8") > TOPE_INFORME) {
		const carpeta = join(tmpdir(), "organizacion-agentica-informes");
		mkdirSync(carpeta, { recursive: true });
		const archivo = join(carpeta, `${Date.now()}-${r.puesto}.md`);
		writeFileSync(archivo, cuerpo, "utf8");
		let corte = cuerpo.slice(0, TOPE_INFORME);
		while (Buffer.byteLength(corte, "utf8") > TOPE_INFORME) corte = corte.slice(0, -200);
		cuerpo = `${corte}\n\n[Report truncated at ${TOPE_INFORME} bytes. Full text: ${archivo} (read it only if you need the rest).]`;
	}
	return `${cabeza}\n\n${cuerpo}`;
}

const TAREA = {
	type: "object",
	additionalProperties: false,
	required: ["puesto", "encargo"],
	properties: {
		puesto: { type: "string", description: "Name of the role (puesto) to use." },
		encargo: { type: "string", description: "Self-contained task: goal, scope, relevant paths, what to return. The subagent has not seen this conversation." },
		archivos: { type: "array", items: { type: "string" }, description: "Required for writer roles: the exact files it may create or modify (relative paths)." },
		titulo: { type: "string", description: "Parallel mode: a short title of this task for the task board, different from the other tasks (e.g. 'Export sales')." },
		skills: { type: "array", items: { type: "string" }, description: "Names of the available skills this helper must read and follow." },
	},
} as const;

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["motivo"],
	properties: {
		motivo: { type: "string", enum: MOTIVOS, description: "Why delegating is justified (see the delegar rules)." },
		pidio: { type: "string", description: "When the person asked for helpers, several models or a review: their exact words from this conversation. The code checks them." },
		por_que: { type: "string", description: "For construir: in Spanish, one short line for the person on what the team will do." },
		destino: { type: "string", enum: ["local", "sale"], description: "For verificar: local (default) while the work stays on this computer; sale when it is about to be pushed, merged, published or delivered (adds the full security review)." },
		riesgo: { type: "string", description: "For verificar with destino local: the one serious thing to look at, e.g. 'money: the total with a discount and a returned item'." },
		continuar: { type: "string", description: "Single mode, writer roles: go on with a helper that already wrote something in this session, to correct or finish it (the name its report gives). encargo carries only what is new." },
		skills: { type: "array", items: { type: "string" }, description: "Single mode: names of the available skills this helper must read and follow." },
		puesto: { type: "string", description: "Single mode: the role." },
		encargo: { type: "string", description: "Single mode: the task." },
		archivos: { type: "array", items: { type: "string" }, description: "Single mode, writer roles: files it may touch." },
		tareas: { type: "array", items: TAREA, description: "Parallel mode: up to 8 tasks (4 run at a time)." },
		acuerdo: { type: "string", description: "Parallel mode: what the tasks share, decided by you (formats, names, interfaces, constants). Every helper receives it and must follow it." },
		cadena: { type: "array", items: TAREA, description: "Chain mode: steps in order; {anterior} in a task is replaced by the previous step's report." },
	},
} as const;

type Tarea = { puesto: string; encargo: string; archivos?: string[]; titulo?: string; skills?: string[] };
type Params = { motivo: (typeof MOTIVOS)[number]; riesgo?: string; pidio?: string; por_que?: string; continuar?: string; skills?: string[]; destino?: "local" | "sale"; puesto?: string; encargo?: string; archivos?: string[]; tareas?: Tarea[]; cadena?: Tarea[]; acuerdo?: string };

export function admitir(p: Params, puestos: Puesto[]): string | undefined {
	if (ES_SUBAGENTE) return "Subagents cannot delegate. Do the work yourself or report back what should be delegated.";
	const modos = [p.puesto && p.encargo, p.tareas?.length, p.cadena?.length].filter(Boolean).length;
	if (modos !== 1) return "Give exactly one mode: puesto + encargo, tareas (parallel) or cadena (chain).";
	if (!MOTIVOS.includes(p.motivo)) return `motivo must be one of: ${MOTIVOS.join(", ")}.`;
	if (p.continuar?.trim() && !(p.puesto && puestos.find((x) => x.nombre === p.puesto)?.escritor)) return "continuar goes with one writer role: puesto + encargo.";
	if (p.acuerdo?.trim() && (p.tareas?.length ?? 0) < 2) return "acuerdo is only for tareas (two or more in parallel): put what a single task or a chain needs in its encargo.";
	const tareas: Tarea[] = p.tareas ?? p.cadena ?? [{ puesto: p.puesto!, encargo: p.encargo!, archivos: p.archivos }];
	if (tareas.length > MAX_TAREAS) return `At most ${MAX_TAREAS} tasks.`;
	for (const t of tareas) {
		const pu = puestos.find((x) => x.nombre === t.puesto);
		if (!pu) return `Unknown puesto "${t.puesto}". Available: ${puestos.map((x) => `${x.nombre} (${x.descripcion})`).join("; ") || "none"}.`;
		if (pu.escritor && !t.archivos?.length) return `Puesto "${pu.nombre}" writes files: declare the exact files it may touch in archivos.`;
		if (p.motivo === "mapear" && pu.escritor) return `mapear uses read-only roles; "${pu.nombre}" can write.`;
	}
	if (p.motivo === "construir" && (!p.puesto || !puestos.find((x) => x.nombre === p.puesto)?.escritor)) return "construir takes one writer role (puesto trabajador) with its encargo and archivos. For independent units at the same time use escribir_en_paralelo.";
	if (p.motivo === "escribir_en_paralelo" && !p.continuar?.trim()) {
		if (!p.tareas || p.tareas.length < 2) return "escribir_en_paralelo needs two or more independent tareas.";
		const vistos = new Map<string, string>();
		for (const t of p.tareas) for (const a of t.archivos ?? []) {
			const k = norm(a).toLowerCase();
			if (vistos.has(k)) return `Parallel writers cannot share files: "${a}" is in "${vistos.get(k)}" and "${t.puesto}". Split the units differently or run them in sequence.`;
			vistos.set(k, t.puesto);
		}
	}
	return undefined;
}

async function enParalelo<T, R>(items: T[], n: number, f: (x: T, i: number) => Promise<R>): Promise<R[]> {
	const salida: R[] = new Array(items.length);
	let siguiente = 0;
	await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
		while (siguiente < items.length) { const i = siguiente++; salida[i] = await f(items[i]!, i); }
	}));
	return salida;
}

const SENAL_REPARTO = Symbol.for("organizacion-agentica.reparto");

function equipoDeAhora(ctx: ExtensionContext, nombrado?: Nombrado): { equipo: Equipo; mismoModelo: boolean } | undefined {
	const senal = (globalThis as { [SENAL_REPARTO]?: { modeloDe?: (puesto: string, cwd: string) => string | null | undefined; respaldosDe?: (puesto: string, cwd: string) => string[] } })[SENAL_REPARTO];
	const actual = ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : "";
	const nombre = (m: string) => ctx.modelRegistry?.find?.(m.slice(0, m.indexOf("/")), m.slice(m.indexOf("/") + 1))?.name ?? m.slice(m.indexOf("/") + 1);
	const asignado = elNombrado(nombrado, { id: "trabajador", nivel: "ejecucion" }, ctx)?.ocupa ?? senal?.modeloDe?.("trabajador", ctx.cwd);
	if (asignado === null) return undefined;
	const construye = asignado || actual;
	const familias = leerArchivoReparto(getAgentDir())?.familias;
	const libres = [senal?.modeloDe?.("verificador", ctx.cwd) || actual, ...(senal?.respaldosDe?.("verificador", ctx.cwd) ?? [])];
	const revisa = quienRevisa(libres, { dirige: actual, construye, familia: (m) => familiaDe(m, familias), escribieron: modelosQueEscribieron(), autores: autoresDeLaConversacion() }) ?? actual;
	return { equipo: { dirige: nombre(actual), construye: nombre(construye), revisa: nombre(revisa) }, mismoModelo: construye === actual };
}

const registro = new RegistroDeEncargos<Resultado>();

export default function delegar(pi: ExtensionAPI): void {
	if (ES_SUBAGENTE) return;
	acciones().medir = medir;

	const conEquipo = new Map<string, boolean>();
	const guardadas = new Map<string, { archivo: string; modelo: string; archivos: string[]; cwd: string }>();
	let carpetaDeConversaciones: string | undefined;
	const nuevaConversacion = (): string => {
		carpetaDeConversaciones ??= mkdtempSync(join(tmpdir(), "oa-ayudantes-"));
		return join(carpetaDeConversaciones, `${randomUUID()}.jsonl`);
	};
	const claveLibre = (t: { titulo?: string; puesto?: string }) => {
		const base = (t.titulo?.trim() || t.puesto || "").toLowerCase();
		let clave = base;
		for (let n = 2; guardadas.has(clave); n++) clave = `${base} ${n}`;
		return clave;
	};
	pi.on("session_shutdown", () => {
		guardadas.clear();
		try {
			if (carpetaDeConversaciones) borrar(carpetaDeConversaciones, { carpeta: true });
		} catch {
		}
		carpetaDeConversaciones = undefined;
	});
	const skillsDisponibles = (): SkillDisponible[] =>
		(pi.getCommands?.() ?? []).filter((c) => c.source === "skill").map((c) => ({ nombre: c.name.replace(/^skill:/, ""), ruta: c.sourceInfo.path }));
	pi.on("input", (evento, ctx) => {
		if (evento.source === "interactive" && conEquipo.get(ctx.cwd) === false) conEquipo.delete(ctx.cwd);
		return { action: "continue" as const };
	});
	const permisoDelEquipo = async (p: Params, palabras: string, ctx: ExtensionContext): Promise<string | undefined> => {
		const PREFIERE = "the person prefers that you do this one yourself, without other models. Go on with your plan and check it against their request before delivering.";
		if (conEquipo.get(ctx.cwd) === false) return PREFIERE;
		const ahora = equipoDeAhora(ctx, modeloNombrado(p.pidio, palabras, "hace"));
		if (!ahora) return undefined;
		const { equipo, mismoModelo } = ahora;
		if (mismoModelo) return "the role that builds has the same model as this conversation, so a team adds cost and nothing else. Do it yourself.";
		if (conEquipo.get(ctx.cwd) === undefined && ctx.hasUI && !nombraAOtro(p.pidio, palabras)) {
			const { titulo, opciones } = preguntaDelEquipo(equipo, p.por_que);
			conEquipo.set(ctx.cwd, (await elegir(ctx, titulo, opciones, CON_EQUIPO)) === CON_EQUIPO);
		}
		return conEquipo.get(ctx.cwd) === false ? PREFIERE : undefined;
	};

	pi.registerTool({
		name: "delegar",
		exposure: "deferred",
		label: "Delegar",
		description: enEspanol("delegar, subagentes, ayudantes",
			"Delegate work to subagents (roles defined as puestos), each with a fresh context and its own model. Modes: one (puesto + encargo), parallel (tareas) or chain (cadena, with {anterior}). " +
			"Requires a motivo; returns each subagent's report (capped). Roles available: " + (leerPuestos().map((x) => `${x.nombre}: ${x.descripcion}`).join("; ") || "none")),
		promptSnippet: "Delegate a justified unit of work to a subagent role",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as Params;
			const quienes = (p.tareas ?? p.cadena ?? [{ puesto: p.puesto ?? "?" }]).map((t) => t.puesto).join(p.cadena ? " → " : ", ");
			return new Text(theme.fg("toolTitle", `↳ delegar · ${p.motivo}`) + theme.fg("muted", ` · ${quienes}`), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((x) => (x.type === "text" ? x.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n").filter((l) => l.startsWith("###")).join("  ") || texto.split("\n")[0] || ""), 0, 0);
		},
		async execute(_id, params, senal, _alActualizar, ctx) {
			const p = { ...(params as Params) };
			const responder = (t: string, error = false, corrieron = 0) => ({ content: [{ type: "text" as const, text: t }], details: { corrieron }, isError: error });
			const puestos = leerPuestos();
			const seguida = p.continuar?.trim() ? guardadas.get(p.continuar.trim().toLowerCase()) : undefined;
			if (p.continuar?.trim() && seguida?.cwd !== ctx.cwd) return responder(`Not delegated: there is no helper "${p.continuar}" to go on with here. Available: ${[...guardadas].filter(([, g]) => g.cwd === ctx.cwd).map(([k]) => k).join(", ") || "none"}. Correct it yourself.`, true);
			if (seguida && !p.archivos?.length) p.archivos = seguida.archivos;
			const rechazo = admitir(p, puestos);
			if (rechazo) return responder(`Not delegated: ${rechazo}`, true);
			const rama = ctx.sessionManager?.getBranch?.() ?? [];
			const sinSustento = seguida ? undefined : motivoSinSustento(p, { palabras: palabrasDeLaPersona(rama), uso: ctx.getContextUsage?.() });
			if (sinSustento) return responder(`Not delegated: ${sinSustento}`, true);
			const disponibles = skillsDisponibles();
			const sinSkill = [...(p.skills ?? []), ...(p.tareas ?? p.cadena ?? []).flatMap((t) => t.skills ?? [])];
			const { faltan } = skillsPedidas(sinSkill, disponibles);
			if (faltan.length) return responder(`Not delegated: unknown skills: ${faltan.join(", ")}. Available: ${disponibles.map((s) => s.nombre).join(", ") || "none"}.`, true);
			if (p.motivo === "construir") {
				if (modo() === "plan") return responder("Not delegated: this session is in PLAN mode; nothing is built until the person approves the plan.", true);
				const sinEquipo = seguida ? undefined : await permisoDelEquipo(p, palabrasDeLaPersona(rama), ctx);
				if (sinEquipo) return responder(`Not delegated: ${sinEquipo}`);
			}
			const nivel = pi.getThinkingLevel();
			const buscar = (n: string) => puestos.find((x) => x.nombre === n)!;
			const deLaPersona = (p.motivo === "escribir_en_paralelo" || p.motivo === "contexto") && !seguida ? pedidoParaUnaParte(pedidoDeLaPersona(rama)) : "";
			const elRiesgo = p.motivo === "verificar" && p.riesgo?.trim() ? `\n\nThe serious risk to settle first: ${p.riesgo.trim()}` : "";
			const conArchivos = (t: Tarea) => conInstrucciones({ ...t, encargo: `${t.encargo}${elRiesgo}${buscar(t.puesto).escritor ? deLaPersona : ""}${pedidoDeSkills(skillsPedidas([...(p.skills ?? []), ...(t.skills ?? [])], disponibles).elegidas)}${tienePantalla(`${t.encargo} ${(t.archivos ?? p.archivos ?? []).join(" ")}`) ? `\n\n${COMO_MIRAR}` : ""}` });
			const conInstrucciones = (t: Tarea) => {
				const pu = buscar(t.puesto);
				return pu.escritor
					? `${t.encargo}\n\nYou may only create or modify these files: ${t.archivos!.join(", ")}. Do not touch anything else and do not commit. End with a short report: what changed, checks run and their results.\n\n${PEDIDO_CONTRATO}`
					: `${t.encargo}\n\nYou are read-only: do not change anything. End with a short report (aim for under 2,000 tokens) the parent can use without re-reading the files.\n\n${PEDIDO_CONTRATO}`;
			};
			const antes = cambiosGit(ctx.cwd);
			let resultados: Resultado[];
			const temporal = p.motivo === "verificar" ? mkdtempSync(join(tmpdir(), "oa-verificador-")).replace(/\\/g, "/") : undefined;
			const enTablero = !p.cadena?.length && (p.tareas?.length ?? 0) >= 2 ? p.tareas! : undefined;
			const borrarTemporalSinTapar = () => {
				try {
					if (temporal) borrar(temporal, { carpeta: true });
				} catch {
				}
			};
			let carpetaTablero: string | undefined;
			try {
				carpetaTablero = enTablero ? crearTablero(enTablero) : undefined;
			} catch (e) {
				borrarTemporalSinTapar();
				throw e;
			}
			const titulos = enTablero ? titulosDeTarjetas(enTablero) : [];
			const vigente: TableroVigente | undefined = carpetaTablero ? { carpeta: carpetaTablero } : undefined;
			if (vigente) subagentes().tablero = vigente;
			const cerrarTablero = () => {
				if (!vigente || !carpetaTablero) return [];
				const final = leerTablero(carpetaTablero);
				vigente.final = final;
				vigente.fin = Date.now();
				borrarTablero(carpetaTablero);
				try {
					acciones().redibujarPanel?.();
				} catch {
				}
				return final;
			};
			const claves = new Map<Resultado, string>();
			const palabras = palabrasDeLaPersona(rama);
			const nombradoPara = (pu: Puesto) => (seguida ? undefined : pu.escritor ? modeloNombrado(p.pidio, palabras, "hace") : pu.nivel === "control" ? modeloNombrado(p.pidio, palabras, "revisa") : undefined);
			const noFueElNombrado = (r: Resultado, pu: Puesto) => {
				const n = nombradoPara(pu);
				if (!n || r.modelo === "-" || esElNombrado(r.modelo, n, leerArchivoReparto(getAgentDir())?.familias)) return "";
				const nombre = /^(opus|sonnet)$/.test(n.palabra) ? `Claude ${n.palabra[0]!.toUpperCase()}${n.palabra.slice(1)}` : (NOMBRE_DE_FAMILIA[n.familia] ?? n.palabra);
				return `\n\n[The person named ${nombre}, and it was not ${nombre} who did this: it is not connected or not free now. Tell them who did it when you deliver.]`;
			};
			const lanzar = async (t: Tarea, i = 0): Promise<Resultado> => {
				const pu = buscar(t.puesto);
				const tablero = carpetaTablero ? { carpeta: carpetaTablero, n: i + 1, titulo: titulos[i] } : undefined;
				const encargo = tablero ? encargoEnParalelo(conArchivos(t), tablero.n, enTablero!.length, p.acuerdo) : conArchivos(t);
				const huella = huellaDeEncargo(pu.nombre, encargo, t.archivos);
				const d = registro.decidir(huella, huellaDelTrabajo(ctx.cwd));
				if (!d.lanzar) {
					const hora = new Date(d.hora).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });
					if (d.motivo === "en curso") return { puesto: pu.nombre, modelo: "-", ok: false, texto: "", error: `An identical task for ${pu.nombre} is already running (launched at ${hora}). Wait for its report instead of launching it again.`, costo: 0, tokens: 0 };
					return { ...d.resultado, costo: 0, texto: `[Same task already done in this session at ${hora} and nothing changed in the work since, so it was not launched again. This is its report. If something changed that Git does not show, say what in the task and delegate again.]\n\n${d.resultado.texto}` };
				}
				registro.empezar(huella);
				const conversacion: Conversacion | undefined = seguida ? { archivo: seguida.archivo, modelo: seguida.modelo } : pu.escritor ? { archivo: nuevaConversacion() } : undefined;
				try {
					const r = await correr(pu, temporal ? encargo + textoDeLaCarpetaTemporal(temporal) : encargo, ctx, nivel, senal, true, tablero, temporal, conversacion, nombradoPara(pu));
					if (conversacion && !seguida && r.modelo !== "ninguno" && existsSync(conversacion.archivo)) {
						const clave = claveLibre(t);
						guardadas.set(clave, { archivo: conversacion.archivo, modelo: r.modelo, archivos: t.archivos ?? [], cwd: ctx.cwd });
						claves.set(r, clave);
					}
					registro.terminar(huella, r, huellaDelTrabajo(ctx.cwd));
					return r;
				} catch (e) {
					registro.soltar(huella);
					throw e;
				}
			};
			try {
				if (p.cadena?.length) {
					resultados = [];
					let anterior = "";
					for (const paso of p.cadena) {
						const r = await lanzar({ ...paso, encargo: paso.encargo.replace(/\{anterior\}/g, anterior) });
						resultados.push(r);
						if (!r.ok) break;
						anterior = r.texto;
					}
				} else {
					const tareas: Tarea[] = p.tareas ?? [{ puesto: p.puesto!, encargo: p.encargo!, archivos: p.archivos }];
					resultados = await enParalelo(tareas, A_LA_VEZ, lanzar);
				}
			} catch (e) {
				try {
					cerrarTablero();
				} catch {
				}
				borrarTemporalSinTapar();
				throw e;
			}
			if (temporal) borrar(temporal, { carpeta: true });
			let finalDelTablero = "";
			if (carpetaTablero) finalDelTablero = `\n\nTask board at the end (decisions the helpers shared):\n${tableroEnTexto(cerrarTablero())}`;
			let aviso = "";
			const declarados = new Set([...(p.tareas ?? p.cadena ?? [{ puesto: p.puesto!, encargo: "", archivos: p.archivos }])].flatMap((t) => (t.archivos ?? []).map((a) => absoluta(ctx.cwd, a))));
			const despues = cambiosGit(ctx.cwd);
			if (antes && despues && declarados.size) {
				const fuera = [...despues].filter((f) => !antes.has(f) && !declarados.has(f));
				if (fuera.length) {
					aviso = `\n\nWARNING: files changed outside the declared ones: ${fuera.slice(0, 10).join(", ")}. Review them before continuing.`;
					if (ctx.hasUI) ctx.ui.notify(`Un subagente tocó archivos no declarados: ${fuera.slice(0, 3).join(", ")}${fuera.length > 3 ? "…" : ""}`, "warning");
				}
			}
			const lista: Tarea[] = p.cadena ?? p.tareas ?? [{ puesto: p.puesto!, encargo: p.encargo!, archivos: p.archivos }];
			const nuevos = antes && despues ? new Set([...despues].filter((f) => !antes.has(f))) : undefined;
			const revisiones = resultados.map((r, i) => {
				if (!r.ok) return "";
				const t = lista[i]!;
				const escritor = buscar(t.puesto).escritor;
				const contrato = leerContrato(r.texto);
				const problemas = revisarContrato(contrato, {
					escritor,
					declarados: (t.archivos ?? []).map((a) => absoluta(ctx.cwd, a)),
					cambiados: despues,
					nuevos,
					existe: (a) => lecturasDeRuta(a, ctx.cwd, tmpdir()).some((l) => existsSync(l)),
					normalizar: (a) => {
						const lecturas = lecturasDeRuta(a, ctx.cwd, tmpdir());
						return absoluta(ctx.cwd, lecturas.find((l) => existsSync(l)) ?? lecturas[0]!);
					},
				});
				if (problemas.length) return `\n\n[Contract check: ⚠ ${problemas.join("; ")}. Verify this before relying on the report.]`;
				const comprobado = escritor ? (despues ? "matches Git" : "no Git to compare") : "all exist";
				return `\n\n[Contract check: ✓ ${contrato!.archivos.length} file(s) named, ${comprobado}.]`;
			});
			const costo = resultados.reduce((s, r) => s + r.costo, 0);
			const ok = resultados.filter((r) => r.ok).length;
			return responder(`Delegated (${p.motivo}): ${ok}/${resultados.length} finished, cost $${costo.toFixed(4)}.\n\n${resultados.map((r, i) => informe(r) + noFueElNombrado(r, buscar(lista[i]!.puesto)) + revisiones[i] + (claves.has(r) ? `\n\n[To correct this one: continuar "${claves.get(r)}".]` : "")).join("\n\n---\n\n")}${finalDelTablero}${aviso}`, ok === 0, resultados.filter((r) => r.modelo !== "ninguno" && r.modelo !== "-").length);
		},
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLA)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLA}` : REGLA;
		return undefined;
	});
}
