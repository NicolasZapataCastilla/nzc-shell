import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { crearConexion, listarConexiones, loQueCorre, lugarDe, probarConexion, quitarConexion, revisarMcp, revisarPrueba, servidorDe, type Conexion, type DatosConexion, type Lugar, type Prueba } from "../lib/conexiones.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { olvidarRegistro, registrarApagado, serversBase } from "../lib/mcp.ts";

type Ctx = {
	cwd: string;
	hasUI?: boolean;
	ui?: {
		select?: (titulo: string, opciones: string[]) => Promise<string | undefined>;
		notify?: (t: string, tipo?: "info" | "warning" | "error") => void;
		setStatus?: (clave: string, texto: string | undefined) => void;
	};
};
type Confirmar = (ctx: unknown, titulo: string, mensaje: string, textos?: { si?: string; no?: string; marcarNo?: boolean }) => Promise<boolean>;

const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
const nombreServidor = (c: Conexion) => `conexion-${c.id}`;

async function pedirPermiso(ctx: Ctx, titulo: string, mensaje: string, si: string, no: string): Promise<boolean> {
	const global = globalThis as unknown as Record<symbol, { confirmar?: Confirmar } | undefined>;
	const confirmar = global[Symbol.for("organizacion-agentica.acciones")]?.confirmar;
	if (confirmar) return confirmar(ctx, titulo, mensaje, { si, no, marcarNo: true });
	if (!ctx.ui?.select) return false;
	return (await ctx.ui.select(`${titulo}\n${mensaje}`, [no, si])) === si;
}

function linea(c: Conexion): string {
	const claves = c.faltan.length ? `faltan claves en este equipo: ${c.faltan.join(", ")}` : c.claves.length ? "claves listas" : "sin claves";
	return `- ${c.id} · ${c.nombre}: ${c.descripcion} (vía ${c.via}, ${c.permiso === "lectura" ? "solo lectura" : "lectura y escritura"}, ${claves})`;
}

function bloque(lugar: Lugar, lista: Conexion[]): string {
	return [
		`<conexiones lugar="${lugar.nombre}">`,
		"External tools registered for this place (no keys are stored here). Use the conexiones tool to list, test or create one.",
		"- Never open, print or ask for the contents of a .env file; keys stay in each person's .env. If a key is missing, tell the person to follow CREDENCIALES.md.",
		"- Read-only connections: do not write, publish, delete, issue or charge through them. Any write needs the person's explicit approval first.",
		...lista.map(linea),
		"</conexiones>",
	].join("\n");
}

const PRUEBA_SCHEMA = {
	type: "object",
	description: "How the environment tests it, once and without AI. comando: a program already signed in on the computer (e.g. gh). http: a web request with the key in a header. Not needed for a local MCP server (mcp with command): the environment starts it, greets it and counts its tools.",
	properties: {
		tipo: { type: "string", enum: ["comando", "http"] },
		comando: { type: "string" },
		args: { type: "array", items: { type: "string" } },
		url: { type: "string" },
		metodo: { type: "string" },
		clave: { type: "string", description: "For http: the key NAME (from claves) to send." },
		esquema: { type: "string", description: "For http: word before the key in the header, default Bearer." },
		encabezado: { type: "string", description: "For http: header name, default Authorization." },
	},
	required: ["tipo"],
};

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["listar", "probar", "crear"], description: "listar: the connections of this place; probar: test one (the environment runs it, without AI); crear: register a new connection from the template (asks the person first)." },
		conexion: { type: "string", description: "For probar: the connection id as listed." },
		nombre: { type: "string", description: "For crear: tool name, in the person's language (e.g. 'GitHub del equipo')." },
		descripcion: { type: "string", description: "For crear: one line saying what it is used for." },
		via: { type: "string", enum: ["cli", "api", "mcp", "exportacion"], description: "For crear: the least dangerous way that works, in this order: official MCP, API, export or read-only copy; cli if a signed-in program is used." },
		permiso: { type: "string", enum: ["lectura", "escritura"], description: "For crear: start with lectura unless the person asked for writing." },
		claves: { type: "array", items: { type: "string" }, description: "For crear: the NAMES of the keys it needs (e.g. DEEPSEEK_API_KEY). Never the values." },
		como_conseguir: { type: "string", description: "For crear: where each person generates their key and with which permissions, from the provider's current docs." },
		renovar: { type: "string", description: "For crear: how often the key expires or should be renewed." },
		prueba: PRUEBA_SCHEMA,
		escritura_debe_fallar: { ...PRUEBA_SCHEMA, description: "For crear, read-only connections: an attempt to write that must fail (when it can be checked safely)." },
		mcp: { type: "object", description: "For crear, via mcp: the server config as in mcp.json; write keys as ${KEY_NAME}." },
	},
};
type Params = {
	accion: "listar" | "probar" | "crear";
	conexion?: string; nombre?: string; descripcion?: string; via?: DatosConexion["via"]; permiso?: DatosConexion["permiso"];
	claves?: string[]; como_conseguir?: string; renovar?: string; prueba?: Prueba; escritura_debe_fallar?: Prueba; mcp?: Record<string, unknown>;
};

