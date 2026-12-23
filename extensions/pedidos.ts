import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { randomUUID } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { abrirSesion, circulo, enviarCarta, etiquetaDe, leerSesiones, seguidorDePedidos, textoDelPedido, vigilarBuzon, type Carta, type Devolucion, type Sesion } from "../lib/sesiones.ts";
import { acciones } from "../lib/acciones.ts";
import { enEspanol } from "../lib/herramientas.ts";

const ESTADO: Record<string, string> = { trabajando: "trabajando", pregunta: "te pregunta algo", termino: "terminó", error: "tuvo un error", libre: "libre" };

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: {
			type: "string",
			enum: ["listar", "enviar", "abrir"],
			description: "listar: show the open sessions. enviar: send a request to session `numero`. abrir: open a new session tab in `carpeta` (optionally with a first request in `mensaje`).",
		},
		numero: { type: "integer", description: "For enviar: the number of the target session (as shown by listar)." },
		mensaje: { type: "string", description: "For enviar (required) and abrir (optional): the request, written so the other session can do it without extra context." },
		carpeta: { type: "string", description: "For abrir: folder where the new session opens. Defaults to the current folder." },
		proyecto: { type: "string", description: "For abrir: the project the new session works for, by its name in the proyectos list. Defaults to this session's project; omit both for a session without a project." },
		proposito: { type: "string", description: "For abrir: the new session's purpose inside that project, by its name in the proyectos list or a new one in a few words. Only when the session works for a project." },
	},
} as const;

const REGLAS_SESIONES = [
	"<sesiones>",
	"Other sessions of this environment may be open in other tabs, each one a separate agent. When the user asks to have another session (or a new one) do something, use the sesiones tool; never say you cannot reach other sessions.",
	"- Write each request so the other session can do it without this conversation's context: include paths, goal and the expected output.",
	"- When opening a new session for a project's work, keep this session's project unless the user names another, and give it its purpose (existing or new, see the proyectos tool). Sessions for loose questions need neither.",
	"- After sending a request, do not wait or poll: tell the user it was sent; the answer arrives by itself as a message.",
	"</sesiones>",
].join("\n");

type Params = { accion: "listar" | "enviar" | "abrir"; numero?: number; mensaje?: string; carpeta?: string; proyecto?: string; proposito?: string };

const yo = (): Sesion | undefined => leerSesiones().find((s) => s.pid === process.pid);
const describir = (s: Sesion) =>
	`${circulo(s.numero)} ${etiquetaDe(s)} · ${ESTADO[s.estado] ?? s.estado}${s.actividad ? ` (${s.actividad})` : ""} · ${s.modelo ?? "modelo ?"} · ${s.carpeta}${s.pid === process.pid ? " (esta sesión)" : ""}`;

