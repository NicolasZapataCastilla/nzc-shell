import { getAgentDir, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acciones } from "./acciones.ts";
import type { Nombrado } from "./admision.ts";
import { argumentosLivianos, EXTENSION_DEL_TOPE, queHace } from "./ayudante.ts";
import { borrar } from "./borrar.ts";
import { lineaDelPuesto } from "./configuracion.ts";
import { consumoDe } from "./cuentas/consumo.ts";
import { estadoDelCupo, leerCupo } from "./cupo.ts";
import { calificarDificil, ENCARGO_DIFICIL, prepararTareaDificil } from "./medicion-dificil.ts";
import { type CorridaDeForma, calificar, ENCARGO, ENCARGO_JEFE, ENCARGO_REVISOR, encargoArreglo, encargoConPlan, type Forma, HERRAMIENTAS_DE_LECTURA, HERRAMIENTAS_DE_MEDICION, LIMITE_MS, type Medicion, type OpcionesMedir, prepararTarea, type Rol, sinHallazgos } from "./medicion.ts";
import { anotarMedicion, anotarResultado } from "./postulantes.ts";
import type { Puesto } from "./puestos.ts";
import { anotarAutor, autoresDeLaConversacion, modelosQueEscribieron, candidatos, clasificarFalla, enPausa, esfuerzoPosible, type Filtros, pasoNombrado, pausar } from "./reglas-reparto.ts";
import { cadena, esLocal, esSensible, familiaDe, filaDelPuesto, leerArchivoReparto, type Paso, repartoVigente, TOPE_POR_NIVEL } from "./reparto.ts";
import { elegir } from "./selector.ts";
import { idsVigentes } from "./sugerencia.ts";
import { temperaturaDelAyudante } from "./temperatura.ts";
import { anotar, type TableroVigente } from "./tablero-de-tareas.ts";

export type FilaSubagente = { id: number; puesto: string; modelo: string; inicio: number; fin?: number; ok?: boolean; costo?: number; titulo?: string; estado?: string; ahora?: string; detener?: () => void };
export type ConTablero = { carpeta: string; n: number; titulo?: string };
export type Conversacion = { archivo: string; modelo?: string };
type Avance = { costo?: number; ahora?: string };
const ESPACIO = Symbol.for("organizacion-agentica.subagentes");
const global = globalThis as typeof globalThis & { [ESPACIO]?: { siguiente: number; filas: FilaSubagente[]; tablero?: TableroVigente } };
export const subagentes = () => (global[ESPACIO] ??= { siguiente: 1, filas: [] });
const corto = (m: string) => /fable|opus|sonnet|haiku|gpt-[\w.]+|deepseek|qwen|glm|gemini|kimi/i.exec(m)?.[0].toLowerCase() ?? m.split("/").pop()!.slice(0, 10);

export type Resultado = {
	puesto: string;
	modelo: string;
	ok: boolean;
	texto: string;
	error?: string;
	costo: number;
	tokens: number;
	respaldo?: string;
	gastados?: number;
	entrada?: number;
	salida?: number;
	herramientas?: { usadas: number; fallidas: number };
	version?: string;
};

function invocacionPi(args: string[]): { comando: string; args: string[] } {
	const script = process.argv[1];
	if (script && existsSync(script)) return { comando: process.execPath, args: [script, ...args] };
	return { comando: "pi", args };
}

