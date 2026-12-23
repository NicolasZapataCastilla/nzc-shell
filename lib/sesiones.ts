import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, watch, writeFileSync, type FSWatcher } from "node:fs";
import { borrar as borrarRuta } from "./borrar.ts";
import { sinCodigo } from "./integraciones.ts";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type EstadoSesion = "trabajando" | "pregunta" | "termino" | "error" | "libre";
export type Sesion = {
	pid: number;
	numero: number;
	nombre: string;
	carpeta: string;
	estado: EstadoSesion;
	desde: number;
	proyecto?: string;
	proposito?: string;
	parte?: string;
	estadoProposito?: string;
	carpetaProposito?: string;
	modelo?: string;
	cuenta?: string;
	actividad?: string;
	conversacion?: string;
};
export type DatosSesion = Partial<Pick<Sesion, "proyecto" | "proposito" | "parte" | "estadoProposito" | "carpetaProposito" | "modelo" | "cuenta" | "actividad" | "conversacion">>;

export type Detalles = {
	logrados: { texto: string; hora: number }[];
	ahora?: string;
	falta?: string;
	tareas?: { titulo: string; estado: string }[];
	ultimaRespuesta?: string;
	pedido?: string;
};

const CARPETA = join(homedir(), ".organizacion-agentica", "sesiones");
const CIRCULOS = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"];
const PUNTO: Record<EstadoSesion, string> = { trabajando: "🟢", pregunta: "🟡", termino: "🟡", error: "🔴", libre: "⚪" };

export function circulo(n: number): string {
	return CIRCULOS[n] ?? `(${n})`;
}

function vivo(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return (e as { code?: string }).code === "EPERM";
	}
}

export function leerSesiones(): Sesion[] {
	let todos: string[] = [];
	try {
		todos = readdirSync(CARPETA);
	} catch {
		return [];
	}
	const nombres = todos.filter((n) => n.endsWith(".json"));
	for (const n of todos.filter((x) => x.endsWith(".detalles"))) {
		const pid = Number(n.slice(0, -".detalles".length));
		if (Number.isFinite(pid) && !vivo(pid)) borrarRuta(join(CARPETA, n));
	}
	const lista: Sesion[] = [];
	for (const n of nombres) {
		const ruta = join(CARPETA, n);
		try {
			const s = JSON.parse(readFileSync(ruta, "utf8")) as Sesion;
			if (typeof s.pid !== "number" || !vivo(s.pid)) {
				unlinkSync(ruta);
				if (typeof s.pid === "number") {
					borrarRuta(join(CARPETA, "buzon", String(s.pid)), { carpeta: true });
					borrarRuta(join(CARPETA, `${s.pid}.detalles`));
				}
				continue;
			}
			lista.push(s);
		} catch {
		}
	}
	return lista.sort((a, b) => a.numero - b.numero);
}

export function etiquetaDe(s: Pick<Sesion, "nombre" | "proyecto" | "proposito">): string {
	const partes = [s.proyecto?.trim(), s.proposito?.trim()].filter(Boolean);
	return partes.length ? partes.join(" · ") : s.nombre;
}

const TOPE_PESTANA = 40;

const recortar = (t: string) => (t.length > TOPE_PESTANA ? `${t.slice(0, TOPE_PESTANA - 1).trimEnd()}…` : t);

export function nombreDePestana(s: Pick<Sesion, "nombre" | "proyecto" | "proposito" | "parte" | "conversacion">): string {
	const conversacion = s.conversacion?.replace(/\s+/g, " ").trim();
	const parte = s.parte?.trim();
	if (!parte) return conversacion ? recortar(conversacion) : etiquetaDe(s);
	const nombre = conversacion || etiquetaDe(s);
	const proyecto = s.proyecto?.trim();
	const resto = proyecto && nombre.startsWith(proyecto) ? nombre.slice(proyecto.length).replace(/^\s*·\s*/, "") : nombre;
	return `${parte} · ${recortar(resto || (proyecto ? sinCodigo(proyecto) : s.nombre))}`;
}

export function tituloDe(s: Pick<Sesion, "numero" | "nombre" | "estado" | "proyecto" | "proposito" | "parte" | "conversacion">): string {
	return `${circulo(s.numero)} ${nombreDePestana(s)} ${PUNTO[s.estado]}`;
}

const archivoDetalles = (pid: number) => join(CARPETA, `${pid}.detalles`);

