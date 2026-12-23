import test from "node:test";
import assert from "node:assert/strict";
import { empezarALeerUso, vigilarUso } from "../lib/cuentas/claude.ts";

test("al conectar Claude con la sesión ya abierta, el consumo empieza a leerse sin esperar un mensaje", () => {
	delete process.env.OA_USO_SIMULADO;
	let empezadas = 0;
	let detenidas = 0;
	const lector = () => {
		empezadas++;
		return () => detenidas++;
	};
	empezarALeerUso(lector);
	assert.equal(empezadas, 0, "sin nadie que mire la barra no se lee");
	const dejar = vigilarUso(() => {}, false);
	assert.equal(empezadas, 0, "la sesión abrió sin Claude conectado: todavía no se lee");
	empezarALeerUso(lector);
	assert.equal(empezadas, 1);
	empezarALeerUso(lector);
	assert.equal(empezadas, 1, "una sola lectura cada minuto, aunque se conecte dos veces");
	dejar();
	assert.equal(detenidas, 1, "al cerrar la sesión la lectura se detiene");
});
