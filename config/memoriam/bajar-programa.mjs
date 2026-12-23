import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const ESPERA_MS = 10 * 60 * 1000;

const huellaDe = (datos) => createHash("sha256").update(datos).digest("hex");

export function repositorioDeMemoriam(carpeta, git = "git") {
  const r = spawnSync(git, ["-C", carpeta, "remote", "get-url", "origin"], { encoding: "utf8", windowsHide: true });
  const m = r.status === 0 ? /github\.com[/:]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(r.stdout.trim()) : null;
  return m ? m[1] : undefined;
}

export async function bajarPrograma({ raiz = RAIZ, base = "https://github.com", git = "git", destino } = {}) {
  const memoriam = join(raiz, "memoriam");
  const falla = (mensaje) => ({ ok: false, mensaje });
  let ficha;
  try {
    ficha = JSON.parse(readFileSync(join(memoriam, "huella-del-motor.json"), "utf8"));
  } catch {
    return falla("No está memoriam/huella-del-motor.json");
  }
  const { version, archivo, sha256 } = ficha ?? {};
  if (typeof version !== "string" || typeof archivo !== "string" || !/^[0-9a-f]{64}$/.test(String(sha256)) || /[\\/]/.test(archivo)) {
    return falla("memoriam/huella-del-motor.json no se entiende");
  }
  const repositorio = repositorioDeMemoriam(memoriam, git);
  if (!repositorio) return falla("No se sabe de qué repositorio de GitHub viene Memoriam");
  const direccion = `${base}/${repositorio}/releases/download/v${encodeURIComponent(version)}/${encodeURIComponent(archivo)}`;
  let datos;
  try {
    const respuesta = await fetch(direccion, { redirect: "follow", signal: AbortSignal.timeout(ESPERA_MS) });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    datos = Buffer.from(await respuesta.arrayBuffer());
  } catch {
    return falla(`No se pudo bajar el programa de Memoriam ${version} (sin internet o sin la versión publicada)`);
  }
  const huella = huellaDe(datos);
  if (huella !== sha256) {
    return falla(`La huella del programa bajado no coincide (${huella}); no se usa`);
  }
  const dist = destino ?? join(memoriam, "dist");
  mkdirSync(dist, { recursive: true });
  const parcial = join(dist, `${archivo}.parcial`);
  try {
    writeFileSync(parcial, datos);
    renameSync(parcial, join(dist, archivo));
  } catch {
    try { unlinkSync(parcial); } catch {  }
    return falla(`No se pudo guardar el programa en ${dist}`);
  }
  return { ok: true, mensaje: `Bajado de GitHub: Memoriam ${version}, huella comprobada.` };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ok, mensaje } = await bajarPrograma();
  console.log(mensaje);
  process.exitCode = ok ? 0 : 1;
}
