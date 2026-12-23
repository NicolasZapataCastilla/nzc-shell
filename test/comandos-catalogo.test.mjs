import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { avisoDeComandos, CATALOGO, PI_REVISADO, sinClasificar, VISIBLES } from "../lib/comandos-catalogo.ts";

test("todo comando que registra este paquete tiene destino en la lista", () => {
  const carpeta = join(import.meta.dirname, "..", "extensions");
  const registrados = readdirSync(carpeta).filter((n) => n.endsWith(".ts"))
    .flatMap((n) => [...readFileSync(join(carpeta, n), "utf8").matchAll(/registerCommand\("([^"]+)"/g)].map((m) => m[1]));
  assert.ok(registrados.length >= 12);
  assert.deepEqual(sinClasificar(registrados), []);
});

test("solo /ayuda, /btw y /mcps son visibles al escribir \"/\"", () => {
  assert.deepEqual([...VISIBLES].sort(), ["ayuda", "btw", "mcps"]);
});

test("/mcp de Pi queda oculto: lo reemplaza /mcps, que no puede usar su nombre", () => {
  assert.equal(CATALOGO.mcp.destino, "oculto");
  assert.match(CATALOGO.mcp.donde, /\/mcps/);
});

test("aviso: comandos nuevos sin lugar y cambio de versión de Pi; nada si todo está en la lista", () => {
  assert.equal(avisoDeComandos([], PI_REVISADO), undefined);
  const uno = avisoDeComandos(sinClasificar(["ayuda", "nuevo-de-un-paquete"]), PI_REVISADO);
  assert.match(uno, /Hay un comando nuevo sin lugar en nzc-shell: \/nuevo-de-un-paquete\. Queda oculto hasta decidir si va visible, en un botón, en \/ayuda u oculto\./);
  const dos = avisoDeComandos(["a", "b"], "1.6.0");
  assert.match(dos, /Hay 2 comandos nuevos sin lugar en nzc-shell: \/a, \/b\. Quedan ocultos/);
  assert.match(dos, /Pi cambió de versión \(1\.5\.0 → 1\.6\.0\): revisa si trae comandos nuevos\./);
  assert.match(dos, /\(Lista: lib\/comandos-catalogo\.ts\.\)/);
});

test("los comandos que hoy informa Pi a las extensiones están todos en la lista", () => {
  const hoy = ["ayuda", "btw", "nombrar", "compactar", "historial", "contexto", "guardar", "punto-acciones", "rama-acciones", "activar-git", "deshacer", "proyecto", "websearch", "search", "llama", "mcp"];
  assert.deepEqual(sinClasificar(hoy), []);
  for (const n of hoy) assert.ok(CATALOGO[n].donde.length > 0);
});