export function leerDetalles(pid: number): Detalles {
	try {
		const d = JSON.parse(readFileSync(archivoDetalles(pid), "utf8")) as Detalles;
		return { ...d, logrados: Array.isArray(d.logrados) ? d.logrados : [] };
	} catch {
		return { logrados: [] };
	}
}

export function guardarDetalles(d: Detalles): void {
	try {
		mkdirSync(CARPETA, { recursive: true });
		const final = archivoDetalles(process.pid);
		writeFileSync(final + ".tmp", JSON.stringify(d), "utf8");
		renameSync(final + ".tmp", final);
	} catch {
	}
}

const TEXTO_ESTADO: Record<EstadoSesion, string> = {
	trabajando: "trabajando",
	pregunta: "te pregunta algo",
	termino: "terminó",
	error: "tuvo un error",
	libre: "libre",
};
export const textoEstado = (e: EstadoSesion) => TEXTO_ESTADO[e];

export function detallesEnMarkdown(s: Sesion, d: Detalles): string {
	const partes: string[] = [];
	partes.push("## Qué se busca");
	if (!s.proyecto?.trim()) partes.push("_Sesión libre, sin proyecto. Se asocia desde 👤._");
	else {
		partes.push(`**Proyecto:** ${s.proyecto.trim()}`);
		partes.push(s.proposito?.trim() ? `**Propósito:** ${s.proposito.trim()}${s.estadoProposito ? ` (${s.estadoProposito})` : ""}` : "_Sin propósito todavía. Se elige desde 👤 → Elegir propósito._");
		if (s.carpetaProposito) partes.push(`**Carpeta:** \`${s.carpetaProposito}\``);
	}
	if (d.pedido?.trim()) {
		partes.push("## Último pedido");
		partes.push(d.pedido.trim());
	}
	partes.push("## Ahora");
	partes.push(d.ahora?.trim() || (s.estado === "trabajando" ? "Trabajando (todavía no contó en qué)." : `La sesión ${TEXTO_ESTADO[s.estado]}.`));
	if (d.logrados.length) {
		partes.push("## Lo conseguido");
		for (const l of d.logrados.slice(-20)) {
			const hora = new Date(l.hora).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
			partes.push(`* ${hora} · ${l.texto}`);
		}
	}
	if (d.falta?.trim()) {
		partes.push("## Falta o espera de ti");
		partes.push(d.falta.trim());
	}
	if (d.tareas?.length) {
		const glifo: Record<string, string> = { pending: "○", in_progress: "◐", blocked: "⊘", done: "✓", dropped: "✕" };
		partes.push("## Tareas");
		for (const t of d.tareas) partes.push(`* ${glifo[t.estado] ?? "○"} ${t.titulo}`);
	}
	if (d.ultimaRespuesta?.trim()) {
		partes.push("## Última respuesta");
		partes.push(d.ultimaRespuesta.trim().split("\n").map((l) => "> " + l).join("\n"));
	}
	return partes.join("\n\n");
}

export function anotarSesion(nombre: string, carpeta: string, ponerTitulo: (t: string) => void) {
	mkdirSync(CARPETA, { recursive: true });
	const usados = new Set(leerSesiones().map((s) => s.numero));
	let numero = 1;
	while (usados.has(numero)) numero++;
	const yo: Sesion = { pid: process.pid, numero, nombre, carpeta, estado: "libre", desde: Date.now() };
	const archivo = join(CARPETA, `${process.pid}.json`);
	const guardar = () => {
		try {
			writeFileSync(archivo, JSON.stringify(yo), "utf8");
		} catch {
		}
		ponerTitulo(tituloDe(yo));
	};
	guardar();
	const borrar = () => {
		try {
			unlinkSync(archivo);
			borrarRuta(archivoDetalles(process.pid));
		} catch {
		}
	};
	process.once("exit", borrar);
	return {
		yo: () => yo,
		estado(nuevo: EstadoSesion) {
			if (yo.estado === nuevo) return;
			yo.estado = nuevo;
			guardar();
		},
		datos(d: DatosSesion) {
			let cambio = false;
			for (const k of Object.keys(d) as (keyof DatosSesion)[]) {
				const v = d[k]?.trim() || undefined;
				if (yo[k] !== v) {
					yo[k] = v;
					cambio = true;
				}
			}
			if (cambio) guardar();
		},
		titulo: () => ponerTitulo(tituloDe(yo)),
		borrar() {
			process.removeListener("exit", borrar);
			borrar();
		},
	};
}

