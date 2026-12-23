import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { direccionDe, leerArgumentos, mirar } from "../config/navegador/mirar.mjs";
import { chromeDelEquipo } from "../lib/chrome.ts";
import { COMO_MIRAR, COMO_MIRAR_CORTO, tienePantalla } from "../lib/mirar.ts";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const PAGINA = `<!doctype html><meta charset="utf-8"><title>Tienda</title>
<label>Nombre <input id="nombre"></label>
<select aria-label="Medio"><option value="">Elige</option><option value="y">Tarjeta</option></select>
<button id="guardar">Guardar</button><ul id="lista"></ul>
<script>
const pinta = () => { lista.innerHTML = (JSON.parse(localStorage.lista ?? "[]")).map((x) => "<li>" + x + "</li>").join(""); };
guardar.onclick = () => { localStorage.lista = JSON.stringify([...JSON.parse(localStorage.lista ?? "[]"), nombre.value + " con " + document.querySelector("select").value]); pinta(); };
pinta();
</script>`;

const enCarpeta = async (hacer) => {
	const dir = mkdtempSync(join(tmpdir(), "mirar "));
	try {
		return await hacer(dir);
	} finally {
		borrarCarpeta(dir, { reintentos: 5, espera: 200 });
	}
};
const sinChrome = chromeDelEquipo() || process.env.NZC_CHROME ? false : "sin Chrome en este equipo";

test("lee la página, los pasos y los tamaños en cualquier orden", () => {
	assert.deepEqual(leerArgumentos(["--tamano", "390x844", "a.html", "pasos.mjs", "--salida", "fotos"]), { pagina: "a.html", pasos: "pasos.mjs", tamanos: [{ ancho: 390, alto: 844 }], salida: "fotos" });
	assert.equal(leerArgumentos(["a.html"]).tamanos.length, 2);
	assert.equal(leerArgumentos(["a.html", "--tamano", "grande"]).tamanos.length, 0);
	assert.match(direccionDe("Tienda Rosita.html"), /^file:.*Tienda%20Rosita\.html$/);
	assert.equal(direccionDe("http://localhost:3000"), "http://localhost:3000");
});

test("sin pasos dice qué se sale, qué falla y qué pide a internet, con una foto por tamaño", { skip: sinChrome }, () =>
	enCarpeta(async (dir) => {
		const pagina = join(dir, "mala.html");
		writeFileSync(pagina, `<!doctype html><meta charset="utf-8"><div id="ancha" style="width:900px">x</div><button></button><img src="https://ejemplo.invalid/a.png" alt="a"><script>noExiste()</script>`);
		const dicho = [];
		const fallas = await mirar({ pagina, tamanos: [{ ancho: 390, alto: 844 }], salida: join(dir, "fotos") }, (t) => dicho.push(t));
		const todo = dicho.join("\n");
		assert.equal(fallas, 2);
		assert.match(todo, /se desliza de lado \d+ px: div#ancha/);
		assert.match(todo, /1 controles sin nombre/);
		assert.match(todo, /noExiste is not defined/);
		assert.match(todo, /pide algo a internet: https:\/\/ejemplo\.invalid/);
		assert.ok(existsSync(join(dir, "fotos", "mala_390x844.png")));
	}));

test("con pasos la usa como una persona: escribe, elige, hace clic y lo guardado sigue al recargar", { skip: sinChrome }, () =>
	enCarpeta(async (dir) => {
		const pagina = join(dir, "tienda.html");
		const pasos = join(dir, "pasos.mjs");
		writeFileSync(pagina, PAGINA);
		writeFileSync(pasos, `export default async ({ escribir, clic, ver, recargar, texto, comprobar, foto }) => {
			await escribir("Nombre", "Ana");
			await escribir("Medio", "Tarjeta");
			await clic("Guardar");
			await ver("Ana con y");
			await recargar();
			comprobar("sigue al recargar", (await texto("#lista")) === "Ana con y", await texto("#lista"));
			await foto("al final");
		};`);
		const dicho = [];
		assert.equal(await mirar({ pagina, pasos, tamanos: [{ ancho: 1366, alto: 650 }], salida: join(dir, "fotos") }, (t) => dicho.push(t)), 0, dicho.join("\n"));
		assert.ok(existsSync(join(dir, "fotos", "al_final.png")));
		writeFileSync(join(dir, "otros.mjs"), `export default async ({ clic }) => { await clic("No está"); };`);
		dicho.length = 0;
		assert.equal(await mirar({ pagina, pasos: join(dir, "otros.mjs"), tamanos: [{ ancho: 1366, alto: 650 }], salida: join(dir, "fotos") }, (t) => dicho.push(t)), 1);
		assert.match(dicho.join("\n"), /se detuvo: No encontré «No está» a la vista/);
		writeFileSync(pagina, PAGINA.replace('<option value="y">', '<option value="y" disabled>'));
		writeFileSync(join(dir, "apagada.mjs"), `export default async ({ escribir }) => { await escribir("Medio", "Tarjeta"); };`);
		dicho.length = 0;
		assert.equal(await mirar({ pagina, pasos: join(dir, "apagada.mjs"), tamanos: [{ ancho: 1366, alto: 650 }], salida: join(dir, "fotos") }, (t) => dicho.push(t)), 1);
		assert.match(dicho.join("\n"), /está apagada/, "lo que una persona no puede elegir tampoco se elige aquí");
	}));

test("escribe en campos de fecha y hora, y avisa si el valor no sirve", { skip: sinChrome }, () =>
	enCarpeta(async (dir) => {
		const pagina = join(dir, "agenda.html");
		const pasos = join(dir, "pasos.mjs");
		writeFileSync(pagina, `<!doctype html><meta charset="utf-8"><title>Agenda</title><label>Día <input type="date" id="dia"></label><label>Hora <input type="time" id="hora"></label><p id="dicho"></p><script>hora.oninput = () => { dicho.textContent = dia.value + " a las " + hora.value; };</script><label>Volumen <input type="range" id="volumen" min="0" max="100" value="10"></label><p id="cambios"></p><script>volumen.oninput = () => { cambios.textContent += " v" + volumen.value; };</script>`);
		writeFileSync(pasos, `export default async ({ escribir, ver, texto, comprobar }) => { await escribir("Día", "2026-12-24"); await escribir("Hora", "10:30"); await ver("2026-12-24 a las 10:30"); await escribir("Volumen", "80"); comprobar("un solo valor", (await texto("#cambios")) === "v80");  await escribir("Hora", "temprano"); };`);
		const dicho = [];
		assert.equal(await mirar({ pagina, pasos, tamanos: [{ ancho: 1366, alto: 650 }], salida: join(dir, "fotos") }, (t) => dicho.push(t)), 1);
		assert.match(dicho.join("\n"), /se detuvo: .*Ese campo no acepta «temprano»: una fecha va como/);
	}));

test("la ayuda va completa al ayudante que toca una pantalla y corta a la conversación", () => {
	assert.ok(tienePantalla("Build index.html"));
	assert.ok(tienePantalla("la página de pedidos"));
	assert.ok(!tienePantalla("Write menu.md with a menu for 35 people."));
	assert.match(COMO_MIRAR, /node ".*config\/navegador\/mirar\.mjs" <page\.html/);
	assert.match(COMO_MIRAR_CORTO, /mirar\.mjs"/);
	assert.ok(COMO_MIRAR_CORTO.length < 260);
});
