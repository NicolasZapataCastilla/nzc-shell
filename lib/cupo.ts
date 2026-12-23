import { mkdirSync, readFileSync } from "node:fs";
import { escribirSeguro } from "./escribir.ts";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { consumoDeClaude, type UsoVentanas } from "./cuentas/claude.ts";
import { claveDeVentana, type Consumo, esCorta, nombreVentana } from "./cuentas/consumo.ts";

export type Umbrales = { aviso: number; tope: number };
export type UmbralesSaldo = { aviso: number; tope: number; moneda: string };
export type Cupo = { cincoHoras: Umbrales; sieteDias: Umbrales; ritmoSemanal: number; saldo: UmbralesSaldo };
export type Nivel = "libre" | "aviso" | "tope";
export type EstadoVentana = { cuenta: string; idCuenta: string; nombre: string; clave: string; minutos: number; uso: number; nivel: Nivel; reinicio?: number };
export type Ritmo = { cuenta: string; idCuenta: string; adelanto: number; agotaEn?: number };
export type EstadoSaldo = { cuenta: string; idCuenta: string; monto: number; moneda: string; nivel: Nivel };
export type EstadoCupo = { cuenta: string; idCuenta: string; nivel: Nivel; ventanas: EstadoVentana[]; ritmo?: Ritmo; saldo?: EstadoSaldo };

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIA_MS = 24 * 3_600_000;
export const CUPO_POR_DEFECTO: Cupo = { cincoHoras: { aviso: 80, tope: 95 }, sieteDias: { aviso: 75, tope: 90 }, ritmoSemanal: 10, saldo: { aviso: 0.5, tope: 0.2, moneda: "USD" } };

export function leerCupo(archivo = join(PAQUETE, "config", "presupuesto.json")): Cupo {
	let c: Partial<Cupo> = {};
	try {
		c = (JSON.parse(readFileSync(archivo, "utf8").replace(/^﻿/, "")) as { cupo?: Partial<Cupo> }).cupo ?? {};
	} catch {
	}
	const pct = (v: unknown, si: number) => (typeof v === "number" && v > 0 && v <= 100 ? v : si);
	const umbrales = (u: Partial<Umbrales> | undefined, d: Umbrales): Umbrales => {
		const tope = pct(u?.tope, d.tope);
		const aviso = pct(u?.aviso, d.aviso);
		return { aviso: Math.min(aviso, tope), tope };
	};
	const monto = (v: unknown, si: number) => (typeof v === "number" && v >= 0 && Number.isFinite(v) ? v : si);
	const d = CUPO_POR_DEFECTO.saldo;
	const s = c.saldo as Partial<UmbralesSaldo> | undefined;
	const topeSaldo = monto(s?.tope, d.tope);
	return {
		cincoHoras: umbrales(c.cincoHoras, CUPO_POR_DEFECTO.cincoHoras),
		sieteDias: umbrales(c.sieteDias, CUPO_POR_DEFECTO.sieteDias),
		ritmoSemanal: pct(c.ritmoSemanal, CUPO_POR_DEFECTO.ritmoSemanal),
		saldo: {
			aviso: Math.max(monto(s?.aviso, d.aviso), topeSaldo),
			tope: topeSaldo,
			moneda: typeof s?.moneda === "string" && s.moneda.trim() ? s.moneda.trim().toUpperCase() : d.moneda,
		},
	};
}

const nivelDe = (uso: number, u: Umbrales): Nivel => (uso >= u.tope ? "tope" : uso >= u.aviso ? "aviso" : "libre");
const peor = (niveles: Nivel[]): Nivel => (niveles.includes("tope") ? "tope" : niveles.includes("aviso") ? "aviso" : "libre");
const esConsumo = (u: UsoVentanas | Consumo): u is Consumo => typeof (u as Consumo).cuenta === "string";