export function vigilarSesiones(alCambiar: () => void): () => void {
	let vigia: FSWatcher | undefined;
	let espera: ReturnType<typeof setTimeout> | undefined;
	try {
		mkdirSync(CARPETA, { recursive: true });
		vigia = watch(CARPETA, () => {
			if (espera) clearTimeout(espera);
			espera = setTimeout(alCambiar, 150);
		});
		vigia.on("error", () => {});
	} catch {
	}
	const reloj = setInterval(alCambiar, 10_000);
	reloj.unref();
	return () => {
		vigia?.close();
		clearInterval(reloj);
		if (espera) clearTimeout(espera);
	};
}

const SALTAR = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace OA -Name Ventana -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);'
$A = [System.Windows.Automation.AutomationElement]
$clase = New-Object System.Windows.Automation.PropertyCondition($A::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS')
$tipo = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
foreach ($v in $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $clase)) {
  foreach ($p in $v.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tipo)) {
    if ($p.Current.Name.StartsWith($env:OA_PESTANA + ' ')) {
      $p.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
      $h = [IntPtr]$v.Current.NativeWindowHandle
      if ([OA.Ventana]::IsIconic($h)) { [OA.Ventana]::ShowWindow($h, 9) | Out-Null }
      [OA.Ventana]::SetForegroundWindow($h) | Out-Null
      exit 0
    }
  }
}
exit 1
`;

export function saltarA(numero: number): Promise<boolean> {
	if (process.platform !== "win32") return Promise.resolve(false);
	const codificado = Buffer.from(SALTAR, "utf16le").toString("base64");
	return new Promise((resolver) => {
		try {
			const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", codificado], {
				env: { ...process.env, OA_PESTANA: circulo(numero) },
				windowsHide: true,
				stdio: "ignore",
			});
			p.on("exit", (codigo) => resolver(codigo === 0));
			p.on("error", () => resolver(false));
		} catch {
			resolver(false);
		}
	});
}

export type Carta = {
	id: string;
	tipo: "pedido" | "respuesta" | "proposito" | "union" | "decision";
	rama?: string;
	carpetaRama?: string;
	accion?: "cerrar" | "seguir" | "rechazo";
	proyecto?: string;
	proposito?: string;
	de: { pid: number; numero: number; nombre: string };
	texto: string;
	pedido?: string;
	directo?: boolean;
	noAtendido?: boolean;
};

export const INICIO_DEL_PEDIDO = "📨 Pedido de la sesión";

export type Devolucion = { a: Carta["de"]; pedido: string; texto: string; directo?: true; noAtendido?: true };

const encabezado = (texto: string) => texto.trimStart().split("\n", 1)[0];
const NO_ATENDIDO_DETENIDA = "La sesión no atendió tu pedido: se detuvo antes de leerlo (la persona la paró o hubo un error) y el texto quedó en su cuadro de escritura. No lo des por hecho: si sigue haciendo falta, envíalo de nuevo o avísale a la persona.";
const NO_ATENDIDO_RECHAZADO = "La sesión no atendió tu pedido: no pudo recibirlo en su chat. No lo des por hecho: si sigue haciendo falta, envíalo de nuevo o avísale a la persona.";

export function seguidorDePedidos() {
	type Pendiente = { id: string; de: Carta["de"]; encabezado: string; vioUnaCorrida: boolean };
	let enCola: Pendiente[] = [];
	let atendiendo: Pendiente | undefined;
	let ultimoTexto = "";
	let escribioLaPersona = false;
	let atendio = false;
	const cerrar = (detenido: boolean): Devolucion[] => {
		if (!atendiendo) return [];
		const d: Devolucion = {
			a: atendiendo.de,
			pedido: atendiendo.id,
			texto: detenido ? "(Se detuvo antes de terminar el pedido.)" : ultimoTexto || "(Terminó sin dejar texto de respuesta.)",
			...(escribioLaPersona ? { directo: true as const } : {}),
		};
		atendiendo = undefined;
		return [d];
	};
	const aviso = (p: Pendiente, texto: string): Devolucion => ({ a: p.de, pedido: p.id, noAtendido: true, texto });
	return {
		llego(id: string, de: Carta["de"], entregado: string) {
			enCola.push({ id, de, encabezado: encabezado(entregado), vioUnaCorrida: false });
		},
		empezo() {
			atendio = false;
			for (const p of enCola) p.vioUnaCorrida = true;
		},
		mensajeDeUsuario(texto: string): Devolucion[] {
			const i = texto.trimStart().startsWith(INICIO_DEL_PEDIDO) ? enCola.findIndex((p) => p.encabezado === encabezado(texto)) : -1;
			if (i >= 0) {
				const salen = cerrar(false);
				atendiendo = enCola.splice(i, 1)[0];
				atendio = true;
				ultimoTexto = "";
				escribioLaPersona = false;
				return salen;
			}
			if (atendiendo) escribioLaPersona = true;
			return [];
		},
		textoDelAsistente(texto: string) {
			if (texto) ultimoTexto = texto;
		},
		termino(detenido: boolean): Devolucion[] {
			const salen = cerrar(detenido);
			const perdidos = detenido ? enCola : enCola.filter((p) => p.vioUnaCorrida);
			for (const p of perdidos) salen.push(aviso(p, detenido ? NO_ATENDIDO_DETENIDA : NO_ATENDIDO_RECHAZADO));
			enCola = enCola.filter((p) => !perdidos.includes(p));
			ultimoTexto = "";
			return salen;
		},
		atendioUnPedido: () => atendiendo !== undefined || atendio,
	};
}

export function textoDelPedido(quien: string, numero: number, texto: string, enRama: boolean): string {
	const union = enRama
		? "Esta sesión trabaja en una versión paralela: cuando el trabajo esté hecho, antes de tu respuesta final pide la unión con la herramienta proyectos (accion pedir_union). La persona la decide en la sesión que pidió.\n\n"
		: "";
	return `${INICIO_DEL_PEDIDO} ${quien}:\n\n${texto}\n\n${union}(Cuando termines, tu última respuesta se le envía sola a la sesión ${circulo(numero)}; no uses la herramienta sesiones para responderle.)`;
}

const buzonDe = (pid: number) => join(CARPETA, "buzon", String(pid));

export function enviarCarta(pid: number, carta: Carta): void {
	const carpeta = buzonDe(pid);
	mkdirSync(carpeta, { recursive: true });
	const final = join(carpeta, `${Date.now()}-${carta.id}.json`);
	writeFileSync(final + ".tmp", JSON.stringify(carta), "utf8");
	renameSync(final + ".tmp", final);
}

export function vigilarBuzon(alRecibir: (carta: Carta) => void): () => void {
	const carpeta = buzonDe(process.pid);
	mkdirSync(carpeta, { recursive: true });
	const revisar = () => {
		let nombres: string[] = [];
		try {
			nombres = readdirSync(carpeta).filter((n) => n.endsWith(".json")).sort();
		} catch {
			return;
		}
		for (const n of nombres) {
			const ruta = join(carpeta, n);
			try {
				const carta = JSON.parse(readFileSync(ruta, "utf8")) as Carta;
				unlinkSync(ruta);
				alRecibir(carta);
			} catch {
			}
		}
	};
	let vigia: FSWatcher | undefined;
	try {
		vigia = watch(carpeta, () => setTimeout(revisar, 50));
		vigia.on("error", () => {});
	} catch {
	}
	const reloj = setInterval(revisar, 3000);
	reloj.unref();
	revisar();
	return () => {
		vigia?.close();
		clearInterval(reloj);
		try {
			borrarRuta(carpeta, { carpeta: true });
		} catch {
		}
	};
}

export function asignacionesDePowerShell(variables: Record<string, string>): string {
	return Object.entries(variables).map(([k, v]) => `$env:${k} = '${v.replace(/['\u2018-\u201B]/g, "$&$&")}'; `).join("");
}