function correrUnaVez(p: Puesto, modelo: string | undefined, esfuerzo: string | undefined, encargo: string, cwd: string, senal?: AbortSignal, tope = Number.POSITIVE_INFINITY, limiteMs?: number, tablero?: ConTablero, alAvanzar?: (a: Avance) => void, temporal?: string, conversacion?: string): Promise<Resultado> {
	return new Promise((resolver) => {
		const args = ["--mode", "json", "-p", ...(conversacion ? ["--session", conversacion] : ["--no-session"])];
		const temperatura = temperaturaDelAyudante(p.nombre, modelo);
		const conTope = Number.isFinite(tope) && !p.sinHerramientas;
		if (!p.contextoCompleto) args.push(...argumentosLivianos(p, modelo, getAgentDir(), !!tablero), ...(conTope ? ["-e", EXTENSION_DEL_TOPE] : []));
		if (modelo) args.push("--model", modelo);
		if (esfuerzo) args.push("--thinking", esfuerzo);
		if (p.sinHerramientas) args.push("--no-tools", "--no-mcp");
		else if (p.herramientas?.length) args.push("--tools", [...p.herramientas, ...(tablero ? ["tablero"] : [])].join(","));
		let carpetaInstr: string | undefined;
		if (p.instrucciones.trim()) {
			carpetaInstr = mkdtempSync(join(tmpdir(), "oa-puesto-"));
			const archivo = join(carpetaInstr, `${p.nombre}.md`);
			writeFileSync(archivo, p.instrucciones, "utf8");
			args.push("--append-system-prompt", archivo);
		}
		const inv = invocacionPi(args);
		const proceso = spawn(inv.comando, inv.args, {
			cwd,
			windowsHide: true,
			stdio: ["pipe", "pipe", "pipe"],
			env: {
				...process.env,
				OA_SUBAGENTE: "1",
				GENTLE_PI_AGENTS_CHILD: "1",
				PI_SKIP_VERSION_CHECK: "1",
				OA_MODO_INICIAL: p.escritor ? "normal" : "plan",
				...(tablero ? { OA_TABLERO: tablero.carpeta, OA_TARJETA: String(tablero.n) } : {}),
				...(temporal ? { OA_TEMPORAL: temporal } : {}),
				...(conTope ? { OA_TOPE: String(tope) } : {}),
				...(temperatura !== undefined ? { OA_TEMPERATURA: String(temperatura) } : {}),
			},
		});
		proceso.stdin.on("error", () => {});
		proceso.stdin.end(`Task: ${encargo}`);
		const r: Resultado = { puesto: p.nombre, modelo: modelo ?? "el de la sesión", ok: false, texto: "", costo: 0, tokens: 0, gastados: 0, entrada: 0, salida: 0, herramientas: { usadas: 0, fallidas: 0 } };
		let resto = "";
		let stderr = "";
		let gastados = 0;
		let pasoElTope = false;
		const linea = (l: string) => {
			if (!l.trim()) return;
			let e: { type?: string; isError?: boolean; toolName?: string; args?: { path?: string; file_path?: string; command?: string; accion?: string }; message?: { role?: string; content?: { type: string; text?: string }[]; usage?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number; totalTokens?: number; cost?: { total?: number } }; errorMessage?: string; model?: string } };
			try { e = JSON.parse(l); } catch { return; }
			if (e.type === "tool_execution_start" && e.toolName) {
				alAvanzar?.({ ahora: queHace(e.toolName, e.args) });
				return;
			}
			if (e.type === "tool_execution_end") {
				r.herramientas!.usadas++;
				if (e.isError) r.herramientas!.fallidas++;
				if (e.toolName === "tablero") alAvanzar?.({});
				return;
			}
			if (e.type === "message_end" && e.message?.role === "assistant") {
				const t = (e.message.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n").trim();
				if (t) r.texto = t;
				r.costo += e.message.usage?.cost?.total ?? 0;
				alAvanzar?.({ costo: r.costo });
				const total = e.message.usage?.totalTokens;
				r.tokens = total ?? r.tokens;
				gastados += total ?? 0;
				r.gastados = gastados;
				const u = e.message.usage;
				r.entrada! += (u?.input ?? 0) + (u?.cacheRead ?? 0) + (u?.cacheWrite ?? 0);
				r.salida! += u?.output ?? 0;
				if (gastados > tope && !pasoElTope) {
					pasoElTope = true;
					r.error = `se detuvo: pasó su tope de ${tope.toLocaleString("es-PE")} tokens en este encargo`;
					matar();
				}
				if (e.message.errorMessage) r.error = e.message.errorMessage;
				else if (!pasoElTope) r.error = undefined;
				if (e.message.model) {
					r.version = e.message.model;
					if (!modelo) r.modelo = e.message.model;
				}
			}
		};
		proceso.stdout.on("data", (d) => {
			resto += d.toString();
			const ls = resto.split("\n");
			resto = ls.pop() ?? "";
			for (const l of ls) linea(l);
		});
		proceso.stderr.on("data", (d) => { stderr += d.toString(); });
		const matar = () => { try { proceso.kill(); } catch {  } };
		senal?.addEventListener("abort", matar, { once: true });
		const reloj = limiteMs
			? setTimeout(() => {
				r.error = `se detuvo: no terminó en ${Math.round(limiteMs / 60_000)} minutos (tiempo agotado)`;
				pasoElTope = true;
				matar();
			}, limiteMs)
			: undefined;
		proceso.on("close", (codigo) => {
			if (reloj) clearTimeout(reloj);
			if (resto.trim()) linea(resto);
			if (carpetaInstr) borrar(carpetaInstr, { carpeta: true });
			r.ok = codigo === 0 && !r.error && !!r.texto;
			if (!r.ok && !r.error) r.error = stderr.trim().split("\n").slice(-3).join(" ") || `salió con código ${codigo}`;
			resolver(r);
		});
		proceso.on("error", (e) => resolver({ ...r, ok: false, error: e.message }));
	});
}

