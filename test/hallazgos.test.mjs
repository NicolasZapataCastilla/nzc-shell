import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextoDelEncargo, fotoDeLaRevision, gitNoTermino, proyectoCambiadoEnLaRevision, textoDeLaCarpetaTemporal, diferenciaEntre, encargoDeLaSegundaPasada, frenoDeLaPasada, graves, leerHallazgos, MAX_INTENTOS, MAX_PASADAS, pruebaObservable, resumenDeLaPasada, revisionNueva } from "../lib/hallazgos.ts";
import { arbolDe } from "../lib/recibo.ts";

const carpeta = () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-hallazgos-"));
	mkdirSync(join(c, "src"));
	writeFileSync(join(c, "src", "caja.ts"), "const a = 1;\nconst b = 2;\nexport const total = a + b + b;\n");
	return c;
};
const informe = (bloque) => `Verdict: fail\nLenses: Reliability.\n\n${bloque}\n\nRESULT\nstatus: done\nsummary: x\nfiles: src/caja.ts\nrisks: none\nnext: none`;

test("lee y revisa cada hallazgo: archivo, línea, gravedad, prueba y causa", () => {
	const c = carpeta();
	try {
		const l = leerHallazgos(informe([
			"FINDINGS",
			"- H1 | file: src/caja.ts | line: 3 | severity: grave | proof: `node --test` falla: esperaba 3, salió 5 | cause: suma b dos veces",
			"- H2 | file: src/no-existe.ts | line: 1 | severity: grave | proof: `npm test` falla | cause: x",
			"- H3 | file: src/caja.ts | line: 99 | severity: minor | proof: lectura | cause: y",
			"- H4 | file: src/caja.ts | line: 1 | severity: urgente | proof: | cause:",
			"- H5 | file: src/caja.ts | line: 2 | severity: grave | proof: creo que podría ser más claro | cause: estilo",
		].join("\n")), c);
		assert.equal(l.bloque, true);
		assert.equal(l.hallazgos.length, 5);
		assert.deepEqual(l.hallazgos[0].problemas, []);
		assert.equal(l.hallazgos[0].opinion, false);
		assert.deepEqual(l.hallazgos[1].problemas, ["file src/no-existe.ts does not exist"]);
		assert.deepEqual(l.hallazgos[2].problemas, ["line 99 is past the end of src/caja.ts"]);
		assert.deepEqual(l.hallazgos[3].problemas, ["severity must be grave or minor", "no proof", "no cause"]);
		assert.equal(l.hallazgos[4].opinion, true, "sin prueba observable es opinión");
		assert.deepEqual(graves(l).map((h) => h.id), ["H1"], "solo frena el grave bien armado y con prueba");
		const resumen = resumenDeLaPasada(l, graves(l));
		assert.match(resumen, /Malformed findings \(not counted\): H2 .*H3 .*H4/);
		assert.match(resumen, /opinions and do not block.*H5/);
		assert.match(resumen, /Code verdict: fail\..*H1 \(src\/caja\.ts:3\)/);
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("sin hallazgos aprueba; sin bloque no se puede certificar", () => {
	const c = carpeta();
	try {
		const ninguno = leerHallazgos(informe("FINDINGS\nnone"), c);
		assert.equal(ninguno.bloque, true);
		assert.deepEqual(graves(ninguno), []);
		assert.match(resumenDeLaPasada(ninguno, []), /Code verdict: pass/);
		const sinBloque = leerHallazgos("Verdict: pass. Todo bien.\n\nRESULT\nstatus: done", c);
		assert.equal(sinBloque.bloque, false);
		assert.match(resumenDeLaPasada(sinBloque, []), /Unverified: the verifier report has no FINDINGS block/);
		const soloMenor = leerHallazgos(informe("**FINDINGS**\n- H1 | file: src/caja.ts | line: 1 | severity: minor | proof: `npm run lint` avisa | cause: nombre corto"), c);
		assert.deepEqual(graves(soloMenor), [], "un hallazgo menor no frena");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("qué cuenta como prueba observable", () => {
	for (const p of ["`npm test` falla en cobro.test.ts", "node --test muestra 1 fallo", "el test de caja falla", "error: total esperaba 3", "la salida dice 5"]) assert.equal(pruebaObservable(p), true, p);
	for (const p of [
		'con el archivo abierto en dos pestañas, B guardó "Pan francés" y luego A guardó "Sal de mesa"; de las ventas nuevas solo quedó "Sal de mesa"',
		"a 1366x650 con 3 productos, clic real en Guardar venta: #message queda en top -239 y la captura no muestra ningún aviso",
		"con el reloj adelantado 24 h, la venta se guardó con fecha 2026-12-23 y Cierre siguió en 22/12/2026",
		"tras guardar ventas, el único control de Cierre es close-date y no hay ninguna función que anule ventas",
		"al pulsar Pagar aparece «Pedido enviado» sin haber elegido nada",
	]) assert.equal(pruebaObservable(p), true, p);
	for (const p of ["me parece confuso", "podría ser más claro", "no me gusta el nombre", "creo que 3 botones son demasiados", "quizá con 1000 ventas sea lento", "it might be slow with 500 rows", "se ve anticuado"]) assert.equal(pruebaObservable(p), false, p);
});

test("corrección acotada: pasadas, intentos, segunda pasada solo con lo corregido", () => {
	const r = revisionNueva();
	assert.equal(frenoDeLaPasada(r), undefined);
	assert.equal(encargoDeLaSegundaPasada(r), "", "la primera pasada no lleva lista");
	r.pasadas = 1;
	r.abiertos = [{ id: "H1", archivo: "src/caja.ts", linea: 3, gravedad: "grave", prueba: "x", causa: "suma b dos veces" }];
	assert.match(encargoDeLaSegundaPasada(r), /This is pass 2\. Check ONLY these fixed findings[\s\S]*- H1 \| file: src\/caja\.ts \| line: 3 \| cause: suma b dos veces/);
	r.intentos = MAX_INTENTOS;
	assert.match(frenoDeLaPasada(r), /correction attempts are used up.*person/);
	r.abiertos = [];
	r.intentos = 0;
	r.pasadas = MAX_PASADAS;
	assert.match(frenoDeLaPasada(r), /already had 3 review passes/);
});

test("presupuesto y archivos de los arreglos, medidos entre fotos de la carpeta", () => {
	const c = carpeta();
	const git = (...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.hooksPath=", ...a], { cwd: c, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
	try {
		git("init", "-q", "-b", "main");
		git("add", "-A");
		git("commit", "-q", "-m", "inicio");
		const primera = arbolDe(c);
		writeFileSync(join(c, "src", "caja.ts"), "const a = 1;\nconst b = 2;\nexport const total = a + b;\n");
		const arreglo = diferenciaEntre(c, primera, arbolDe(c));
		assert.deepEqual(arreglo, { archivos: ["src/caja.ts"], lineas: 2 });
		const r = { ...revisionNueva(), pasadas: 1, abiertos: [{ id: "H1" }], primera: { arbol: primera, archivos: ["src/caja.ts"], lineas: 10 } };
		assert.equal(frenoDeLaPasada(r, arreglo), undefined, "2 líneas, dentro de la mitad de 10, en el mismo archivo");
		assert.equal(frenoDeLaPasada(r, { archivos: ["src/caja.ts"], lineas: 200 }), undefined, "en un cambio chico hay al menos 200 líneas para corregir bien");
		assert.match(frenoDeLaPasada(r, { archivos: ["src/otro.ts"], lineas: 1 }), /outside the original change \(src\/otro\.ts\)/);
		assert.match(frenoDeLaPasada({ ...r, primera: { ...r.primera, lineas: 1000 } }, { archivos: ["src/caja.ts"], lineas: 501 }), /changed 501 lines, over the budget of 500/, "en uno grande, la mitad");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("el encargo al verificador apunta a la nota y al guardado base", () => {
	const t = contextoDelEncargo({ nota: ".memoriam/propositos/cobro/nota.md", base: "abc1234def5678" });
	assert.match(t, /Status note with the plan: \.memoriam\/propositos\/cobro\/nota\.md/);
	assert.match(t, /since commit abc1234 \(git diff abc1234\)/);
	assert.doesNotMatch(contextoDelEncargo({ base: "abc1234def5678" }), /Status note/, "sin nota no la nombra");
	assert.doesNotMatch(contextoDelEncargo({ nota: "n.md", base: "HEAD" }), /since commit/, "sin guardado base no lo inventa");
	assert.equal(contextoDelEncargo({}), "", "sin nada que decir no suma nada");
});

test("el resumen dice qué hacer con lo menor y lo que ya existía", () => {
	const c = carpeta();
	try {
		const menor = leerHallazgos(informe("FINDINGS\n- H1 | file: src/caja.ts | line: 1 | severity: minor | proof: `npm run lint` avisa | cause: nombre corto"), c);
		assert.match(resumenDeLaPasada(menor, graves(menor)), /Of the minor findings, those this change caused and the person would notice are corrected in the same round; list the rest/);
		const ninguno = leerHallazgos(informe("FINDINGS\nnone"), c);
		assert.doesNotMatch(resumenDeLaPasada(ninguno, []), /minor findings/i, "sin hallazgos menores no suma el renglón");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("el verificador sabe dónde comprobar y la revisión no vale si el proyecto cambió", () => {
	const t = textoDeLaCarpetaTemporal("C:/Temp/oa-verificador-x");
	assert.match(t, /Scratch folder for reproductions: C:\/Temp\/oa-verificador-x/);
	assert.match(t, /never write in the project/);
	assert.equal(proyectoCambiadoEnLaRevision("a".repeat(40), "a".repeat(40)), undefined, "lo mismo antes y después: vale");
	assert.equal(proyectoCambiadoEnLaRevision(undefined, "a".repeat(40)), undefined, "sin foto de antes no se juzga");
	assert.match(proyectoCambiadoEnLaRevision("a".repeat(40), "b".repeat(40)), /^\[ODD\] Unverified: the project files changed while the verifier worked/);
});

test("la foto de la revisión ve también el estado de Git: guardados, ramas, configuración, exclusiones y hooks", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	const git = (...args) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...args], { cwd: c, stdio: "ignore" });
	try {
		git("init", "-q", "-b", "main");
		writeFileSync(join(c, "a.txt"), "a\n");
		git("add", "-A");
		git("commit", "-qm", "inicio");
		const cambia = (que, hacer) => {
			const antes = fotoDeLaRevision(c);
			assert.ok(antes, "hay foto");
			hacer();
			assert.ok(proyectoCambiadoEnLaRevision(antes, fotoDeLaRevision(c)), `${que}: la revisión no vale`);
		};
		const igual = (que, hacer) => {
			const antes = fotoDeLaRevision(c);
			hacer();
			assert.equal(proyectoCambiadoEnLaRevision(antes, fotoDeLaRevision(c)), undefined, `${que}: la revisión vale`);
		};
		igual("sin cambios", () => {});
		igual("la nota de estado (.memoriam)", () => {
			mkdirSync(join(c, ".memoriam"), { recursive: true });
			writeFileSync(join(c, ".memoriam", "nota.md"), "x\n");
		});
		igual("un punto automático de nzc-shell (refs/puntos)", () => git("update-ref", "refs/puntos/auto/1", "HEAD"));
		cambia("un archivo del proyecto", () => writeFileSync(join(c, "a.txt"), "b\n"));
		mkdirSync(join(c, ".git", "hooks"), { recursive: true });
		mkdirSync(join(c, ".git", "info"), { recursive: true });
		cambia("un hook de Git", () => writeFileSync(join(c, ".git", "hooks", "pre-commit"), "#!/bin/sh\necho x\n"));
		cambia("la configuración de Git", () => git("config", "core.hooksPath", "otra"));
		cambia("un guardado", () => git("commit", "-q", "--allow-empty", "-m", "otro"));
		cambia("una rama nueva", () => git("branch", "otra"));
		cambia("cambiar de rama", () => git("checkout", "-q", "otra"));
		cambia("las exclusiones locales", () => writeFileSync(join(c, ".git", "info", "exclude"), "secreto.txt\n"));
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("la foto de la revisión ve el índice de Git y los atributos locales; leer no la cambia", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	const git = (...args) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...args], { cwd: c, stdio: "ignore" });
	try {
		git("init", "-q", "-b", "main");
		writeFileSync(join(c, "a.txt"), "a\n");
		git("add", "-A");
		git("commit", "-qm", "inicio");
		mkdirSync(join(c, ".git", "info"), { recursive: true });
		const foto = () => fotoDeLaRevision(c);
		let antes = foto();
		writeFileSync(join(c, "a.txt"), "a\n");
		git("status");
		git("diff");
		assert.equal(proyectoCambiadoEnLaRevision(antes, foto()), undefined, "reescribir un archivo igual y leer con git status o git diff: la revisión vale");
		antes = foto();
		writeFileSync(join(c, "a.txt"), "malo\n");
		git("add", "a.txt");
		writeFileSync(join(c, "a.txt"), "a\n");
		assert.ok(proyectoCambiadoEnLaRevision(antes, foto()), "un contenido solo en el índice: la revisión no vale");
		antes = foto();
		writeFileSync(join(c, ".git", "info", "attributes"), "*.txt filter=x\n");
		assert.ok(proyectoCambiadoEnLaRevision(antes, foto()), "los atributos locales: la revisión no vale");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("la foto de la revisión ve las operaciones a medias y los indicadores del índice", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	const git = (...args) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...args], { cwd: c, stdio: "ignore" });
	try {
		git("init", "-q", "-b", "main");
		writeFileSync(join(c, "a.txt"), "a\n");
		writeFileSync(join(c, "b.txt"), "b\n");
		git("add", "-A");
		git("commit", "-qm", "inicio");
		const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: c, encoding: "utf8" });
		const foto = () => fotoDeLaRevision(c);
		const cambia = (que, hacer) => {
			const antes = foto();
			hacer();
			assert.ok(proyectoCambiadoEnLaRevision(antes, foto()), `${que}: la revisión no vale`);
		};
		cambia("no cambió (--assume-unchanged)", () => git("update-index", "--assume-unchanged", "a.txt"));
		cambia("no mirar (--skip-worktree)", () => git("update-index", "--skip-worktree", "b.txt"));
		for (const archivo of ["MERGE_HEAD", "MERGE_MODE", "MERGE_MSG", "SQUASH_MSG", "CHERRY_PICK_HEAD", "REVERT_HEAD"]) {
			cambia(archivo, () => writeFileSync(join(c, ".git", archivo), head));
		}
		for (const carpeta of ["rebase-merge", "rebase-apply", "sequencer", "rr-cache"]) {
			cambia(`la carpeta ${carpeta}`, () => mkdirSync(join(c, ".git", carpeta)));
			cambia(`un archivo en ${carpeta}`, () => writeFileSync(join(c, ".git", carpeta, "todo"), "pick x\n"));
			cambia(`cambiar ese archivo de ${carpeta}`, () => writeFileSync(join(c, ".git", carpeta, "todo"), "pick y\n"));
		}
		for (const archivo of [join("info", "grafts"), "shallow", join("objects", "info", "alternates"), join("info", "sparse-checkout")]) {
			mkdirSync(join(c, ".git", archivo, ".."), { recursive: true });
			cambia(archivo, () => writeFileSync(join(c, ".git", archivo), `${head.trim()}\n`));
		}
		borrar(join(c, ".git", "objects", "info", "alternates"));
		const antes = foto();
		git("status");
		git("diff");
		assert.equal(proyectoCambiadoEnLaRevision(antes, foto()), undefined, "leer con git status o git diff: la revisión vale");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("si Git no termina de leer, la revisión no vale aunque las dos fotos coincidan", () => {
	const sinLeer = `${"a".repeat(40)} sin-leer:ls-files --stage`;
	assert.match(proyectoCambiadoEnLaRevision(sinLeer, sinLeer) ?? "", /^\[ODD\] Unverified: Git could not be read/, "la marca antes y después: no vale");
	assert.match(proyectoCambiadoEnLaRevision(`${"a".repeat(40)} ${"b".repeat(40)}`, sinLeer) ?? "", /^\[ODD\] Unverified: Git could not be read/, "la marca solo después: no vale");
	assert.match(proyectoCambiadoEnLaRevision(sinLeer, sinLeer), /ls-files --stage/, "el aviso dice qué no se leyó");
	const errorDe = (correr) => {
		try {
			correr();
		} catch (e) {
			return e;
		}
		assert.fail("debía fallar");
	};
	const node = (codigo, opciones = {}) => () => execFileSync(process.execPath, ["-e", codigo], { stdio: ["ignore", "pipe", "ignore"], ...opciones });
	assert.equal(gitNoTermino(errorDe(node("process.exit(1)"))), false, "terminó con error: es una respuesta");
	assert.equal(gitNoTermino(errorDe(node("setTimeout(() => {}, 5000)", { timeout: 200 }))), true, "tiempo límite");
	assert.equal(gitNoTermino(errorDe(node("console.log('x'.repeat(100000))", { maxBuffer: 10 }))), true, "tope de salida");
	assert.equal(gitNoTermino(errorDe(() => execFileSync("nzc-no-existe", [], { stdio: "ignore" }))), true, "no arrancó");
});

test("si el árbol del proyecto no se puede leer en una carpeta con Git, la revisión no vale", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	const git = (...args) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...args], { cwd: c, stdio: "ignore" });
	try {
		git("init", "-q", "-b", "main");
		writeFileSync(join(c, "a.txt"), "a\n");
		git("add", "-A");
		git("commit", "-qm", "inicio");
		writeFileSync(join(c, ".gitattributes"), "* filter=roto\n");
		git("config", "filter.roto.clean", "false");
		git("config", "filter.roto.required", "true");
		assert.equal(arbolDe(c), undefined, "el árbol no se pudo leer");
		const antes = fotoDeLaRevision(c);
		assert.match(antes ?? "", /sin-leer:/, "la foto lo marca en vez de quedar como sin Git");
		assert.match(proyectoCambiadoEnLaRevision(antes, antes) ?? "", /^\[ODD\] Unverified: Git could not be read/, "la revisión no vale");
		assert.match(proyectoCambiadoEnLaRevision(antes, antes) ?? "", /working tree/, "el aviso dice qué no se leyó");
		const sinGit = mkdtempSync(join(tmpdir(), "nzc-foto-sin-git-"));
		try {
			assert.equal(fotoDeLaRevision(sinGit), undefined, "sin Git no hay foto");
		} finally {
			borrar(sinGit, { carpeta: true });
		}
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("una llamada a Git que termina con error no marca la foto: HEAD en un guardado suelto", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	const git = (...args) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...args], { cwd: c, stdio: "ignore" });
	try {
		git("init", "-q", "-b", "main");
		writeFileSync(join(c, "a.txt"), "a\n");
		git("add", "-A");
		git("commit", "-qm", "inicio");
		git("checkout", "-q", "--detach");
		const antes = fotoDeLaRevision(c);
		assert.doesNotMatch(antes ?? "", /sin-leer:/, "symbolic-ref sale con 1 y no es una lectura fallida");
		assert.equal(proyectoCambiadoEnLaRevision(antes, fotoDeLaRevision(c)), undefined, "sin cambios: la revisión vale");
	} finally {
		borrar(c, { carpeta: true });
	}
});
