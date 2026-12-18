import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { borrar } from "../lib/borrar.ts";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { acciones } from "../lib/acciones.ts";
import { leerPuestos, type Puesto } from "../lib/puestos.ts";
import { huellaDeEncargo, RegistroDeEncargos } from "../lib/encargos.ts";
import { textoDeLaCarpetaTemporal } from "../lib/hallazgos.ts";
import { borrarTablero, crearTablero, encargoEnParalelo, leerTablero, type TableroVigente, tableroEnTexto, titulosDeTarjetas } from "../lib/tablero-de-tareas.ts";
import { lecturasDeRuta, leerContrato, PEDIDO_CONTRATO, revisarContrato } from "../lib/contrato.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { correr, huellaDelTrabajo, medir, type Resultado, subagentes } from "../lib/subagentes.ts";

export const ES_SUBAGENTE = process.env.OA_SUBAGENTE === "1";
const TOPE_INFORME = 16 * 1024;
const MAX_TAREAS = 8;
const A_LA_VEZ = 4;
const MOTIVOS = ["mapear", "verificar", "escribir_en_paralelo", "contexto"] as const;

const REGLA = [
	"<delegar>",
	"Work alone by default; each subagent starts from zero and costs tokens. Use the delegar tool only for one of these reasons:",
	"- mapear: understanding needs more than one round of reading or about 5 searches in a row; send a read-only explorer that returns a short summary.",
	"- verificar: only a change that touches a named high-risk item (1 irreversible data, 2 security or secrets, 3 contracts others use, 4 concurrency, 5 delivery or environment, 6 no test would catch a regression) gets an independent verifier. A re-review sends only the fixed findings; stop after two passes in a row with no new findings, or at the fourth.",
	"- escribir_en_paralelo: only two or more independent units, each over about 100 lines, with no files in common, each with its own goal and nothing it needs from this conversation; work that depends on what you are doing stays with you. Decide yourself anything the units share (a format, a name, an interface) and give it in acuerdo; the helpers follow it and do not choose it. Give each task a short titulo of its own.",
	"- contexto: the session is near 150k tokens or 15% of the model window; delegate the next unit.",
	"Give each subagent a self-contained task (it has not seen this conversation). Writers must declare the files they will touch.",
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
	},
} as const;

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["motivo"],
	properties: {
		motivo: { type: "string", enum: MOTIVOS, description: "Why delegating is justified (see the delegar rules)." },
		riesgo: { type: "string", description: "Required for verificar: the high-risk item, e.g. 'Risk: item 2 (security)'." },
		puesto: { type: "string", description: "Single mode: the role." },
		encargo: { type: "string", description: "Single mode: the task." },
		archivos: { type: "array", items: { type: "string" }, description: "Single mode, writer roles: files it may touch." },
		tareas: { type: "array", items: TAREA, description: "Parallel mode: up to 8 tasks (4 run at a time)." },
		acuerdo: { type: "string", description: "Parallel mode: what the tasks share, decided by you (formats, names, interfaces, constants). Every helper receives it and must follow it." },
		cadena: { type: "array", items: TAREA, description: "Chain mode: steps in order; {anterior} in a task is replaced by the previous step's report." },
	},
} as const;

type Tarea = { puesto: string; encargo: string; archivos?: string[]; titulo?: string };
type Params = { motivo: (typeof MOTIVOS)[number]; riesgo?: string; puesto?: string; encargo?: string; archivos?: string[]; tareas?: Tarea[]; cadena?: Tarea[]; acuerdo?: string };

export function admitir(p: Params, puestos: Puesto[]): string | undefined {
	if (ES_SUBAGENTE) return "Subagents cannot delegate. Do the work yourself or report back what should be delegated.";
	const modos = [p.puesto && p.encargo, p.tareas?.length, p.cadena?.length].filter(Boolean).length;
	if (modos !== 1) return "Give exactly one mode: puesto + encargo, tareas (parallel) or cadena (chain).";
	if (!MOTIVOS.includes(p.motivo)) return `motivo must be one of: ${MOTIVOS.join(", ")}.`;
	if (p.acuerdo?.trim() && (p.tareas?.length ?? 0) < 2) return "acuerdo is only for tareas (two or more in parallel): put what a single task or a chain needs in its encargo.";
	const tareas: Tarea[] = p.tareas ?? p.cadena ?? [{ puesto: p.puesto!, encargo: p.encargo!, archivos: p.archivos }];
	if (tareas.length > MAX_TAREAS) return `At most ${MAX_TAREAS} tasks.`;
	for (const t of tareas) {
		const pu = puestos.find((x) => x.nombre === t.puesto);
		if (!pu) return `Unknown puesto "${t.puesto}". Available: ${puestos.map((x) => `${x.nombre} (${x.descripcion})`).join("; ") || "none"}.`;
		if (pu.escritor && !t.archivos?.length) return `Puesto "${pu.nombre}" writes files: declare the exact files it may touch in archivos.`;
		if (p.motivo === "mapear" && pu.escritor) return `mapear uses read-only roles; "${pu.nombre}" can write.`;
	}
	if (p.motivo === "verificar" && !/item\s*[1-6]|irreversib|secur|segurid|secret|contrat|contract|concurren|deliver|despliegue|entorno|environment|regress/i.test(p.riesgo ?? ""))
		return "verificar needs riesgo naming the high-risk item (1 irreversible data, 2 security or secrets, 3 contracts, 4 concurrency, 5 delivery or environment, 6 no test would catch a regression). Without one, verify it yourself.";
	if (p.motivo === "escribir_en_paralelo") {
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

const registro = new RegistroDeEncargos<Resultado>();

export default function delegar(pi: ExtensionAPI): void {
	if (ES_SUBAGENTE) return;
	acciones().medir = medir;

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
			const p = params as Params;
			const responder = (t: string, error = false) => ({ content: [{ type: "text" as const, text: t }], details: {}, isError: error });
			const puestos = leerPuestos();
			const rechazo = admitir(p, puestos);
			if (rechazo) return responder(`Not delegated: ${rechazo}`, true);
			const nivel = pi.getThinkingLevel();
			const buscar = (n: string) => puestos.find((x) => x.nombre === n)!;
			const conArchivos = (t: Tarea) => {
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
				try {
					const r = await correr(pu, temporal ? encargo + textoDeLaCarpetaTemporal(temporal) : encargo, ctx, nivel, senal, true, tablero, temporal);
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
			return responder(`Delegated (${p.motivo}): ${ok}/${resultados.length} finished, cost $${costo.toFixed(4)}.\n\n${resultados.map((r, i) => informe(r) + revisiones[i]).join("\n\n---\n\n")}${finalDelTablero}${aviso}`, ok === 0);
		},
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLA)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLA}` : REGLA;
		return undefined;
	});
}
