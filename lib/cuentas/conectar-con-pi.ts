import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { escribirSeguro } from "../escribir.ts";

export type TipoDeEntrada = "oauth" | "api_key";

type ProveedorDePi = { id: string; name: string; auth: { oauth?: unknown; apiKey?: { login?: unknown } } };

export type OpcionDeConexion = { id: string; nombre: string; tipo: TipoDeEntrada; etiqueta: string };

type Pregunta =
	| { type: "text" | "secret" | "manual_code"; message: string; placeholder?: string; signal?: AbortSignal }
	| { type: "select"; message: string; options: readonly { id: string; label: string; description?: string }[]; signal?: AbortSignal };

type Evento =
	| { type: "info" | "progress"; message: string }
	| { type: "auth_url"; url: string; instructions?: string }
	| { type: "device_code"; userCode: string; verificationUri: string };

export type Interaccion = { signal: AbortSignal; prompt(p: Pregunta): Promise<string>; notify(e: Evento): void };

export type RuntimeDePi = {
	getProviders(): readonly ProveedorDePi[];
	getProvider?(id: string): ProveedorDePi | undefined;
	login(id: string, tipo: TipoDeEntrada, interaccion: Interaccion, opciones?: { agentName?: string; getDeviceId?: () => string }): Promise<unknown>;
	listCredentials?(opciones?: { signal?: AbortSignal }): Promise<readonly { providerId: string; type: string }[]>;
	logout?(id: string, opciones?: { signal?: AbortSignal }): Promise<void>;
	getProviderAuthStatus?(id: string): { configured: boolean };
};

export type VentanasDeEntrada = {
	elegir(titulo: string, opciones: string[], actual?: string): Promise<string | undefined>;
	pedir(titulo: string, signal?: AbortSignal): Promise<string | undefined>;
	conEnlace(titulo: string, o: { enlace: () => string | undefined; signal?: AbortSignal; campo?: boolean }): Promise<string | undefined>;
	avisar(texto: string, tipo?: "info" | "warning" | "error"): void;
};

const SUSCRIPCIONES: { ids: readonly string[]; nombre: string; detalle: string }[] = [
	{ ids: ["openai-codex", "openai"], nombre: "ChatGPT", detalle: "suscripción Plus o Pro, entras con tu cuenta" },
];
const CLAVES_DESTACADAS = ["deepseek", "openai", "anthropic", "google", "openrouter"];
const CANCELADA = "Login cancelled";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function opcionesDeConexion(proveedores: readonly ProveedorDePi[], tipo?: TipoDeEntrada): OpcionDeConexion[] {
	const porId = new Map(proveedores.map((p) => [p.id, p]));
	const salida: OpcionDeConexion[] = [];
	if (tipo !== "api_key") {
		for (const s of SUSCRIPCIONES) {
			const id = s.ids.find((i) => porId.get(i)?.auth.oauth);
			if (id) salida.push({ id, nombre: s.nombre, tipo: "oauth", etiqueta: `${s.nombre} · ${s.detalle}` });
		}
	}
	if (tipo !== "oauth") {
		for (const id of CLAVES_DESTACADAS) {
			const p = porId.get(id);
			if (p?.auth.apiKey?.login) salida.push({ id, nombre: p.name, tipo: "api_key", etiqueta: `${p.name} · clave de API` });
		}
	}
	return salida;
}

const nombreDeEntrada = (tipo: TipoDeEntrada) => (tipo === "oauth" ? "entras con tu cuenta" : "clave de API");

export function todasLasConexiones(proveedores: readonly ProveedorDePi[], tipo?: TipoDeEntrada): OpcionDeConexion[] {
	const cortas = new Set(opcionesDeConexion(proveedores, tipo).map((o) => `${o.id}:${o.tipo}`));
	const salida: OpcionDeConexion[] = [];
	for (const p of [...proveedores].sort((a, b) => a.name.localeCompare(b.name))) {
		const tipos: TipoDeEntrada[] = [];
		if (tipo !== "api_key" && p.auth.oauth) tipos.push("oauth");
		if (tipo !== "oauth" && p.auth.apiKey?.login) tipos.push("api_key");
		for (const t of tipos) if (!cortas.has(`${p.id}:${t}`)) salida.push({ id: p.id, nombre: p.name, tipo: t, etiqueta: `${p.name} · ${nombreDeEntrada(t)}` });
	}
	return salida;
}

export function runtimeDe(registro: unknown): RuntimeDePi | undefined {
	const r = (registro as { runtime?: Partial<RuntimeDePi> } | undefined)?.runtime;
	return r && typeof r.login === "function" && typeof r.getProviders === "function" ? (r as RuntimeDePi) : undefined;
}

const carpetaDePi = () => process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");

function leer(ruta: string): Record<string, unknown> {
	try {
		return JSON.parse(readFileSync(ruta, "utf8")) as Record<string, unknown>;
	} catch {
		return {};
	}
}