export function estadoDelCupo(uso: UsoVentanas | Consumo, cupo: Cupo, ahora = Date.now()): EstadoCupo {
	const c = esConsumo(uso) ? uso : consumoDeClaude(uso, "real", ahora);
	const ventanas: EstadoVentana[] = [...(c.ventanas ?? [])]
		.filter((v) => Number.isFinite(v.uso) && v.minutos > 0)
		.sort((a, b) => a.minutos - b.minutos)
		.map((v) => ({
			cuenta: c.nombre,
			idCuenta: c.cuenta,
			nombre: nombreVentana(v.minutos),
			clave: claveDeVentana(v.minutos),
			minutos: v.minutos,
			uso: v.uso,
			nivel: nivelDe(v.uso, esCorta(v.minutos) ? cupo.cincoHoras : cupo.sieteDias),
			reinicio: v.reinicio,
		}));
	let saldo: EstadoSaldo | undefined;
	if (c.saldo && Number.isFinite(c.saldo.monto) && c.saldo.moneda.toUpperCase() === cupo.saldo.moneda) {
		const m = c.saldo.monto;
		saldo = { cuenta: c.nombre, idCuenta: c.cuenta, monto: m, moneda: cupo.saldo.moneda, nivel: m < cupo.saldo.tope ? "tope" : m < cupo.saldo.aviso ? "aviso" : "libre" };
	}
	const nivel = peor([...ventanas.map((v) => v.nivel), ...(saldo ? [saldo.nivel] : [])]);
	let ritmo: Ritmo | undefined;
	const larga = ventanas.filter((v) => !esCorta(v.minutos)).at(-1);
	if (larga && larga.reinicio !== undefined) {
		const duracion = larga.minutos * 60_000;
		const transcurrido = duracion - (larga.reinicio - ahora);
		if (transcurrido >= DIA_MS && transcurrido <= duracion) {
			const calendario = (transcurrido / duracion) * 100;
			const adelanto = larga.uso - calendario;
			if (adelanto > cupo.ritmoSemanal) {
				const porMs = larga.uso / transcurrido;
				const agotaEn = porMs > 0 ? ahora + (100 - larga.uso) / porMs : undefined;
				ritmo = { cuenta: c.nombre, idCuenta: c.cuenta, adelanto, agotaEn: agotaEn !== undefined && agotaEn < larga.reinicio ? agotaEn : undefined };
			}
		}
	}
	return { cuenta: c.nombre, idCuenta: c.cuenta, nivel, ventanas, ritmo, saldo };
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const hora = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export function cuando(ms: number, ahora = Date.now()): string {
	const d = new Date(ms);
	const hoy = new Date(ahora);
	const dias = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / DIA_MS);
	if (dias <= 0) return `a las ${hora(d)}`;
	if (dias === 1) return `mañana a las ${hora(d)}`;
	return `el ${DIAS[d.getDay()]} a las ${hora(d)}`;
}

export const ventanaEnTexto = (v: EstadoVentana, ahora = Date.now()) => `${v.nombre} al ${Math.round(v.uso)} %${v.reinicio ? `, se reinicia ${cuando(v.reinicio, ahora)}` : ""}`;

export function textoVentana(v: EstadoVentana, ahora = Date.now()): string {
	return v.nivel === "tope"
		? `Cupo de ${v.cuenta} en el tope: ${ventanaEnTexto(v, ahora)}. Lo que usa esta cuenta queda en pausa: los ayudantes pasan a su respaldo y los pedidos a sesiones con ella esperan; tus pedidos con ella piden confirmación.`
		: `Cupo de ${v.cuenta}: ${ventanaEnTexto(v, ahora)}.`;
}

export function textoRitmo(r: Ritmo, ahora = Date.now()): string {
	return `La semana de ${r.cuenta} se gasta ${Math.round(r.adelanto)} puntos más rápido que el calendario${r.agotaEn ? `: a este ritmo el cupo se acaba ${cuando(r.agotaEn, ahora)}` : ""}.`;
}