const citar = (v: string) => `'${v.replace(/['\u2018-\u201B]/g, "$&$&")}'`;
const LANZADOR = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "config", "lanzador", "nzc.mjs");

export function ordenDeLaPestanaEnRama(variables: Record<string, string>, { node = process.execPath, lanzador = LANZADOR } = {}): string {
	if (existsSync(lanzador)) return `${asignacionesDePowerShell(variables)}& ${citar(node)} ${citar(lanzador)}`;
	return `${asignacionesDePowerShell(variables)}$env:PI_CODING_AGENT_DIR = $env:USERPROFILE + '\\.organizacion-agentica\\agent'; $env:PI_SKIP_VERSION_CHECK = '1'; pi`;
}

export async function abrirSesion(carpeta: string, esperaMs = 60_000, cerrarAlSalir = false, variables: Record<string, string> = {}): Promise<Sesion | undefined> {
	if (process.platform !== "win32") return undefined;
	const antes = new Set(leerSesiones().map((s) => s.pid));
	marcarAbiertaPorOtra(carpeta);
	const propias = { ...(process.env.OA_PROYECTOS?.trim() ? { OA_PROYECTOS: process.env.OA_PROYECTOS } : {}), ...variables };
	const orden = ordenDeLaPestanaEnRama(propias);
	const comando = cerrarAlSalir ? ["powershell.exe", "-NoLogo", "-EncodedCommand", Buffer.from(orden, "utf16le").toString("base64")] : [];
	try {
		const p = spawn("wt.exe", ["-w", "0", "nt", "-p", "Organización agéntica", "-d", carpeta, ...comando], { windowsHide: true, stdio: "ignore", detached: true });
		p.on("error", () => {});
		p.unref();
	} catch {
		return undefined;
	}
	const limite = Date.now() + esperaMs;
	while (Date.now() < limite) {
		await new Promise((r) => setTimeout(r, 1000));
		const nueva = leerSesiones().find((s) => !antes.has(s.pid));
		if (nueva) return nueva;
	}
	return undefined;
}