export function identificadorDelEquipo(carpeta = carpetaDePi()): string {
	const dePi = leer(join(carpeta, "settings.json")).deviceId;
	if (typeof dePi === "string" && UUID.test(dePi)) return dePi;
	const archivo = join(carpeta, "nzc-equipo.json");
	const propio = leer(archivo).id;
	if (typeof propio === "string" && UUID.test(propio)) return propio;
	const nuevo = randomUUID();
	escribirSeguro(archivo, `${JSON.stringify({ id: nuevo }, null, 2)}\n`);
	return nuevo;
}

function tituloDe(p: Pregunta, nombre: string): string {
	if (p.type === "secret" && /optional/i.test(p.message)) return `Clave de API de ${nombre} (opcional)\nDéjala vacía si tu servidor no pide una.`;
	if (p.type === "secret") return `Pega tu clave de API de ${nombre}\nSe guarda en este equipo y no pasa por el chat.`;
	if (p.type === "manual_code") return `Copia el enlace y ábrelo en tu navegador\nEsta ventana se cierra sola al terminar. Si el navegador no vuelve solo, pega aquí la dirección final de la página.`;
	if (p.type === "text" && /server url/i.test(p.message)) return `Dirección del servidor de ${nombre}\nVacía usa ${p.placeholder ?? "la de siempre"}.`;
	return p.message;
}

export const avisoDelEnlace = (nombre: string, url: string) => `Para entrar en ${nombre}, copia este enlace y ábrelo en tu navegador:\n${url}`;

export function interaccionDeEntrada(ui: VentanasDeEntrada, nombre: string, signal: AbortSignal, espera?: { fin: AbortSignal; cancelar: () => void }): Interaccion {
	let enlace: string | undefined;
	return {
		signal,
		async prompt(p) {
			if (p.type === "select") {
				const etiquetas = p.options.map((o) => (o.description ? `${o.label} · ${o.description}` : o.label));
				const elegida = await ui.elegir(p.message, etiquetas);
				const i = elegida === undefined ? -1 : etiquetas.indexOf(elegida);
				const opcion = p.options[i];
				if (!opcion) throw new Error(CANCELADA);
				return opcion.id;
			}
			const titulo = tituloDe(p, nombre);
			const respuesta = p.type === "manual_code" && enlace ? await ui.conEnlace(titulo, { enlace: () => enlace, signal: p.signal, campo: true }) : await ui.pedir(titulo, p.signal);
			const texto = respuesta?.trim() ?? "";
			const puedeIrVacia = p.placeholder !== undefined || /optional/i.test(p.message);
			if (respuesta === undefined || (!texto && !puedeIrVacia)) throw new Error(CANCELADA);
			return texto;
		},
		notify(e) {
			if (e.type === "auth_url") {
				enlace = e.url;
				ui.avisar(avisoDelEnlace(nombre, e.url));
			} else if (e.type === "device_code") {
				const { verificationUri, userCode } = e;
				ui.avisar(`${avisoDelEnlace(nombre, verificationUri)}\nEscribe ahí este código: ${userCode}`);
				if (espera) void ui.conEnlace(`Copia el enlace y ábrelo en tu navegador\nEscribe ahí este código: ${userCode}`, { enlace: () => verificationUri, signal: espera.fin }).then(() => { if (!espera.fin.aborted) espera.cancelar(); });
			}
			else if (e.type === "progress") ui.avisar(`Terminando de conectar ${nombre}…`);
			else ui.avisar(e.message);
		},
	};
}

export type FinDeConexion = "conectada" | "cancelada" | "fallo";

export async function conectarConPi(runtime: RuntimeDePi, ui: VentanasDeEntrada, opcion: OpcionDeConexion, equipo: () => string = identificadorDelEquipo): Promise<FinDeConexion> {
	const control = new AbortController();
	const fin = new AbortController();
	try {
		await runtime.login(opcion.id, opcion.tipo, interaccionDeEntrada(ui, opcion.nombre, control.signal, { fin: fin.signal, cancelar: () => control.abort() }), { agentName: "nzc-shell", getDeviceId: equipo });
		ui.avisar(`${opcion.nombre} quedó conectada.`);
		return "conectada";
	} catch (e) {
		const mensaje = e instanceof Error ? e.message : String(e);
		if (mensaje === CANCELADA || control.signal.aborted) {
			ui.avisar(`Se canceló la conexión con ${opcion.nombre}.`, "warning");
			return "cancelada";
		}
		ui.avisar(`No se pudo conectar ${opcion.nombre}: ${mensaje}`, "error");
		return "fallo";
	} finally {
		fin.abort();
	}
}

export const OTRO_PROVEEDOR = "Otro proveedor… · la lista completa";
const VOLVER = "‹ Volver";
const LISTA_COMPLETA = "Todos los proveedores";

