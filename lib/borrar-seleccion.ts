import type { Component, TUI } from "@earendil-works/pi-tui";

type Punto = { row: number; col: number; scrollView?: unknown; boundary?: boolean };
type Rect = { x: number; y: number; width: number; height: number };
type Caja = { component: unknown; rect: Rect; children: Caja[] };
type PantallaInterna = TUI & {
	getSelectionBounds?: () => { start: Punto; end: Punto } | undefined;
	clearTextSelection?: () => void;
	currentLayout?: { root: Caja };
};
type Posicion = { line: number; col: number };
type CuadroInterno = Component & {
	handleMouse?: (evento: object) => unknown;
	getCursor(): Posicion;
	getText(): string;
	pushUndoSnapshot?: () => void;
	setCursorCol?: (col: number) => void;
	state?: { lines: string[]; cursorLine: number; cursorCol: number };
	onChange?: (texto: string) => void;
	renderedVisibleLineCount?: number;
	lastAction?: unknown;
};

function buscarCaja(caja: Caja, componente: unknown): Caja | undefined {
	const hijos = (caja.component as { children?: unknown[] } | undefined)?.children;
	if (caja.component === componente || (Array.isArray(hijos) && hijos[0] === componente)) return caja;
	for (const hija of caja.children ?? []) {
		const encontrada = buscarCaja(hija, componente);
		if (encontrada) return encontrada;
	}
	return undefined;
}

function tramoSeleccionado(tui: TUI, cuadro: Component): [Posicion, Posicion] | undefined {
	const p = tui as PantallaInterna;
	const c = cuadro as CuadroInterno;
	const sel = p.getSelectionBounds?.();
	if (!sel || sel.start.scrollView || !c.state || !c.handleMouse) return undefined;
	const caja = p.currentLayout && buscarCaja(p.currentLayout.root, cuadro);
	const visibles = c.renderedVisibleLineCount ?? 0;
	if (!caja || visibles <= 0) return undefined;
	const primera = caja.rect.y + 1;
	const ultima = caja.rect.y + visibles;
	if (sel.end.row < primera || sel.start.row > ultima) return undefined;

	const ubicar = (fila: number, col: number): Posicion => {
		c.handleMouse!({
			type: "click", button: "left", clickCount: 1,
			x: col - caja.rect.x, y: fila - caja.rect.y, width: caja.rect.width, height: caja.rect.height,
			screenX: col, screenY: fila,
		});
		return c.getCursor();
	};
	const derecha = caja.rect.x + caja.rect.width - 1;
	const inicio = sel.start.row < primera ? ubicar(primera, caja.rect.x) : ubicar(sel.start.row, sel.start.col);
	let fin: Posicion;
	if (sel.end.row > ultima) fin = ubicar(ultima, derecha);
	else fin = ubicar(sel.end.row, sel.end.col);
	if (!(sel.end.row <= ultima && sel.end.boundary)) {
		const linea = c.state.lines[fin.line] ?? "";
		if (fin.col < linea.length) {
			const letra = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(linea.slice(fin.col))][0];
			fin = { line: fin.line, col: fin.col + (letra?.segment.length ?? 1) };
		}
	}
	const antes = (a: Posicion, b: Posicion) => a.line < b.line || (a.line === b.line && a.col <= b.col);
	return antes(inicio, fin) ? [inicio, fin] : [fin, inicio];
}

export function borrarSeleccionDelCuadro(tui: TUI, cuadro: Component): boolean {
	const c = cuadro as CuadroInterno;
	if (!c.pushUndoSnapshot || !c.setCursorCol) return false;
	const cursorAntes = c.state ? { ...c.getCursor() } : undefined;
	const tramo = tramoSeleccionado(tui, cuadro);
	if (!tramo || !c.state) {
		if (cursorAntes && c.state && tramo === undefined) {
			c.state.cursorLine = cursorAntes.line;
			c.setCursorCol(cursorAntes.col);
		}
		return false;
	}
	const [a, b] = tramo;
	const p = tui as PantallaInterna;
	if (a.line === b.line && a.col === b.col) {
		p.clearTextSelection?.();
		tui.requestRender();
		return false;
	}
	c.pushUndoSnapshot();
	const lineas = c.state.lines;
	const unida = (lineas[a.line] ?? "").slice(0, a.col) + (lineas[b.line] ?? "").slice(b.col);
	lineas.splice(a.line, b.line - a.line + 1, unida);
	c.state.cursorLine = a.line;
	c.setCursorCol(a.col);
	c.lastAction = null;
	c.onChange?.(c.getText());
	p.clearTextSelection?.();
	tui.requestRender();
	return true;
}
