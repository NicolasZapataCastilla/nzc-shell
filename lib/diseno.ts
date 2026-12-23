import { readFileSync } from "node:fs";
import { escribirSeguro } from "./escribir.ts";
import { homedir } from "node:os";
import { join } from "node:path";

export type Diseno = { anchoExplorador?: number; anchoChat?: number; plegadas?: string[]; panelOculto?: boolean; recorridoVisto?: string[]; recorridoVersion?: number; configuracionHecha?: boolean; primerProyecto?: boolean; pestana?: string; altoAbajo?: number; pestanaAbajo?: string };

const ARCHIVO = join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "diseno-pantalla.json");

export function leerDiseno(): Diseno {
	try {
		const d = JSON.parse(readFileSync(ARCHIVO, "utf8")) as Diseno;
		return typeof d === "object" && d ? d : {};
	} catch {
		return {};
	}
}

export function guardarDiseno(d: Diseno): void {
	try {
		escribirSeguro(ARCHIVO, JSON.stringify({ ...leerDiseno(), ...d }, null, 2) + "\n");
	} catch {
	}
}
