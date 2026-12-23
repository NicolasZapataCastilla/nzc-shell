import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { cambiosDeDiferencia, cambiosDeLaCarpeta, clasificar, informeDeRiesgo, nivelDeArchivo } from "../lib/riesgo.ts";

const nivel = (ruta, agregado = "") => nivelDeArchivo({ ruta, agregado }).nivel;

test("textos y documentación son casi nada; estilo, recursos y pruebas, molesto", () => {
	assert.equal(nivel("README.md"), "casi nada");
	assert.equal(nivel("docs/assets/flujo.svg"), "casi nada");
	assert.equal(nivel("CHANGELOG"), "casi nada");
	assert.equal(nivel("src/estilos/base.css"), "molesto");
	assert.equal(nivel("test/venta.test.mjs"), "molesto");
	assert.equal(nivel("assets/logo.png"), "molesto");
});

test("el código común es caro", () => {
	assert.equal(nivel("src/ventas/carrito.ts", "export const total = (a, b) => a + b;"), "caro");
});

test("por la ruta: seguridad, pagos, migraciones, secretos y entrega son irreversibles", () => {
	for (const ruta of ["src/auth/sesion.ts", "lib/guardia.ts", "src/pagos/cobro.ts", "db/migrations/001_ventas.sql", ".env.example", ".github/workflows/ci.yml", "package.json", "config/git-hooks/pre-commit", "instalar.ps1"]) {
		assert.equal(nivel(ruta), "irreversible", ruta);
	}
});

test("por lo que se agregó: cifrado, pasarelas, borrado de datos y concurrencia son irreversibles", () => {
	assert.equal(nivel("src/usuarios.ts", "const h = await bcrypt.hash(clave, 10);"), "irreversible");
	assert.equal(nivel("src/caja.ts", "import Stripe from 'stripe';"), "irreversible");
	assert.equal(nivel("src/ventas.ts", "await db.query('DELETE FROM ventas WHERE id = $1')"), "irreversible");
	assert.equal(nivel("src/stock.ts", "SELECT cantidad FROM productos WHERE id = $1 FOR UPDATE"), "irreversible");
	assert.match(nivelDeArchivo({ ruta: "src/stock.ts", agregado: "await db.transaction(async (t) => {})" }).motivo, /concurrencia/);
});

test("la base de datos del propio navegador no es concurrencia de un servidor", () => {
	assert.equal(nivel("Tienda.html", "const p = indexedDB.open('tienda');\nconst t = db.transaction(tiendas, modo);"), "caro");
	assert.equal(nivel("src/guardar.js", 'const t = db.transaction(["ventas"], "readwrite");'), "caro");
	assert.equal(nivel("src/mixto.js", 'const p = indexedDB.open("x");\nawait db.transaction(async (t) => {})'), "irreversible", "una mención de IndexedDB no tapa una transacción del servidor");
	assert.equal(nivel("src/nivel.ts", 'await manager.transaction("READ COMMITTED", async (m) => {})'), "irreversible");
	assert.equal(nivel("src/otro.js", "db.transaction(tiendas, modo);"), "irreversible");
	assert.equal(nivel("pruebas/probar.mjs", "db.transaction(async () => {})"), "molesto");
});

