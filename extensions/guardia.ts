import { execFileSync } from "node:child_process";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { tmpdir } from "node:os";
import { analizar, analizarMcp, descripcionMcp, escribeFueraDeLaZona, escriturasDelComando, esSecreto, rutaDeLaConsola, peor, scriptEnTemporal, soloLectura, type PistasMcp, tieneMarcasDeConflicto, type Hallazgo } from "../lib/guardia.ts";
import { destinoMemoria } from "../memoriam/pi/capa/memoria.ts";
import { elegirConMouse } from "../lib/selector.ts";
import { modo } from "../lib/modo.ts";

const SECRETO =
	"Blocked by the environment and never allowed: this touches a file with keys or secrets (.env, .ssh, certificates and private keys, credentials, secrets/). Do not read, print, copy, edit or commit it, and do not look for another way to reach it. Templates like .env.example are allowed. If you need a value from it, ask the user.";

const PLAN =
	"Blocked: this session is in PLAN mode, so you may only read and investigate (read files, search, read-only commands, the web, look at pages). Do not try another way to make this change (reading stays allowed: the read, grep, find and ls tools). Add it as a step of your plan and, when the plan is complete, call presentar_plan so the user can approve it.";

const AYUDANTE =
	"Blocked: you are a read-only helper and this command could change something. Reading is still allowed: use the read, grep, find and ls tools, or a simpler read-only command. Include anything that should change in your report.";

const temporalDelVerificador = () => process.env.OA_TEMPORAL ?? "";
const enTemporal = () =>
	temporalDelVerificador()
		? ` To reproduce a finding, write and run node or python scripts only in your scratch folder ${temporalDelVerificador()} (absolute paths with forward slashes; the script path right after node or python).`
		: "";

const FUERA =
	"Blocked by the environment: writing or editing outside this project (or this session's folder) needs the user's click, and it was not given. Do not write there another way; tell the user which file you wanted to change and why.";

const UNA_VEZ = "Permitir esta vez";
const NO = "No permitir";

const corto = (comando: string, max = 70) => {
	const plano = comando.replace(/\s+/g, " ").trim();
	return plano.length > max ? plano.slice(0, max) + "…" : plano;
};
const unicos = (hs: Hallazgo[]) => [...new Map(hs.map((h) => [h.clave + "|" + h.que, h])).values()];

function commitConConflictos(cwd: string, todo: boolean): boolean {
	const diff = (args: string[]) => {
		try {
			return execFileSync("git", ["--no-optional-locks", "diff", "--no-color", "-U0", ...args], { cwd, encoding: "utf8", timeout: 3000, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 20 * 1024 * 1024 });
		} catch {
			return "";
		}
	};
	return tieneMarcasDeConflicto(diff(["--cached"])) || (todo && tieneMarcasDeConflicto(diff([])));
}