export type OpcionPropia = { etiqueta: string; id: string; conectar: () => Promise<boolean> };
export type ResultadoDeConectar = { como: "conectada"; id: string } | { como: "volver" } | { como: "nada" };

export async function elegirYConectar(runtime: RuntimeDePi | undefined, ui: VentanasDeEntrada, titulo: string, o: { tipo?: TipoDeEntrada; propias?: OpcionPropia[]; volver?: boolean } = {}, equipo: () => string = identificadorDelEquipo): Promise<ResultadoDeConectar> {
	const opciones = runtime ? opcionesDeConexion(runtime.getProviders(), o.tipo) : [];
	const propias = o.propias ?? [];
	const filas = [...(o.volver ? [VOLVER] : []), ...propias.map((p) => p.etiqueta), ...opciones.map((p) => p.etiqueta), ...(runtime ? [OTRO_PROVEEDOR] : [])];
	for (;;) {
		const elegida = await ui.elegir(titulo, filas, filas[o.volver ? 1 : 0]);
		if (elegida === undefined) return { como: "nada" };
		if (elegida === VOLVER) return { como: "volver" };
		const propia = propias.find((p) => p.etiqueta === elegida);
		if (propia) return (await propia.conectar()) ? { como: "conectada", id: propia.id } : { como: "nada" };
		let opcion = opciones.find((p) => p.etiqueta === elegida);
		if (elegida === OTRO_PROVEEDOR && runtime) {
			const completa = todasLasConexiones(runtime.getProviders(), o.tipo);
			if (!completa.length) {
				ui.avisar("No hay otros proveedores para conectar: los que Pi conoce ya están en la lista.");
				continue;
			}
			const segunda = await ui.elegir(LISTA_COMPLETA, [VOLVER, ...completa.map((c) => c.etiqueta)], completa[0]?.etiqueta);
			if (segunda === undefined) return { como: "nada" };
			if (segunda === VOLVER) continue;
			opcion = completa.find((c) => c.etiqueta === segunda);
		}
		if (!runtime || !opcion) return { como: "nada" };
		return (await conectarConPi(runtime, ui, opcion, equipo)) === "conectada" ? { como: "conectada", id: opcion.id } : { como: "nada" };
	}
}

export async function desconectarConPi(runtime: RuntimeDePi | undefined, ui: VentanasDeEntrada, titulo: string): Promise<"desconectada" | "volver" | "nada" | "fallo"> {
	let guardadas: readonly { providerId: string; type: string }[] = [];
	try {
		guardadas = (await runtime?.listCredentials?.({ signal: AbortSignal.timeout(15_000) })) ?? [];
	} catch (e) {
		ui.avisar(`No se pudieron leer las cuentas guardadas: ${e instanceof Error ? e.message : String(e)}`, "error");
		return "fallo";
	}
	if (!runtime?.logout || !guardadas.length) {
		ui.avisar("No hay cuentas guardadas para desconectar. Una clave puesta en una variable de entorno se quita fuera de nzc-shell.", "warning");
		return "nada";
	}
	const filas = guardadas
		.map((c) => {
			const nombre = runtime.getProvider?.(c.providerId)?.name ?? c.providerId;
			return { id: c.providerId, nombre, etiqueta: `${nombre} · ${c.type === "oauth" ? "cuenta" : "clave de API"}` };
		})
		.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta));
	const elegida = await ui.elegir(titulo, [VOLVER, ...filas.map((f) => f.etiqueta)], filas[0]?.etiqueta);
	if (elegida === undefined) return "nada";
	if (elegida === VOLVER) return "volver";
	const fila = filas.find((f) => f.etiqueta === elegida);
	if (!fila) return "nada";
	try {
		await runtime.logout(fila.id, { signal: AbortSignal.timeout(15_000) });
		ui.avisar(`${fila.nombre} quedó desconectada.`);
		return "desconectada";
	} catch (e) {
		ui.avisar(`No se pudo desconectar ${fila.nombre}: ${e instanceof Error ? e.message : String(e)}`, "error");
		return "fallo";
	}
}

export const LOCAL = "llama.cpp";

export async function conectarLocalConPi(runtime: RuntimeDePi | undefined, ui: VentanasDeEntrada, equipo: () => string = identificadorDelEquipo): Promise<boolean> {
	const llama = runtime?.getProviders().find((p) => p.id === LOCAL);
	if (!runtime || !llama?.auth.apiKey?.login) {
		ui.avisar("Esta versión de Pi no trae la conexión con llama.cpp.", "warning");
		return false;
	}
	if (runtime.getProviderAuthStatus?.(LOCAL)?.configured) return true;
	return (await conectarConPi(runtime, ui, { id: LOCAL, nombre: llama.name, tipo: "api_key", etiqueta: llama.name }, equipo)) === "conectada";
}
