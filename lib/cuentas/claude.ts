import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { lugaresDeLaSesion, paqueteEnLaVersion } from "../../config/lanzador/aislado.mjs";
import { anotarConsumo, type Consumo, type Lector, type Origen, type VentanaDeUso } from "./consumo.ts";

export interface UsoVentanas {
	cincoHoras?: number;
	sieteDias?: number;
	reinicioCincoHoras?: number;
	reinicioSieteDias?: number;
}

const CADA_MS = 60_000;

type Ventana = { utilization: number | null; resets_at?: string | null } | null;
type Consulta = {
	usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET?: (o: { skipBehaviors: boolean }) => Promise<{
		rate_limits?: { five_hour?: Ventana; seven_day?: Ventana } | null;
	}>;
	close?: () => void;
};

type Compartido = { ultimo: UsoVentanas; oyentes: Set<(u: UsoVentanas) => void>; detener?: () => void };
const ESPACIO = Symbol.for("organizacion-agentica.uso");
const g = globalThis as { [ESPACIO]?: Compartido };
const compartido = (): Compartido => (g[ESPACIO] ??= { ultimo: {}, oyentes: new Set() });

export function rutaDelKit(lugares: { web: string; claude: string } | undefined = lugaresDeLaSesion()): string | undefined {
	const carpetaPi = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
	const kit = lugares ? paqueteEnLaVersion(lugares, "@anthropic-ai/claude-agent-sdk") : join(carpetaPi, "npm", "node_modules", "@anthropic-ai", "claude-agent-sdk");
	const ruta = join(kit, "sdk.mjs");
	return existsSync(ruta) ? ruta : undefined;
}

const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const fecha = (v: unknown) => {
	const ms = typeof v === "string" ? Date.parse(v) : Number.NaN;
	return Number.isFinite(ms) ? ms : undefined;
};

export function usoSimulado(texto = process.env.OA_USO_SIMULADO, ahora = Date.now()): UsoVentanas | undefined {
	if (!texto?.trim()) return undefined;
	const [a, b, c, d] = texto.split(",").map((x) => Number.parseFloat(x));
	return {
		cincoHoras: numero(a),
		sieteDias: numero(b),
		reinicioCincoHoras: numero(c) === undefined ? undefined : ahora + (c as number) * 60_000,
		reinicioSieteDias: numero(d) === undefined ? undefined : ahora + (d as number) * 3_600_000,
	};
}

export const CUENTA_CLAUDE = "claude-bridge";

export function hayCuentaDeClaude(modelos: readonly { provider: string }[], carpeta = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), sistema = process.platform): boolean {
	if (!modelos.some((m) => m.provider === CUENTA_CLAUDE)) return false;
	return sistema === "darwin" || existsSync(join(carpeta, ".credentials.json"));
}

export function conSesionDeClaude<M extends { provider: string }>(modelos: readonly M[], carpeta?: string, sistema?: NodeJS.Platform): M[] {
	return hayCuentaDeClaude(modelos, carpeta, sistema) ? [...modelos] : modelos.filter((m) => m.provider !== CUENTA_CLAUDE);
}

export function consumoDeClaude(u: UsoVentanas, origen: Origen = process.env.OA_USO_SIMULADO?.trim() ? "simulado" : "real", ahora = Date.now()): Consumo {
	const ventanas: VentanaDeUso[] = [];
	if (u.cincoHoras !== undefined) ventanas.push({ minutos: 300, uso: u.cincoHoras, reinicio: u.reinicioCincoHoras });
	if (u.sieteDias !== undefined) ventanas.push({ minutos: 10_080, uso: u.sieteDias, reinicio: u.reinicioSieteDias });
	return { cuenta: CUENTA_CLAUDE, nombre: "Claude", via: "suscripcion", origen, ventanas, leido: ahora };
}

export const ultimoUso = (): UsoVentanas => compartido().ultimo;