export default function guardia(pi: ExtensionAPI): void {
	let cola: Promise<unknown> = Promise.resolve();

	const preguntar = (ctx: ExtensionContext, titulo: string, detalle: string[]) => {
		const turno = cola.then(async () => {
			const opciones = [UNA_VEZ, NO];
			if (ctx.mode !== "tui") return (await ctx.ui.select([titulo, ...detalle].join("\n"), opciones)) ?? NO;
			const ancho = Math.min(100, Math.max(60, ...detalle.map((d) => d.length + 6)));
			return (await elegirConMouse(ctx, titulo, opciones, NO, { ancho, detalle })) ?? NO;
		});
		cola = turno.catch(() => undefined);
		return turno;
	};

	pi.on("tool_call", (evento) => {
		if (modo() !== "plan") return;
		const nombre = evento.toolName;
		const entrada = (evento.input ?? {}) as { command?: string; accion?: string };
		let frena = false;
		if (nombre === "write" || nombre === "edit") frena = true;
		else if (nombre === "bash") frena = !soloLectura(entrada.command ?? "") && !scriptEnTemporal(entrada.command ?? "", temporalDelVerificador());
		else if (nombre === "segundo_plano") frena = entrada.accion === "iniciar";
		else if (nombre === "pruebas") frena = entrada.accion === "preparar" || entrada.accion === "grabar";
		else if (nombre.startsWith("mcp__")) frena = analizarMcp(nombre, {}, pi.getAllTools().find((t) => t.name === nombre)?.annotations as PistasMcp | undefined).length > 0;
		if (!frena) return;
		return { block: true, reason: process.env.OA_SUBAGENTE === "1" ? AYUDANTE + enTemporal() : PLAN };
	});

	pi.on("tool_call", async (evento, ctx) => {
		if (["read", "write", "edit", "grep"].includes(evento.toolName)) {
			const ruta = (evento.input as { path?: string }).path ?? "";
			if (esSecreto(ruta)) {
				ctx.ui.notify(`Bloqueé al agente: quiso abrir un archivo de claves o secretos (${corto(ruta, 60)}). Nunca se permite.`, "warning");
				return { block: true, reason: SECRETO };
			}
			if (evento.toolName === "read" || evento.toolName === "grep") return;
			const destino = destinoMemoria(ctx.cwd);
			const zona = destino.tipo === "proyecto" && destino.carpeta ? destino.carpeta : ctx.cwd;
			if (!escribeFueraDeLaZona(ruta, { cwd: ctx.cwd, zona, temporal: tmpdir() })) return;
			if (!ctx.hasUI) return { block: true, reason: FUERA };
			const eleccion = await preguntar(ctx, "⚠ El agente quiere escribir fuera de este proyecto", ["Archivo: " + corto(ruta), "• Va a " + (evento.toolName === "write" ? "crear o reemplazar ese archivo" : "editar ese archivo")]);
			if (eleccion === NO) return { block: true, reason: FUERA };
			return;
		}
		const esComando = evento.toolName === "bash" || evento.toolName === "segundo_plano";
		if (!esComando && !evento.toolName.startsWith("mcp__")) {
			const entrada = (evento.input ?? {}) as Record<string, unknown>;
			const rutas = Object.entries(entrada)
				.filter(([k]) => /path|file|url|uri|ruta|dir/i.test(k))
				.flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
				.filter((v): v is string => typeof v === "string")
				.map((v) => v.replace(/^file:\/\/\/?/i, ""));
			if (!rutas.some(esSecreto)) return;
			ctx.ui.notify(`Bloqueé al agente: quiso abrir un archivo de claves o secretos con ${evento.toolName}. Nunca se permite.`, "warning");
			return { block: true, reason: SECRETO };
		}
		let comando: string;
		let hallazgos: Hallazgo[];
		let commits: { todo: boolean }[] = [];
		if (evento.toolName.startsWith("mcp__")) {
			const pistas = pi.getAllTools().find((t) => t.name === evento.toolName)?.annotations as PistasMcp | undefined;
			hallazgos = analizarMcp(evento.toolName, evento.input, pistas);
			comando = descripcionMcp(evento.toolName);
		} else if (esComando) {
			const entrada = evento.input as { command?: string; comando?: string };
			comando = entrada.command ?? entrada.comando ?? "";
			({ hallazgos, commits } = analizar(comando));
			const destino = destinoMemoria(ctx.cwd);
			const zona = destino.tipo === "proyecto" && destino.carpeta ? destino.carpeta : ctx.cwd;
			const temporal = tmpdir();
			const fuera = escriturasDelComando(comando).filter((r) => escribeFueraDeLaZona(rutaDeLaConsola(r, temporal), { cwd: ctx.cwd, zona, temporal }));
			if (fuera.length) {
				if (!ctx.hasUI) return { block: true, reason: FUERA };
				const eleccion = await preguntar(ctx, "⚠ El agente quiere escribir fuera de este proyecto", ["Comando: " + corto(comando), `• Va a escribir en: ${fuera.slice(0, 3).map((r) => corto(r, 60)).join(", ")}${fuera.length > 3 ? "…" : ""}`]);
				if (eleccion === NO) return { block: true, reason: FUERA };
			}
		} else return;

		if (commits.length && commitConConflictos(ctx.cwd, commits.some((c) => c.todo))) {
			ctx.ui.notify("No dejé hacer el commit: hay archivos con conflictos sin resolver (<<<<<<< o >>>>>>>).", "warning");
			return { block: true, reason: "Blocked by the environment: the commit would add unresolved merge conflict markers (<<<<<<<, =======, >>>>>>>). Resolve the conflicts in those files first, then commit." };
		}
		if (!hallazgos.length) return;

		const nivel = peor(hallazgos)!;
		const secretos = hallazgos.filter((h) => h.clave === "archivo de claves");
		if (secretos.length) {
			ctx.ui.notify(`Bloqueé al agente: iba a ${secretos[0]!.que}. Nunca se permite.`, "warning");
			return { block: true, reason: SECRETO };
		}
		if (nivel === "bloqueo") {
			const que = unicos(hallazgos.filter((h) => h.nivel === "bloqueo")).map((h) => h.que).join("; ");
			ctx.ui.notify(`Bloqueé un comando del agente: iba a ${que}. Si de verdad hace falta, hazlo tú a mano.`, "error");
			return { block: true, reason: `Blocked by the environment and never allowed for the agent: this command would ${que} (in Spanish). Do not retry or work around it; tell the user what you wanted to do and why.` };
		}

		const yolo = modo() === "yolo";
		const faltan = unicos(hallazgos.filter((h) => h.nivel === "siempre" || !yolo));
		if (!faltan.length) return;

		if (!ctx.hasUI) {
			return { block: true, reason: "Blocked by the environment: this command deletes or overwrites data and needs a person to approve it, and this session has no screen to ask. Ask the user to run it or approve it in an interactive session." };
		}

		const eleccion = await preguntar(ctx, "⚠ El agente quiere ejecutar algo que no tiene vuelta atrás", ["Comando: " + corto(comando), ...faltan.map((h) => "• Va a " + h.que)]);
		if (eleccion === NO) {
			return { block: true, reason: "The user did not allow this command (it deletes or overwrites data). Do not retry it, look for another way to do the same or ask again: the user already decided. Tell the user in one sentence that it was not done, and stop." };
		}
		return undefined;
	});
}