export default function conexiones(pi: ExtensionAPI): void {
	if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;
	const registrados = new Set<string>();

	function activar(cwd: string): { lugar?: Lugar; lista: Conexion[] } {
		const lugar = lugarDe(cwd);
		const lista = lugar ? listarConexiones(lugar.carpeta) : [];
		const quedan = new Set<string>();
		const api = pi as unknown as { registerMcpServer?: (n: string, c: unknown) => void; unregisterMcpServer?: (n: string) => void };
		const servidores: [string, Record<string, unknown> | undefined][] = [
			...Object.entries(serversBase()),
			...lista.map((c): [string, Record<string, unknown> | undefined] => [nombreServidor(c), servidorDe(c, true)]),
		];
		for (const [nombre, config] of servidores) {
			if (!config || !api.registerMcpServer) continue;
			try {
				registrarApagado(pi, nombre, config);
				quedan.add(nombre);
			} catch {
			}
		}
		for (const n of registrados) {
			if (quedan.has(n)) continue;
			try {
				api.unregisterMcpServer?.(n);
			} catch {
			}
			olvidarRegistro(n);
		}
		registrados.clear();
		for (const n of quedan) registrados.add(n);
		return { lugar, lista };
	}

	function renglon(ctx: Ctx, lista: Conexion[]): void {
		if (!lista.length) {
			ctx.ui?.setStatus?.("conexiones", undefined);
			return;
		}
		const listas = lista.filter((c) => !c.faltan.length).length;
		ctx.ui?.setStatus?.("conexiones", `🔌 Conexiones | ${lista.length} · ${listas === lista.length ? "listas" : `${listas} listas, ${lista.length - listas} sin clave`}`);
	}

	acciones().quitarConexion = async (ctx, servidor) => {
		const lugar = lugarDe(ctx.cwd);
		const c = listarConexiones(lugar.carpeta).find((x) => nombreServidor(x) === servidor);
		if (!c) return false;
		const ok = await pedirPermiso(ctx, `Borrar la conexión "${c.nombre}"`, `Se borra su carpeta en ${lugar.nombre}, con las claves de este equipo, y queda guardado en Git.\nPara volver a usarla hay que conectarla de nuevo.`, "Quitar", "No quitar");
		if (!ok) return false;
		try {
			const r = await quitarConexion(lugar, c.id);
			const descarga = r?.liberado ? `; también su descarga (${(r.liberado / 1024 / 1024).toLocaleString("es", { maximumFractionDigits: 1 })} MB)` : "";
			ctx.ui.notify(r?.guardado === "error" ? `🔌 ${c.nombre}: se quitó${descarga}, pero no se pudo guardar en Git.` : `🔌 ${c.nombre}: conexión quitada${descarga}.`, r?.guardado === "error" ? "warning" : "info");
		} catch (e) {
			ctx.ui.notify(`🔌 ${c.nombre}: no se pudo quitar (${(e as Error).message}).`, "warning");
			return false;
		} finally {
			renglon(ctx, activar(ctx.cwd).lista);
		}
		return true;
	};

	try {
		activar(process.cwd());
	} catch {
	}

	pi.on("session_start", (_e: unknown, ctx: Ctx) => {
		try {
			renglon(ctx, activar(ctx.cwd).lista);
		} catch {
		}
	});

	pi.on("before_agent_start", (evento: { systemPromptOptions?: unknown }, ctx: Ctx) => {
		try {
			const lugar = lugarDe(ctx.cwd);
			const lista = lugar ? listarConexiones(lugar.carpeta) : [];
			if (!lugar || !lista.length) return undefined;
			const b = bloque(lugar, lista);
			const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string } | undefined;
			if (opciones && typeof opciones === "object" && !(opciones.appendSystemPrompt ?? "").includes(b)) {
				opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${b}` : b;
			}
		} catch {
		}
		return undefined;
	});

	pi.registerTool({
		name: "conexiones",
		exposure: "deferred",
		label: "Conexiones",
		description: enEspanol("conexiones, credenciales, probar conexión",
			"External tool connections of the current place (the project, or the general ones outside projects), stored without keys. " +
			"listar: list them. probar: test one; the environment runs the test without AI and hides keys. " +
			"crear: register a new connection from the template (the person approves with a click); follow the conectar-herramienta skill first: search for an existing MCP server, review it, pin its version and start read-only."),
		promptSnippet: "List, test or register external tool connections (keys never stored or shown)",
		parameters: PARAMETROS as never,
		executionMode: "sequential",
		async execute(_id: string, params: unknown, _senal: unknown, _alActualizar: unknown, ctx: Ctx) {
			const p = params as Params;
			const lugar = lugarDe(ctx.cwd);
			if (!lugar) return texto("There is no place for connections here.");
			try {
				if (p.accion === "listar") {
					const lista = listarConexiones(lugar.carpeta);
					return texto(lista.length ? `Connections of ${lugar.nombre}:\n${lista.map(linea).join("\n")}` : `${lugar.nombre} has no connections yet.`);
				}
				if (p.accion === "probar") {
					const c = listarConexiones(lugar.carpeta).find((x) => x.id === (p.conexion ?? "").trim());
					if (!c) return texto(`There is no connection "${p.conexion ?? ""}". Use listar.`);
					const r = await probarConexion(c);
					const icono = r.estado === "bien" ? "✓" : r.estado === "falta-clave" ? "🔑" : "✗";
					ctx.ui?.notify?.(`🔌 ${c.nombre}: ${icono} ${r.estado === "bien" ? "responde" : r.estado === "falta-clave" ? "falta la clave" : r.estado === "escribe" ? "puede escribir" : "falla"}`, r.estado === "bien" ? "info" : "warning");
					return texto(`${c.nombre}: ${r.estado} (${r.ms} ms). ${r.mensaje}`);
				}
				if (p.accion === "crear") {
					const enUnRenglon = (s: string) => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
					const nombre = enUnRenglon(p.nombre ?? "");
					const descripcion = enUnRenglon(p.descripcion ?? "");
					const claves = (p.claves ?? []).map(enUnRenglon).filter(Boolean);
					const mcpLocal = p.via === "mcp" && typeof (p.mcp as { command?: unknown } | undefined)?.command === "string";
					if (!nombre || !descripcion || !p.via || (!p.prueba && !mcpLocal)) return texto("To create, give nombre, descripcion, via and prueba (and claves names if it needs keys). A local MCP server (mcp with command) needs no prueba: the environment greets it.");
					const motivo = (p.mcp ? revisarMcp(p.mcp, claves) : undefined)
						?? (p.prueba ? revisarPrueba(p.prueba) : undefined)
						?? (p.escritura_debe_fallar ? revisarPrueba(p.escritura_debe_fallar) : undefined);
					if (motivo) return texto(`Not created: the configuration is not accepted (${motivo}). Fix it and call crear again.`);
					if (ctx.hasUI === false) return texto("Not created: registering a connection writes in the common part and needs the person's approval, and this session has no screen to ask.");
					const permiso = p.permiso === "escritura" ? "escritura" : "lectura";
					const corre = loQueCorre({ via: p.via, prueba: p.prueba, escrituraDebeFallar: p.escritura_debe_fallar, mcp: p.mcp } as Parameters<typeof loQueCorre>[0]);
					const detalle = `${nombre} · ${descripcion}\nVía ${p.via}, ${permiso === "lectura" ? "solo lectura" : "lectura y escritura"}${claves.length ? ` · claves: ${claves.join(", ")}` : ""}${corre.length ? `\nLo que va a correr en este equipo:\n${corre.join("\n")}` : ""}`;
					const ok = await pedirPermiso(ctx, `🔌 Registrar una conexión en ${lugar.nombre}`, detalle, "Registrar", "No registrar");
					if (!ok) return texto("The person did NOT approve registering this connection. Nothing was created. Do not insist unless they ask.");
					const { conexion, guardado } = await crearConexion(lugar, {
						nombre, descripcion, via: p.via, permiso, claves,
						prueba: p.prueba, escrituraDebeFallar: p.escritura_debe_fallar, mcp: p.mcp, comoConseguir: p.como_conseguir, renovar: p.renovar,
					});
					renglon(ctx, activar(ctx.cwd).lista);
					ctx.ui?.notify?.(`🔌 ${lugar.nombre}: conexión ${conexion.nombre} registrada.`, "info");
					const falta = conexion.faltan.length ? ` This computer still needs ${conexion.faltan.join(", ")} in its .env (CREDENCIALES.md explains how); tell the person, do not ask for the value.` : "";
					return texto(`Created connection ${conexion.id} in ${lugar.nombre}${guardado === "guardado" ? " and saved in Git" : ""}.${falta} Test it with probar.`);
				}
				return texto("Unknown action. Use listar, probar or crear.");
			} catch (e) {
				return texto(`Connections could not do it: ${(e as Error).message}`);
			}
		},
	} as never);
}