const ABRIENDO = join(CARPETA, "abriendo");
const VIGENCIA_MS = 120_000;
const normal = (c: string) => c.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
const mismaCarpeta = (a: string, b: string) => normal(a) === normal(b);

function marcarAbiertaPorOtra(carpeta: string): void {
	try {
		mkdirSync(ABRIENDO, { recursive: true });
		writeFileSync(join(ABRIENDO, `${Date.now()}-${process.pid}.json`), JSON.stringify({ carpeta, de: process.pid }), "utf8");
	} catch {
	}
}

export type Herencia = { proyecto: string; proposito?: string; rama?: { nombre: string; carpeta: string; padre?: number } };
const HEREDAR = join(CARPETA, "heredar");

export function dejarHerencia(carpeta: string, datos: Herencia): void {
	try {
		mkdirSync(HEREDAR, { recursive: true });
		writeFileSync(join(HEREDAR, `${Date.now()}-${process.pid}.json`), JSON.stringify({ carpeta, ...datos }), "utf8");
	} catch {
	}
}

export function tomarHerencia(cwd: string): Herencia | undefined {
	let nombres: string[] = [];
	try {
		nombres = readdirSync(HEREDAR);
	} catch {
		return undefined;
	}
	let tomada: Herencia | undefined;
	for (const n of nombres.sort().reverse()) {
		const ruta = join(HEREDAR, n);
		const hora = parseInt(n, 10);
		if (!Number.isFinite(hora) || Date.now() - hora > VIGENCIA_MS) {
			try { unlinkSync(ruta); } catch {  }
			continue;
		}
		if (tomada) continue;
		try {
			const m = JSON.parse(readFileSync(ruta, "utf8")) as Partial<Herencia> & { carpeta?: string };
			const proyecto = m.proyecto;
			if (m.carpeta && mismaCarpeta(m.carpeta, cwd) && proyecto) {
				unlinkSync(ruta);
				tomada = { proyecto, proposito: m.proposito, rama: m.rama };
			}
		} catch {  }
	}
	return tomada;
}

const RESPUESTAS = Symbol.for("organizacion-agentica.abiertaPorOtra");
const respuestas = () => {
	const g = globalThis as typeof globalThis & { [RESPUESTAS]?: Map<string, boolean> };
	return (g[RESPUESTAS] ??= new Map());
};

export function abiertaPorOtra(cwd: string, sesion: string): boolean {
	const clave = `${sesion}|${normal(cwd)}`;
	const guardada = respuestas().get(clave);
	if (guardada !== undefined) return guardada;
	const encontrada = consumirMarca(cwd);
	respuestas().set(clave, encontrada);
	return encontrada;
}

function consumirMarca(cwd: string): boolean {
	let nombres: string[] = [];
	try {
		nombres = readdirSync(ABRIENDO);
	} catch {
		return false;
	}
	let encontrada = false;
	for (const n of nombres.sort()) {
		const ruta = join(ABRIENDO, n);
		const hora = parseInt(n, 10);
		if (!Number.isFinite(hora) || Date.now() - hora > VIGENCIA_MS) {
			try { unlinkSync(ruta); } catch {  }
			continue;
		}
		if (encontrada) continue;
		try {
			const m = JSON.parse(readFileSync(ruta, "utf8")) as { carpeta?: string };
			if (m.carpeta && mismaCarpeta(m.carpeta, cwd)) {
				unlinkSync(ruta);
				encontrada = true;
			}
		} catch {  }
	}
	return encontrada;
}