export function elNombrado(nombrado: Nombrado | undefined, p: { id: string; nivel?: Puesto["nivel"] }, ctx: ExtensionContext): Paso | undefined {
	if (!nombrado) return undefined;
	const archivo = leerArchivoReparto(getAgentDir());
	const reparto = repartoVigente(archivo, ctx.cwd)?.reparto;
	const conectados = ctx.modelRegistry?.getAvailable?.() ?? [];
	const ids = conectados.map((m) => `${m.provider}/${m.id}`);
	const local = (id: string) => esLocal(conectados.find((m) => `${m.provider}/${m.id}` === id));
	const vigentes = idsVigentes(ids, (m) => familiaDe(m, archivo?.familias), local);
	return pasoNombrado(nombrado, { fila: filaDelPuesto(reparto, p.id, p.nivel), reparto, disponibles: [...vigentes, ...ids], familias: archivo?.familias });
}

export async function correr(p: Puesto, encargo: string, ctx: ExtensionContext, nivelSesion: string, senalDeLaSesion?: AbortSignal, preguntar = true, tablero?: ConTablero, temporal?: string, conversacion?: Conversacion, nombrado?: Nombrado): Promise<Resultado> {
	const propia = new AbortController();
	if (senalDeLaSesion?.aborted) propia.abort();
	senalDeLaSesion?.addEventListener("abort", () => propia.abort(), { once: true });
	const senal = propia.signal;
	const carpetaPi = getAgentDir();
	const archivo = leerArchivoReparto(carpetaPi);
	const filaReparto = filaDelPuesto(repartoVigente(archivo, ctx.cwd)?.reparto, p.id, p.nivel);
	const deSesion = ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined;
	const seguido = conversacion?.modelo;
	const deLaFila: Paso[] = filaReparto ? cadena(filaReparto) : deSesion ? [{ ocupa: deSesion, esfuerzo: nivelSesion }] : [];
	const elegido = seguido ? { ocupa: seguido, esfuerzo: deLaFila.find((x) => x.ocupa === seguido)?.esfuerzo ?? filaReparto?.esfuerzo } : elNombrado(nombrado, p, ctx);
	const pasos: Paso[] = elegido ? [elegido, ...deLaFila.filter((x) => x.ocupa !== elegido.ocupa)] : deLaFila;
	const tope = filaReparto?.tope ?? TOPE_POR_NIVEL[p.nivel ?? "ejecucion"];
	const modeloDe = (m: string) => ctx.modelRegistry?.find?.(m.slice(0, m.indexOf("/")), m.slice(m.indexOf("/") + 1));
	const revisa = p.nivel === "control";
	const autores = revisa ? autoresDeLaConversacion() : undefined;
	if (autores && !autores.size && deSesion) autores.add(familiaDe(deSesion, archivo?.familias));
	const filtros: Filtros = {
		nivel: p.nivel,
		pausa: (m) => enPausa(carpetaPi, m),
		cupo: (m) => {
			const c = consumoDe(m.slice(0, m.indexOf("/")));
			const cupo = c ? estadoDelCupo(c, leerCupo()).nivel : undefined;
			return cupo === "aviso" && m === elegido?.ocupa ? "libre" : cupo;
		},
		sensible: esSensible(ctx.cwd),
		esLocal: (m) => esLocal(modeloDe(m)),
		autores,
		escribieron: revisa ? new Set([...modelosQueEscribieron(), ...(deSesion ? [deSesion] : [])]) : undefined,
		conversacion: !revisa && deSesion ? familiaDe(deSesion, archivo?.familias) : undefined,
		familias: archivo?.familias,
	};
	const ordenados = candidatos(pasos, filtros);
	const lista = seguido ? ordenados.filter((c) => c.ocupa === seguido) : [...ordenados.filter((c) => c.ocupa === elegido?.ocupa), ...ordenados.filter((c) => c.ocupa !== elegido?.ocupa)];
	const fila: FilaSubagente = { id: subagentes().siguiente++, puesto: p.nombre, modelo: corto(lista.find((c) => !c.salto)?.ocupa ?? lista[0]?.ocupa ?? "?"), inicio: Date.now(), detener: () => propia.abort() };
	if (tablero) {
		fila.titulo = tablero.titulo;
		fila.estado = "en_curso";
		anotarEnTarjeta(tablero, { estado: "en_curso" });
	}
	subagentes().filas = [...subagentes().filas.filter((f) => f.fin === undefined || Date.now() - f.fin < 120_000), fila].slice(-8);
	acciones().redibujarPanel?.();
	const alAvanzar = (a: Avance) => {
		if (a.costo !== undefined) fila.costo = a.costo;
		if (a.ahora !== undefined) fila.ahora = a.ahora;
		acciones().redibujarPanel?.();
	};
	const nombreDe = (m: string) => modeloDe(m)?.name ?? m.slice(m.indexOf("/") + 1);
	const avisar = (t: string) => ctx.hasUI && ctx.ui.notify(t, "warning");
	const motivos: string[] = [];
	let r: Resultado | undefined;
	const intentar = async (modelo: string, pedido: string | undefined) => {
		const e = esfuerzoPosible(pedido, modeloDe(modelo));
		if (e.cambio) avisar(`${nombreDe(modelo)} no admite el esfuerzo ${pedido}: usa ${e.esfuerzo}.`);
		if (ctx.hasUI) ctx.ui.notify(lineaDelPuesto(p.nombre, nombreDe(modelo), e.esfuerzo, !filaReparto), "info");
		fila.modelo = corto(modelo);
		acciones().redibujarPanel?.();
		if (conversacion && !seguido && existsSync(conversacion.archivo)) borrar(conversacion.archivo);
		const res = await correrUnaVez(p, modelo, e.esfuerzo, encargo, ctx.cwd, senal, tope, undefined, tablero, alAvanzar, temporal, conversacion?.archivo);
		if (res.ok && p.escritor) anotarAutor(familiaDe(modelo, archivo?.familias), modelo);
		if (!senal?.aborted) anotarResultado(carpetaPi, modelo, res.ok ? undefined : (clasificarFalla(res.error) ?? "otra"));
		return res;
	};
	for (const c of lista) {
		const antes = p.escritor ? huellaDelTrabajo(ctx.cwd) : undefined;
		const hasta = c.salto ? undefined : enPausa(carpetaPi, c.ocupa);
		if (c.salto || hasta) {
			motivos.push(`${nombreDe(c.ocupa)}: ${c.salto ?? `en pausa hasta las ${new Date(hasta!).toTimeString().slice(0, 5)}`}`);
			continue;
		}
		if (motivos.length) avisar(`El puesto ${p.nombre} no usó ${motivos.at(-1)}; lo hace ${nombreDe(c.ocupa)}.`);
		r = await intentar(c.ocupa, c.esfuerzo);
		if (r.ok || senal?.aborted) break;
		const tipo = clasificarFalla(r.error);
		if (tipo !== "cuenta" && tipo !== "pasajera") break;
		pausar(carpetaPi, c.ocupa, tipo);
		if (p.escritor && (antes === undefined || huellaDelTrabajo(ctx.cwd) !== antes)) {
			r.error = `${r.error ?? "falló"}. Dejó cambios a medias (o no se pudo comprobar sin Git): no pasa al respaldo; revisa lo que cambió antes de volver a encargarlo.`;
			break;
		}
		motivos.push(`${nombreDe(c.ocupa)}: ${(r.error ?? "").slice(0, 80)} (en pausa)`);
		r = undefined;
	}
	if (!r && !seguido && preguntar && ctx.hasUI && !senal?.aborted) {
		const eleccion = await preguntarUnaVez(p.id, async () => {
			const disponibles = (ctx.modelRegistry?.getAvailable?.() ?? []).map((m) => `${m.provider}/${m.id}`);
			const otros = idsVigentes(disponibles, (m) => familiaDe(m, archivo?.familias), filtros.esLocal).filter((m) => !enPausa(carpetaPi, m) && (!filtros.sensible || filtros.esLocal(m)) && !pasos.some((x) => x.ocupa === m));
			return elegir(ctx, `${p.nombre}: sin modelo disponible (${motivos.join("; ") || "ninguno asignado"}). ¿Esperas o usas otro esta vez?`, [ESPERAR, ...otros]);
		});
		if (eleccion && eleccion !== ESPERAR) r = await intentar(eleccion, filaReparto ? undefined : nivelSesion);
	}
	r ??= { puesto: p.nombre, modelo: "ninguno", ok: false, texto: "", costo: 0, tokens: 0, error: `sin modelo disponible para el puesto ${p.nombre}: ${motivos.join("; ") || "ninguno asignado"}` };
	if (motivos.length && r.ok) r.respaldo = fila.modelo;
	if (propia.signal.aborted && !senalDeLaSesion?.aborted) {
		r.ok = false;
		r.error = "se detuvo: la persona lo detuvo desde AGENTES AHORA";
	}
	fila.fin = Date.now();
	fila.detener = undefined;
	fila.ok = r.ok;
	if (tablero) anotarEnTarjeta(tablero, r.ok ? { estado: "hecha", ahora: "" } : { ahora: `did not finish: ${(r.error ?? "failed").slice(0, 200)}` });
	acciones().redibujarPanel?.();
	return r;
}