test("el nivel del cambio es el más alto de sus archivos y el informe dice qué pide la matriz", () => {
	const c = clasificar([{ ruta: "README.md", agregado: "" }, { ruta: "src/a.ts", agregado: "x" }, { ruta: "src/pagos/cobro.ts", agregado: "" }]);
	assert.equal(c.nivel, "irreversible");
	const texto = informeDeRiesgo(c);
	assert.match(texto, /cuatro lentes/);
	assert.match(texto, /src\/pagos\/cobro\.ts \(pagos/);
	assert.equal(clasificar([]).nivel, "casi nada");
});

test("lee las líneas agregadas de una diferencia de Git", () => {
	const dif = ["diff --git a/src/a.ts b/src/a.ts", "--- a/src/a.ts", "+++ b/src/a.ts", "@@ -1 +1,2 @@", "-viejo", "+nuevo", "+otro"].join("\n");
	assert.deepEqual(cambiosDeDiferencia(dif), [{ ruta: "src/a.ts", agregado: "nuevo\notro" }]);
});

test("en una carpeta real cuenta lo modificado y lo nuevo sin seguir", () => {
	const dir = mkdtempSync(join(tmpdir(), "riesgo-"));
	try {
		const git = (...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.hooksPath=", ...a], { cwd: dir });
		git("init", "-q", "-b", "main");
		writeFileSync(join(dir, "LEEME.md"), "hola\n");
		git("add", "-A");
		git("commit", "-q", "-m", "inicio");
		writeFileSync(join(dir, "LEEME.md"), "hola de nuevo\n");
		mkdirSync(join(dir, "src"));
		writeFileSync(join(dir, "src", "ventas.ts"), "export const v = 1;\n");
		const c = clasificar(cambiosDeLaCarpeta(dir));
		assert.equal(c.nivel, "caro");
		assert.deepEqual(c.motivos.map((m) => m.archivo).sort(), ["LEEME.md", "src/ventas.ts"]);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("pasar datos guardados a otro formato es irreversible, aunque no haya carpeta de migraciones", () => {
	assert.equal(nivel("src/migracion.js"), "irreversible", "por el nombre del archivo");
	assert.equal(nivel("src/migration.ts"), "irreversible");
	assert.equal(nivel("lib/migrar-datos.ts"), "irreversible");
	assert.equal(nivel("src/tareas.js", "export function migrar(lista) {"), "irreversible", "por lo que se agregó");
	assert.equal(nivel("src/datos.ts", "const nuevo = migrateLegacy(viejo);"), "irreversible");
	assert.match(nivelDeArchivo({ ruta: "src/tareas.js", agregado: "export function migrar(lista) {" }).motivo, /datos guardados o migraciones/);
	assert.equal(nivel("src/emigrantes.ts", "const total = emigrantes.length;"), "caro", "una palabra que solo contiene migra no cuenta");
	assert.equal(nivel("src/tareas.js", "// la migración se hace aparte"), "caro", "nombrarla en un comentario no cuenta");
});

test("el registro del trabajo (.memoriam) no sube el nivel: es casi nada, aunque su nombre o su contenido parezcan de riesgo", () => {
	assert.equal(nivel(".memoriam/propositos/caja/proposito.json", '{"nombre":"Caja"}'), "casi nada", "la ficha que guarda nzc-shell al asociar");
	assert.equal(nivel(".memoriam/propositos/pagos/proposito.json", '{"nombre":"Cobro con Stripe"}'), "casi nada", "un propósito de pagos no vuelve irreversible todo el trabajo");
	assert.equal(nivel(".memoriam/propositos/caja/nota.md"), "casi nada");
	assert.equal(nivel(".memoriam\\propositos\\caja\\proposito.json"), "casi nada", "también con barras de Windows");
	assert.equal(nivel("src/.memoriam/x.ts"), "caro");
	assert.equal(nivel("src/memoriam.ts"), "caro");
	assert.equal(nivel(".memoriam.ts"), "caro");
	assert.equal(clasificar([{ ruta: ".memoriam/propositos/caja/proposito.json", agregado: "{}" }, { ruta: "src/caja.ts", agregado: "x" }]).nivel, "caro", "el código de la aplicación sigue contando");
});

test("un comando nuevo en package.json no es una entrega; una dependencia, la versión o algo que corre al instalar sí", () => {
	assert.equal(nivel("package.json", '\t\t"reporte": "node src/reporte.js",'), "caro");
	for (const linea of ['"zod": "^4.1.0"', '"express": "latest"', '"version": "1.2.0"', '"postinstall": "node x.js"', '"prepare": "husky"', '"pieza": "github:alguien/pieza"', '"x": "file:../x"', '"devDependencies": {'])
		assert.equal(nivel("package.json", linea), "irreversible", linea);
	assert.equal(nivel("package.json", ""), "irreversible", "lo que solo se quitó no se da por leve");
	assert.equal(nivel("package-lock.json", '"reporte": "x"'), "irreversible");
});

test("lo que npm corre al empaquetar o publicar pide la revisión completa", () => {
	for (const paso of ["prepack", "postpack", "prepare", "postpublish", "preversion"]) assert.equal(nivel("package.json", `\t\t"${paso}": "node a.js",`), "irreversible", paso);
});
