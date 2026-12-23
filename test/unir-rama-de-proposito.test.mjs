import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };

test("en una pestaña sin proyecto asociado, Unir a main de la rama de un propósito sin pedido no la une", { skip: !PI && "Pi no está instalado" }, async () => {
	const casa = realpathSync.native(mkdtempSync(join(tmpdir(), "nzc-unir-libre-")));
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	Object.assign(process.env, { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" });
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const { borrar } = await import("../lib/borrar.ts");
	try {
		const { darDeAltaEnSitio } = await import("../lib/alta-en-sitio.ts");
		const P = await import("../lib/proyectos.ts");
		const dir = join(casa, "Trabajo");
		mkdirSync(dir);
		await darDeAltaEnSitio(dir);
		const c = P.listarProyectos()[0];
		const p = P.crearProposito(c, "Semana 4").proposito;
		const r = await P.abrirRama(dir, p);
		mkdirSync(join(r.carpeta, "Semana 4"), { recursive: true });
		writeFileSync(join(r.carpeta, "Semana 4", "plan.md"), "# Semana 4\n\n1. Despejar la mesa.\n");
		await P.guardarRama(dir, r.carpeta, r.rama, "Semana 4: plan de la semana");

		const { default: tablero } = await import("../extensions/tablero.ts");
		const { acciones } = await import("../lib/acciones.ts");
		const al = new Map();
		tablero({ on: (evento, f) => al.set(evento, f), registerTool: () => {}, registerCommand: () => {}, registerShortcut: () => {}, appendEntry: () => {}, setSessionName: () => {}, sendUserMessage: () => {} });
		const avisos = [];
		const ctx = {
			mode: "tui",
			cwd: dir,
			isIdle: () => true,
			ui: { notify: (texto) => avisos.push(texto) },
			sessionManager: { getEntries: () => [{ type: "custom", customType: "oa-proposito", data: { proyecto: "", proposito: "" } }], getSessionName: () => "" },
		};
		al.get("session_start")({}, ctx);

		const atendida = await acciones().unirRamaDeProposito(r.rama);
		assert.equal(atendida, true, "la reconoce como la rama de un propósito: no se une suelta");
		assert.match(avisos.join("\n"), /pide la unión/, "explica que se une cuando su pestaña lo pide");

		assert.equal(acciones().propositoAbiertoDeRama("mejora-suelta"), undefined, "una rama sin propósito no tiene qué cerrar");
		assert.equal(acciones().propositoAbiertoDeRama(r.rama), "Semana 4");
		assert.equal(acciones().cerrarPropositoDescartado(r.rama), true);
		const cerrado = P.listarPropositos(c).find((x) => x.id === p.id);
		assert.equal(cerrado.estado, "culminado");
		assert.match(cerrado.resultado, /^Descartado/);
		assert.equal(acciones().propositoAbiertoDeRama(r.rama), undefined, "ya no queda abierto");
	} finally {
		borrar(casa, { carpeta: true });
	}
});