function anotarEnTarjeta(tablero: ConTablero, cambio: Parameters<typeof anotar>[2]): void {
	try {
		anotar(tablero.carpeta, tablero.n, cambio);
	} catch {
	}
}

const ESPERAR = "Esperar";
let colaDePreguntas: Promise<unknown> = Promise.resolve();
const respuestas = new Map<string, { eleccion: string | undefined; hora: number }>();
function preguntarUnaVez(puesto: string, preguntar: () => Promise<string | undefined>): Promise<string | undefined> {
	const turno = colaDePreguntas.then(async () => {
		const previa = respuestas.get(puesto);
		if (previa && Date.now() - previa.hora < 60_000) return previa.eleccion;
		const eleccion = await preguntar();
		respuestas.set(puesto, { eleccion, hora: Date.now() });
		return eleccion;
	});
	colaDePreguntas = turno.catch(() => undefined);
	return turno;
}

export function huellaDelTrabajo(cwd: string): string | undefined {
	try {
		const opciones = { cwd, encoding: "utf8" as const, timeout: 10_000, windowsHide: true, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] as ["ignore", "pipe", "ignore"] };
		const estado = execFileSync("git", ["--no-optional-locks", "status", "--porcelain", "-uall"], opciones);
		const diferencias = execFileSync("git", ["--no-optional-locks", "diff", "HEAD"], opciones);
		return createHash("sha256").update(estado).update(diferencias).digest("hex");
	} catch {
		return undefined;
	}
}

