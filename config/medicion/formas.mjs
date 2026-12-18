import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const opciones = { formas: "A,B,C,D", veces: "1", trabajador: "claude-bridge/claude-sonnet-5-5", experto: "claude-bridge/claude-opus-5-5", esfuerzo: "medium", tope: "15", tarea: "base" };
for (let i = 2; i < process.argv.length; i += 2) {
	const clave = process.argv[i]?.replace(/^--/, "");
	if (!clave || !(clave in opciones)) throw new Error(`Opción desconocida: ${process.argv[i]}`);
	opciones[clave] = process.argv[i + 1];
}
const formas = opciones.formas.split(",").map((f) => f.trim().toUpperCase());
const veces = Number(opciones.veces);
const tope = Number(opciones.tope);

const PI = join(process.env.APPDATA ?? "", "npm", "node_modules", "@earendil-works", "pi-coding-agent", "dist", "bundle", "cli.js");
if (!existsSync(PI)) throw new Error("No encontré Pi 1.5.0 instalado con npm.");
const raizPi = join(PI, "..", "..", "..");
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };
registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
process.env.PI_CODING_AGENT_DIR ??= join(homedir(), ".organizacion-agentica", "agent");
process.env.PI_SKIP_VERSION_CHECK = "1";
process.argv[1] = PI;

const { medirForma } = await import("../../lib/subagentes.ts");
const { FORMAS } = await import("../../lib/medicion.ts");
const { vigilarUso } = await import("../../lib/cuentas/claude.ts");

let ultimo;
let avisar;
const dejar = vigilarUso((u) => {
	ultimo = u.cincoHoras;
	avisar?.();
});
const lecturaNueva = (ms = 75_000) => new Promise((r) => {
	const reloj = setTimeout(() => r(ultimo), ms);
	avisar = () => { clearTimeout(reloj); avisar = undefined; r(ultimo); };
});

const archivo = join(process.env.PI_CODING_AGENT_DIR, "mediciones-formas.json");
const registro = { fecha: new Date().toISOString(), tarea: opciones.tarea, trabajador: opciones.trabajador, experto: opciones.experto, esfuerzo: opciones.esfuerzo, tope, corridas: [] };
const guardar = () => {
	let todas = [];
	try { todas = JSON.parse(readFileSync(archivo, "utf8")); } catch {  }
	writeFileSync(archivo, JSON.stringify([...todas, registro], null, 2));
};

try {
	const inicial = await lecturaNueva(30_000);
	registro.usoCincoHoras = { antes: inicial };
	console.log(`Ventana de 5 horas al empezar: ${inicial ?? "sin lectura"}%. Tope: +${tope} puntos.`);
	for (let v = 1; v <= veces; v++) {
		for (const forma of formas) {
			const antes = v === 1 && forma === formas[0] ? inicial : await lecturaNueva();
			if (inicial !== undefined && antes !== undefined && antes - inicial >= tope) {
				registro.cortada = `la ventana de 5 horas subió ${antes - inicial} puntos (tope ${tope})`;
				console.log(`Cortada: ${registro.cortada}.`);
				break;
			}
			console.log(`Corrida ${v} · forma ${forma} (${FORMAS[forma]})…`);
			const c = await medirForma(forma, { trabajador: opciones.trabajador, experto: opciones.experto, esfuerzo: opciones.esfuerzo, tarea: opciones.tarea });
			registro.corridas.push(c);
			console.log(`  ${c.criterio.bien}/${c.criterio.de} errores corregidos · ${c.tokens} tokens · ${Math.round(c.segundos)} s · ${c.roles.map((r) => `${r.rol} ${r.tokens}`).join(", ")}${c.ok ? "" : " · con fallas"}`);
		}
		if (registro.cortada) break;
	}
	registro.usoCincoHoras.despues = await lecturaNueva();
	console.log(`Ventana de 5 horas al terminar: ${registro.usoCincoHoras.despues ?? "sin lectura"}%.`);
} finally {
	guardar();
	dejar();
	console.log(`Guardado en ${archivo}`);
}
process.exit(0);