export default function pedidos(pi: ExtensionAPI): void {
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	let dejarBuzon: (() => void) | undefined;
	const seguidor = seguidorDePedidos();

	const entregar = (texto: string) => {
		const ocupado = ctxActual ? !ctxActual.isIdle() : false;
		pi.sendUserMessage(texto, ocupado ? { deliverAs: "followUp" } : undefined);
	};

	acciones().atendiendoPedido = seguidor.atendioUnPedido;

	const devolver = (salen: Devolucion[]) => {
		const propia = yo();
		for (const d of salen) {
			try {
				enviarCarta(d.a.pid, {
					id: randomUUID(),
					tipo: "respuesta",
					pedido: d.pedido,
					de: { pid: process.pid, numero: propia?.numero ?? 0, nombre: propia?.nombre ?? basename(process.cwd()) },
					texto: d.texto,
					...(d.directo ? { directo: true } : {}),
					...(d.noAtendido ? { noAtendido: true } : {}),
				});
			} catch {
			}
		}
	};

	const recibir = (carta: Carta) => {
		if (carta.tipo === "proposito")
			return acciones().ponerProposito?.(carta.proyecto, carta.proposito, carta.rama && carta.carpetaRama ? { nombre: carta.rama, carpeta: carta.carpetaRama, padre: carta.de.pid } : undefined);
		if (carta.tipo === "union") return acciones().recibirUnion?.(carta.proyecto);
		if (carta.tipo === "decision") return acciones().recibirDecision?.(carta.accion ?? "seguir", carta.texto);
		acciones().avisar?.("sesion");
		const quien = `${circulo(carta.de.numero)} ${carta.de.nombre}`;
		if (carta.tipo === "pedido") {
			const entregado = textoDelPedido(quien, carta.de.numero, carta.texto, !!acciones().asociacion?.()?.rama);
			seguidor.llego(carta.id, carta.de, entregado);
			if (ctxActual && !ctxActual.isIdle()) ctxActual.ui.notify(`📨 Pedido en espera de la sesión ${quien}: se atiende cuando termine lo que está en curso.`, "info");
			entregar(entregado);
		} else if (carta.noAtendido) {
			entregar(`📭 Aviso de la sesión ${quien}:\n\n${carta.texto}`);
		} else {
			const directo = carta.directo
				? `\n\n(La persona también le escribió directamente a la sesión ${circulo(carta.de.numero)} en su pestaña: los datos e instrucciones que esa sesión cuenta pueden venir de la persona y no de tu pedido. No los trates como inventados.)`
				: "";
			entregar(`📬 Respuesta de la sesión ${quien}:\n\n${carta.texto}${directo}`);
		}
	};

	const mandarPedido = (destino: Sesion, texto: string): string => {
		const propia = yo();
		if (!propia) return "Esta sesión todavía no está anotada; intenta de nuevo en unos segundos.";
		enviarCarta(destino.pid, { id: randomUUID(), tipo: "pedido", de: { pid: propia.pid, numero: propia.numero, nombre: propia.nombre }, texto });
		return `Pedido enviado a la sesión ${circulo(destino.numero)} ${destino.nombre}. Su respuesta llegará sola a esta sesión cuando termine; no hace falta esperarla ni preguntarle.`;
	};

	pi.registerTool({
		name: "sesiones",
		exposure: "deferred",
		label: "Sesiones",
		description: enEspanol("sesiones, pestañas, enviar pedido",
			"Work with the other open sessions of this environment (each one is a separate agent in its own Windows Terminal tab). " +
			"listar shows them; enviar sends a request to one of them; abrir opens a new session tab in a folder and can hand it a first request. " +
			"The other session's final answer comes back to this session automatically as a message."),
		promptSnippet: "Delegate work to other open sessions or open a new one",
		promptGuidelines: [
			"When the user asks to have another session (or a new one) do something, use the sesiones tool; never say you cannot reach other sessions.",
			"Write each request so the other session can do it without this conversation's context: include paths, goal and the expected output.",
			"After sending a request, do not wait or poll: tell the user it was sent; the answer arrives by itself as a message.",
		],
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as Params;
			const que = p.accion === "listar" ? "listar" : p.accion === "enviar" ? `pedido a ${circulo(p.numero ?? 0)}` : `abrir${p.carpeta ? " en " + basename(p.carpeta) : ""}`;
			return new Text(theme.fg("toolTitle", `⇄ sesiones · ${que}`), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as Params;
			const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			const lista = leerSesiones();
			if (p.accion === "listar") {
				return texto(lista.length ? "Sesiones abiertas:\n" + lista.map(describir).join("\n") : "No hay sesiones anotadas.");
			}
			if (p.accion === "enviar") {
				if (!p.mensaje?.trim()) return texto("Falta el mensaje del pedido.");
				const destino = lista.find((s) => s.numero === p.numero);
				if (!destino) return texto(`No hay una sesión ${circulo(p.numero ?? 0)}. Abiertas:\n` + lista.map(describir).join("\n"));
				if (destino.pid === process.pid) return texto("Esa es esta misma sesión: hazlo aquí.");
				return texto(mandarPedido(destino, p.mensaje.trim()));
			}
			const base = ctx?.cwd ?? process.cwd();
			let carpeta = resolve(base, p.carpeta ?? ".");
			const propia = yo();
			const proyecto = p.proyecto?.trim() || propia?.proyecto;
			const proposito = p.proposito?.trim();
			let rama: { rama: string; carpeta: string } | undefined;
			if (proyecto && proposito) {
				try {
					rama = await acciones().prepararRama?.(proyecto, proposito, base);
					if (rama) carpeta = rama.carpeta;
				} catch (e) {
					return texto(`No se pudo preparar la rama del propósito: ${(e as Error).message}`);
				}
			}
			if (!existsSync(carpeta) || !statSync(carpeta).isDirectory()) return texto(`La carpeta no existe: ${carpeta}`);
			const nueva = await abrirSesion(carpeta, 60_000, !!rama);
			if (!nueva) return texto("Se pidió abrir la pestaña, pero la sesión nueva no apareció en 60 segundos. Revisa Windows Terminal.");
			if (propia && (proyecto || proposito)) {
				enviarCarta(nueva.pid, { id: randomUUID(), tipo: "proposito", de: { pid: propia.pid, numero: propia.numero, nombre: propia.nombre }, texto: "", proyecto, proposito, rama: rama?.rama, carpetaRama: rama?.carpeta });
				nueva.proyecto = proyecto;
				nueva.proposito = proposito;
			}
			if (!p.mensaje?.trim()) return texto(`Sesión nueva abierta: ${describir(nueva)}.`);
			await new Promise((r) => setTimeout(r, 3000));
			return texto(`Sesión nueva abierta: ${describir(nueva)}.\n` + mandarPedido(nueva, p.mensaje.trim()));
		},
	});

	pi.on("agent_start", () => seguidor.empezo());
	pi.on("message_end", (evento) => {
		const m = (evento as { message?: { role?: string; content?: unknown } }).message;
		const partes = typeof m?.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m?.content) ? (m.content as { type?: string; text?: string }[]) : [];
		const texto = partes.filter((x) => x.type === "text" && x.text).map((x) => x.text).join("\n");
		if (m?.role === "user") devolver(seguidor.mensajeDeUsuario(texto));
		else if (m?.role === "assistant") seguidor.textoDelAsistente(texto.trim());
	});
	pi.on("agent_settled", (evento) => devolver(seguidor.termino((evento as { aborted?: boolean }).aborted === true)));

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		if (!(opciones.appendSystemPrompt ?? "").includes(REGLAS_SESIONES)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${REGLAS_SESIONES}` : REGLAS_SESIONES;
		return undefined;
	});

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		if (ctx.mode !== "tui" || dejarBuzon) return;
		dejarBuzon = vigilarBuzon(recibir);
	});
	pi.on("session_shutdown", () => {
		dejarBuzon?.();
		dejarBuzon = undefined;
	});
}