const PUESTO_MEDICION: Puesto = { id: "medicion", nombre: "Medición", descripcion: "La tarea fija de la medición base", herramientas: HERRAMIENTAS_DE_MEDICION, nivel: "ejecucion", instrucciones: "", escritor: true, archivo: "" };

export async function medir(modelo: string, o: OpcionesMedir): Promise<Medicion> {
	const carpetaPi = getAgentDir();
	const esfuerzo = esfuerzoPosible(o.esfuerzo, o.catalogo).esfuerzo;
	const fila: FilaSubagente = { id: subagentes().siguiente++, puesto: "Medición", modelo: corto(modelo), inicio: Date.now() };
	subagentes().filas = [...subagentes().filas.filter((f) => f.fin === undefined || Date.now() - f.fin < 120_000), fila].slice(-8);
	acciones().redibujarPanel?.();
	const antes = o.usoDeLaCuenta?.();
	const m: Medicion = { fecha: new Date().toISOString(), esfuerzo, corridas: [] };
	try {
		for (let i = 0; i < o.veces; i++) {
			if (o.senal?.aborted) break;
			o.alAvanzar?.(i + 1, o.veces);
			const dir = mkdtempSync(join(tmpdir(), "oa-medicion-"));
			try {
				prepararTarea(dir);
				const inicio = Date.now();
				const res = await correrUnaVez(PUESTO_MEDICION, modelo, esfuerzo, ENCARGO, dir, o.senal, TOPE_POR_NIVEL.ejecucion, LIMITE_MS);
				if (o.senal?.aborted) break;
				const falla = res.ok ? undefined : res.error?.includes("tiempo agotado") ? "pasajera" : (clasificarFalla(res.error) ?? "otra");
				anotarResultado(carpetaPi, modelo, falla);
				m.corridas.push({
					...calificar(dir),
					ok: res.ok,
					...(res.ok ? {} : { error: res.error }),
					segundos: (Date.now() - inicio) / 1000,
					tokens: res.gastados ?? res.tokens,
					entrada: res.entrada ?? 0,
					salida: res.salida ?? 0,
					costo: res.costo,
					herramientas: res.herramientas ?? { usadas: 0, fallidas: 0 },
					...(res.version ? { version: res.version } : {}),
				});
				if (falla === "cuenta") {
					pausar(carpetaPi, modelo, "cuenta");
					break;
				}
			} finally {
				try { borrar(dir, { carpeta: true }); } catch {  }
			}
		}
	} finally {
		if (o.senal?.aborted) m.cancelada = true;
		const despues = o.usoDeLaCuenta?.();
		if (antes !== undefined && despues !== undefined) m.usoCuenta = { antes, despues };
		if (m.corridas.length) anotarMedicion(carpetaPi, modelo, m);
		fila.fin = Date.now();
		fila.ok = !m.cancelada && m.corridas.length > 0 && m.corridas.every((c) => c.ok);
		acciones().redibujarPanel?.();
	}
	return m;
}