export const saldoEnTexto = (s: EstadoSaldo) => `saldo de ${s.monto.toFixed(2)} ${s.moneda}`;

export function textoSaldo(s: EstadoSaldo): string {
	return s.nivel === "tope"
		? `Saldo de ${s.cuenta} en el tope: ${saldoEnTexto(s)}. Lo que usa esta cuenta queda en pausa: los ayudantes pasan a su respaldo y los pedidos a sesiones con ella esperan; tus pedidos con ella piden confirmación.`
		: `Saldo de ${s.cuenta} bajo: ${saldoEnTexto(s)}.`;
}

export const topesEnTexto = (e: EstadoCupo, ahora = Date.now()): string =>
	[...e.ventanas.filter((v) => v.nivel === "tope").map((v) => ventanaEnTexto(v, ahora)), ...(e.saldo?.nivel === "tope" ? [saldoEnTexto(e.saldo)] : [])].join("; ");

export function motivoParaElModelo(e: EstadoCupo, ahora = Date.now()): string {
	return `Paused by this environment: the ${e.cuenta} account quota is at its cap (${topesEnTexto(e, ahora)}). Subagents and requests to other sessions wait until it resets. Continue the work yourself in this session, or tell the person and wait.`;
}

const ARCHIVO_AVISOS = () => join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".organizacion-agentica", "agent"), "cupo-avisos.json");

export function primeraVez(clave: string, archivo = ARCHIVO_AVISOS(), ahora = Date.now()): boolean {
	let dados: Record<string, number> = {};
	try {
		dados = JSON.parse(readFileSync(archivo, "utf8")) as Record<string, number>;
	} catch {
	}
	if (dados[clave]) return false;
	for (const [k, v] of Object.entries(dados)) if (ahora - v > 8 * DIA_MS) delete dados[k];
	dados[clave] = ahora;
	try {
		mkdirSync(dirname(archivo), { recursive: true });
		escribirSeguro(archivo, JSON.stringify(dados));
	} catch {
	}
	return true;
}

export const claveVentana = (v: EstadoVentana, ahora = Date.now()) => `${v.idCuenta}:${v.clave}:${v.nivel}:${v.reinicio ?? Math.floor(ahora / (v.minutos * 60_000))}`;
export const claveSaldo = (s: EstadoSaldo, ahora = Date.now()) => `${s.idCuenta}:saldo:${s.nivel}:${new Date(ahora).toDateString()}`;
export const claveRitmo = (r: Ritmo, ahora = Date.now()) => `${r.idCuenta}:ritmo:${new Date(ahora).toDateString()}`;

const SENAL = Symbol.for("organizacion-agentica.cupo");
export function ponerSenal(frenado: boolean, motivo = "", cuentas: string[] = []): void {
	(globalThis as { [SENAL]?: { frenado: boolean; motivo: string; cuentas: string[] } })[SENAL] = { frenado, motivo, cuentas };
}
export const cuentasEnTope = (): string[] => (globalThis as { [SENAL]?: { cuentas?: string[] } })[SENAL]?.cuentas ?? [];

const AVISO_DEL_PUENTE = /^Claude rate limit warning: \d+% used/;
const CALLADO = Symbol.for("organizacion-agentica.aviso-del-puente-callado");

export const esAvisoDelPuente = (texto: unknown): boolean => typeof texto === "string" && AVISO_DEL_PUENTE.test(texto);

export function callarAvisoDelPuente(ui: { notify?: (texto: string, tipo?: never) => void } | undefined): void {
	const marcada = ui as Record<symbol, unknown> | undefined;
	if (!ui?.notify || !marcada || marcada[CALLADO]) return;
	const original = ui.notify.bind(ui);
	ui.notify = ((texto: string, tipo?: never) => {
		if (!esAvisoDelPuente(texto)) original(texto, tipo);
	}) as typeof ui.notify;
	marcada[CALLADO] = true;
}
