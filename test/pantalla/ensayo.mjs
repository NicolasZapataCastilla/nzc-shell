import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { borrarCarpeta } from "../borrar-carpeta.mjs";
import { abrirEntorno, carpetaDePiDePrueba } from "./entorno-invisible.mjs";
import { pedidoPermitido } from "./pedido-local.mjs";

const sinClaude = process.argv.includes("--sin-claude");
const puerto = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 7710);
const casa = mkdtempSync(join(tmpdir(), "nzc-ensayo-"));
mkdirSync(join(casa, ".organizacion-agentica"));
const temporal = join(casa, "temporal");
mkdirSync(temporal);
const evento = join(casa, "Evento");
mkdirSync(evento);

const ruta = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
const sinWt = (process.env[ruta] ?? "").split(";").filter((d) => {
	try {
		return !readdirSync(d).some((n) => n.toLowerCase() === "wt.exe");
	} catch {
		return true;
	}
}).join(";");
const env = { USERPROFILE: casa, HOME: casa, CLAUDE_CONFIG_DIR: sinClaude ? join(casa, ".claude") : join(homedir(), ".claude"), OA_PROYECTOS: "", OA_DISCOS: casa, [ruta]: sinWt };
for (const k of ["TEMP", "TMP", "TMPDIR"]) env[Object.keys(process.env).find((x) => x.toUpperCase() === k) ?? k] = temporal;

const agente = carpetaDePiDePrueba(evento, { real: true, diseno: { configuracionHecha: false, recorridoVisto: [] }, sinPersona: true });
if (sinClaude) {
	const real = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".organizacion-agentica", "agent");
	linkSync(join(real, "auth.json"), join(agente, "auth.json"));
	for (const n of ["models.json", "models-store.json"]) if (existsSync(join(real, n))) copyFileSync(join(real, n), join(agente, n));
}
const pestanas = [];
const abrir = async (carpeta) => {
	const e = await abrirEntorno(carpeta, { env, agente, arranque: 60000 });
	pestanas.push({ e, carpeta });
	return pestanas.length;
};

const abriendo = join(casa, ".organizacion-agentica", "sesiones", "abriendo");
const vistas = new Set();
setInterval(() => {
	if (!existsSync(abriendo)) return;
	for (const n of readdirSync(abriendo)) {
		if (vistas.has(n)) continue;
		vistas.add(n);
		try {
			const { carpeta } = JSON.parse(readFileSync(join(abriendo, n), "utf8"));
			if (carpeta) void abrir(carpeta).catch((e) => console.log(`No se pudo abrir la pestaña pedida: ${e.message.split("\n")[0]}`));
		} catch {
		}
	}
}, 250);

const pestana = (q) => {
	const p = pestanas[Number(q.get("t") ?? 1) - 1];
	if (!p) throw new Error(`No hay pestaña ${q.get("t")}. Abiertas: ${pestanas.length}.`);
	return p.e;
};
const acciones = {
	pantalla: async (q) => pestana(q).zona(q.get("zona") ?? "pantalla"),
	escribir: async (q, cuerpo) => { await pestana(q).escribir(cuerpo || (q.get("texto") ?? "")); return "ok"; },
	tecla: async (q) => { await pestana(q).tecla((q.get("nombre") ?? "enter").replace(" ", "+")); return "ok"; },
	clic: async (q) => {
		const e = pestana(q);
		const ancla = q.get("debajoDe");
		const desdeFila = ancla ? (e.ubicar(ancla)?.fila ?? 0) + 1 : 1;
		const u = await e.clicEn(q.get("texto") ?? "", { indice: Number(q.get("indice") ?? 0), desdeFila });
		return `clic en fila ${u.fila}, columna ${u.columna}`;
	},
	esperar: async (q) => { await pestana(q).esperarTexto(q.get("texto") ?? "", Number(q.get("ms") ?? 60000)); return "apareció"; },
	pestanas: async () => pestanas.map((p, i) => `${i + 1}. ${p.carpeta}${p.e.vive() ? "" : " (cerrada)"}`).join("\n"),
	abrir: async (q) => `pestaña ${await abrir(q.get("carpeta") ?? evento)}`,
	cerrar: async (q) => { await pestana(q).cerrar(); return "cerrada"; },
	fin: async () => {
		for (const p of pestanas) await p.e.cerrar();
		borrarCarpeta(dirname(agente), { reintentos: 5, espera: 300 });
		try { borrarCarpeta(casa, { reintentos: 10, espera: 500 }); } catch {  }
		setTimeout(() => process.exit(0), 200);
		return "fin";
	},
};

const clave = randomBytes(12).toString("hex");

createServer(async (req, res) => {
	if (!pedidoPermitido({ cabeceras: req.headers, url: req.url ?? "/", puerto, clave })) {
		res.statusCode = 403;
		return res.end("Solo desde este equipo y con la clave de la línea listo.");
	}
	const url = new URL(req.url ?? "/", `http://127.0.0.1:${puerto}`);
	const accion = acciones[url.pathname.slice(1)];
	res.setHeader("content-type", "text/plain; charset=utf-8");
	if (!accion) return res.end(`Acciones: ${Object.keys(acciones).join(", ")}`);
	let cuerpo = "";
	for await (const parte of req) cuerpo += parte;
	try {
		res.end(String(await accion(url.searchParams, cuerpo)));
	} catch (e) {
		res.statusCode = 500;
		res.end(String(e?.message ?? e));
	}
}).listen(puerto, "127.0.0.1", async () => {
	await abrir(evento);
	console.log(`listo: http://127.0.0.1:${puerto}/?k=${clave} · carpeta de trabajo ${evento} · cada pedido lleva k=${clave}`);
});