const PUESTO_LECTOR_MEDICION: Puesto = { id: "medicion-lectura", nombre: "Medición (lectura)", descripcion: "Jefe o revisor de la medición de formas", herramientas: HERRAMIENTAS_DE_LECTURA, nivel: "control", instrucciones: "", escritor: false, archivo: "" };

export async function medirForma(forma: Forma, o: { trabajador: string; experto: string; esfuerzo?: string; senal?: AbortSignal; dir?: string; tarea?: "base" | "dificil" }): Promise<CorridaDeForma> {
	const tarea = o.tarea ?? "base";
	const dificil = tarea === "dificil";
	const dir = o.dir ?? mkdtempSync(join(tmpdir(), "oa-formas-"));
	const roles: Rol[] = [];
	const inicio = Date.now();
	const paso = async (rol: Rol["rol"], puesto: Puesto, modelo: string, encargo: string) => {
		const t0 = Date.now();
		const tope = TOPE_POR_NIVEL[puesto.nivel ?? "ejecucion"];
		const r = await correrUnaVez(puesto, modelo, o.esfuerzo, encargo, dir, o.senal, tope, LIMITE_MS);
		roles.push({ rol, modelo, ok: r.ok, ...(r.ok ? {} : { error: r.error }), segundos: (Date.now() - t0) / 1000, tokens: r.gastados ?? r.tokens, entrada: r.entrada ?? 0, salida: r.salida ?? 0 });
		return r;
	};
	try {
		if (dificil) prepararTareaDificil(dir);
		else prepararTarea(dir);
		let encargo = dificil ? ENCARGO_DIFICIL : ENCARGO;
		if (forma === "C") {
			const jefe = await paso("jefe", PUESTO_LECTOR_MEDICION, o.experto, ENCARGO_JEFE);
			if (jefe.ok && jefe.texto.trim()) encargo = encargoConPlan(jefe.texto, encargo);
		}
		const trabajo = await paso("trabajador", PUESTO_MEDICION, forma === "D" ? o.experto : o.trabajador, encargo);
		let revisado: string | undefined;
		if ((forma === "B" || forma === "C") && trabajo.ok && !o.senal?.aborted) {
			const revision = await paso("revisor", PUESTO_LECTOR_MEDICION, o.experto, ENCARGO_REVISOR);
			revisado = revision.texto;
			if (revision.ok && !sinHallazgos(revision.texto) && !o.senal?.aborted) await paso("arreglo", PUESTO_MEDICION, o.trabajador, encargoArreglo(revision.texto));
		}
		const leerFinal = (n: string) => {
			try {
				return readFileSync(join(dir, n), "utf8");
			} catch {
				return undefined;
			}
		};
		return {
			...(dificil ? calificarDificil(dir) : calificar(dir)),
			archivos: { informe: leerFinal("informe.md"), hallazgos: leerFinal("hallazgos.md") },
			...(revisado !== undefined ? { revision: revisado } : {}),
			forma,
			tarea,
			ok: roles.every((r) => r.ok),
			segundos: (Date.now() - inicio) / 1000,
			tokens: roles.reduce((a, r) => a + r.tokens, 0),
			roles,
		};
	} finally {
		if (!o.dir) {
			try { borrar(dir, { carpeta: true }); } catch {  }
		}
	}
}
