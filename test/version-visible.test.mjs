import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { textoDeVersion } from "../lib/version.ts";

const paquete = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const pi = JSON.parse(readFileSync(new URL("../config/instalacion/candados/pi/package.json", import.meta.url), "utf8")).dependencies["@earendil-works/pi-coding-agent"];

test("la versión de nzc-shell y la de Pi se leen para mostrarlas en /ayuda → Ayuda", () => {
	assert.equal(textoDeVersion(), `nzc-shell ${paquete.version} · Pi ${pi}`);
	const ajustes = readFileSync(new URL("../extensions/ajustes.ts", import.meta.url), "utf8");
	assert.match(ajustes, /nombre: "Versión", estado: \(\) => textoDeVersion\(\)/);
});