export function anotarUso(u: UsoVentanas): void {
	const c = compartido();
	const nuevo: UsoVentanas = { ...c.ultimo };
	for (const k of ["cincoHoras", "sieteDias", "reinicioCincoHoras", "reinicioSieteDias"] as const) if (u[k] !== undefined) nuevo[k] = u[k];
	if (JSON.stringify(nuevo) === JSON.stringify(c.ultimo)) return;
	c.ultimo = nuevo;
	anotarConsumo(consumoDeClaude(nuevo));
	for (const f of c.oyentes) {
		try { f(nuevo); } catch {  }
	}
}

function leerCadaMinuto(): () => void {
	const simulado = usoSimulado();
	if (simulado) {
		anotarUso(simulado);
		return () => {};
	}
	let consulta: Consulta | undefined;
	let soltar: (() => void) | undefined;
	let detenido = false;

	const abrir = async (): Promise<{ q: Consulta } | undefined> => {
		const ruta = rutaDelKit();
		if (!ruta) return undefined;
		const { query } = (await import(pathToFileURL(ruta).href)) as { query: (a: unknown) => Consulta };
		const espera = new Promise<void>((r) => (soltar = r));
		async function* sinMensajes() {
			await espera;
		}
		return { q: query({ prompt: sinMensajes(), options: { cwd: tmpdir(), settingSources: [] } }) };
	};

	const cerrar = () => {
		soltar?.();
		consulta?.close?.();
		consulta = undefined;
		soltar = undefined;
	};

	const leer = async () => {
		if (detenido) return;
		try {
			consulta ??= (await abrir())?.q;
			const pedir = consulta?.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET;
			if (!consulta || !pedir) return;
			const r = await pedir.call(consulta, { skipBehaviors: true });
			const cinco = r.rate_limits?.five_hour;
			const siete = r.rate_limits?.seven_day;
			anotarUso({ cincoHoras: numero(cinco?.utilization), sieteDias: numero(siete?.utilization), reinicioCincoHoras: fecha(cinco?.resets_at), reinicioSieteDias: fecha(siete?.resets_at) });
		} catch (e) {
			if (process.env.OA_DEPURAR_USO) console.error("uso:", e);
			cerrar();
		}
	};

	void leer();
	const reloj = setInterval(() => void leer(), CADA_MS);
	reloj.unref();
	return () => {
		detenido = true;
		clearInterval(reloj);
		cerrar();
	};
}

export function vigilarUso(alCambiar: (uso: UsoVentanas) => void, leer = true): () => void {
	const c = compartido();
	c.oyentes.add(alCambiar);
	if (Object.keys(c.ultimo).length) alCambiar(c.ultimo);
	if (leer || usoSimulado()) c.detener ??= leerCadaMinuto();
	return () => {
		c.oyentes.delete(alCambiar);
		if (c.oyentes.size === 0) {
			c.detener?.();
			c.detener = undefined;
		}
	};
}

export function empezarALeerUso(empezar: () => () => void = leerCadaMinuto): void {
	const c = compartido();
	if (!c.oyentes.size || c.detener) return;
	c.detener = empezar();
}

export const lectorClaude: Lector = {
	nombre: "Claude",
	cuentas: [CUENTA_CLAUDE, "anthropic"],
	puentes: [CUENTA_CLAUDE],
	anotarCabeceras(h, proveedor, ahora) {
		const a = Number.parseFloat(h["anthropic-ratelimit-unified-5h-utilization"] ?? "");
		const b = Number.parseFloat(h["anthropic-ratelimit-unified-7d-utilization"] ?? "");
		if (!Number.isFinite(a) && !Number.isFinite(b)) return;
		const uso = { cincoHoras: Number.isFinite(a) ? a * 100 : undefined, sieteDias: Number.isFinite(b) ? b * 100 : undefined };
		if (!proveedor || proveedor === CUENTA_CLAUDE) anotarUso(uso);
		else anotarConsumo({ ...consumoDeClaude(uso, undefined, ahora), cuenta: proveedor });
	},
	vigilar: (modelos) => vigilarUso(() => {}, hayCuentaDeClaude(modelos)),
};
