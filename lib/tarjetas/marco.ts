import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";

export const CARD_TONE = {
	INFO: "info",
	SUCCESS: "success",
	WARNING: "warning",
	ERROR: "error",
} as const;

export type CardTone = (typeof CARD_TONE)[keyof typeof CARD_TONE];

export interface Card {
	title: string;
	subtitle?: string;
	body: string[];
	tone: CardTone;
	glyph?: string;
}

export interface CardTheme {
	fg(color: string, text: string): string;
	bg?(color: string, text: string): string;
}

export const CARD_STYLE = {
	NEON: "neon",
	FLOAT: "float",
} as const;

export type CardStyle = (typeof CARD_STYLE)[keyof typeof CARD_STYLE];

const CARD_STYLE_SLOT = Symbol.for("organizacion-agentica.estilo-tarjeta");
const styleState = globalThis as typeof globalThis & { [CARD_STYLE_SLOT]?: unknown };

export function cardStyle(): CardStyle {
	return styleState[CARD_STYLE_SLOT] === CARD_STYLE.FLOAT ? CARD_STYLE.FLOAT : CARD_STYLE.NEON;
}

export function setCardStyle(style: CardStyle): void {
	styleState[CARD_STYLE_SLOT] = style;
}

export interface CardRenderOptions {
	expanded: boolean;
	previewRows?: number;
}

export const CARD_GLYPH = "✿";
const FRAME_ROLE: Record<CardTone, string> = {
	[CARD_TONE.INFO]: "border",
	[CARD_TONE.SUCCESS]: "border",
	[CARD_TONE.WARNING]: "mdLink",
	[CARD_TONE.ERROR]: "error",
};
const TITLE_ROLE: Record<CardTone, string> = {
	[CARD_TONE.INFO]: "accent",
	[CARD_TONE.SUCCESS]: "accent",
	[CARD_TONE.WARNING]: "mdLink",
	[CARD_TONE.ERROR]: "error",
};
const HINT_ROLE = "dim";
const SUBTITLE_ROLE = "muted";
const SEPARATOR = "·";
const FRAME_COLUMNS = 4;

interface CardChrome {
	topLeft: string;
	topLead: string;
	topRight: string;
	rule: string;
	side: string;
	rail: string;
	bottomLeft: string;
	bottomRight: string;
}

const OUTLINE_CHROME: CardChrome = { topLeft: "╭", topLead: "─ ", topRight: "╮", rule: "─", side: "│", rail: "│", bottomLeft: "╰", bottomRight: "╯" };
const FLOAT_CHROME: CardChrome = { topLeft: "▎", topLead: " ", topRight: "  ", rule: " ", side: "▎", rail: " ", bottomLeft: "▎", bottomRight: " " };
let chrome = OUTLINE_CHROME;

function withChrome<T>(next: CardChrome, run: () => T): T {
	const previous = chrome;
	chrome = next;
	try {
		return run();
	} finally {
		chrome = previous;
	}
}

function rule(length: number): string {
	return chrome.rule.repeat(Math.max(0, length));
}

function titleText(card: Card, theme: CardTheme): { styled: string; width: number } {
	const head = `${card.glyph ?? CARD_GLYPH} ${card.title}`;
	const styled = card.subtitle
		? `${theme.fg(TITLE_ROLE[card.tone], head)} ${theme.fg(SUBTITLE_ROLE, SEPARATOR)} ${theme.fg(SUBTITLE_ROLE, card.subtitle)}`
		: theme.fg(TITLE_ROLE[card.tone], head);
	return { styled, width: visibleWidth(head) + (card.subtitle ? visibleWidth(card.subtitle) + 3 : 0) };
}

function frameRole(tone: CardTone): string {
	return tone === CARD_TONE.SUCCESS && cardStyle() === CARD_STYLE.FLOAT ? "accent" : FRAME_ROLE[tone];
}

function frame(theme: CardTheme, tone: CardTone, text: string): string {
	return theme.fg(frameRole(tone), text);
}

export function cardTop(card: Card, theme: CardTheme, width: number, hint?: string): string {
	const targetWidth = Math.max(0, Math.floor(width));
	if (targetWidth === 0) return "";
	if (targetWidth < 5) {
		const left = theme.fg(frameRole(card.tone), "╭");
		if (targetWidth === 1) return left;
		return left + frame(theme, card.tone, `${rule(targetWidth - 2)}╮`);
	}
	const title = titleText(card, theme);
	const fullHintWidth = hint ? visibleWidth(hint) + 2 : 0;
	const shownHint = hint && title.width + 5 + fullHintWidth <= targetWidth ? hint : undefined;
	const hintWidth = shownHint ? fullHintWidth : 0;
	const titleWidth = Math.max(0, targetWidth - 5 - hintWidth);
	const styledTitle = title.width <= titleWidth ? title.styled : truncateToWidth(title.styled, titleWidth, "");
	const styledTitleWidth = title.width <= titleWidth ? title.width : visibleWidth(styledTitle);
	const fill = rule(targetWidth - styledTitleWidth - 5 - hintWidth);
	const tail = shownHint ? ` ${theme.fg(HINT_ROLE, shownHint)} ` : "";
	return theme.fg(frameRole(card.tone), chrome.topLeft) + frame(theme, card.tone, chrome.topLead) + styledTitle + frame(theme, card.tone, ` ${fill}`) + tail + frame(theme, card.tone, chrome.topRight);
}

export function cardLine(text: string, tone: CardTone, theme: CardTheme, width: number): string {
	const targetWidth = Math.max(0, Math.floor(width));
	if (targetWidth === 0) return "";
	const left = theme.fg(frameRole(tone), chrome.side);
	if (targetWidth === 1) return left;
	if (targetWidth === 2) return left + frame(theme, tone, "│");
	if (targetWidth === 3) return `${left} ${frame(theme, tone, "│")}`;
	const innerWidth = targetWidth - FRAME_COLUMNS;
	const clipped = innerWidth === 0 ? "" : truncateToWidth(text, innerWidth, "…");
	const padding = " ".repeat(Math.max(0, innerWidth - visibleWidth(clipped)));
	return `${left} ${clipped}${padding} ${frame(theme, tone, chrome.rail)}`;
}

export function cardBottom(tone: CardTone, theme: CardTheme, width: number, content?: string): string {
	const targetWidth = Math.max(0, Math.floor(width));
	if (targetWidth === 0) return "";
	const left = theme.fg(frameRole(tone), chrome.bottomLeft);
	if (targetWidth === 1) return left;
	if (content === undefined || visibleWidth(content) === 0) return left + frame(theme, tone, `${rule(targetWidth - 2)}${chrome.bottomRight}`);
	const contentWidth = visibleWidth(content) + 2;
	if (targetWidth - 2 - contentWidth < 3) return left + frame(theme, tone, `${rule(targetWidth - 2)}${chrome.bottomRight}`);
	return left + frame(theme, tone, `${rule(targetWidth - 2 - contentWidth)} `) + theme.fg(HINT_ROLE, content) + frame(theme, tone, ` ${chrome.bottomRight}`);
}

export function cardInnerWidth(width: number): number {
	return Math.max(1, width - FRAME_COLUMNS);
}

export function cardBodyRows(
	rows: readonly string[], tone: CardTone, theme: CardTheme, width: number,
	options: CardRenderOptions,
): string[] {
	if (width <= 0) return [];
	const wrapped = rows.flatMap((row) => row.split("\n").flatMap((line) => line === "" ? [""] : wrapTextWithAnsi(line, cardInnerWidth(width))));
	const limit = Math.max(0, Math.floor(options.previewRows ?? 3));
	const shown = options.expanded ? wrapped : wrapped.slice(0, limit);
	return shown.map((line) => cardLine(line, tone, theme, width));
}

const RESULT_MARK = Symbol.for("organizacion-agentica.tarjeta-resultado");
const RUNNING_TEXT = "running…";
const RUNNING_ROLE = "muted";

export interface CardRowContext {
	isPartial?: boolean;
	state?: unknown;
}

export function markCardResult(state: unknown): void {
	if (state !== null && typeof state === "object") (state as Record<symbol, unknown>)[RESULT_MARK] = true;
}

export function cardAwaitingResult(context: CardRowContext): boolean {
	if (context.isPartial === false) return false;
	const state = context.state;
	return !(state !== null && typeof state === "object" && (state as Record<symbol, unknown>)[RESULT_MARK] === true);
}

export function cardRunningLine(tone: CardTone, theme: CardTheme, width: number): string {
	return cardLine(theme.fg(RUNNING_ROLE, RUNNING_TEXT), tone, theme, width);
}

export function cardTopRows(card: Card, theme: CardTheme, width: number, hint?: string): string[] {
	const target = Math.max(0, Math.floor(width));
	if (target === 0) return [];
	if (target < 8) return [cardTop(card, theme, target, hint)];
	const [first = "", ...rest] = card.title.split("\n");
	const available = target - 6 - visibleWidth(`${card.glyph ?? CARD_GLYPH} `) - (card.subtitle ? visibleWidth(card.subtitle) + 3 : 0);
	const hintWidth = hint ? visibleWidth(hint) + 2 : 0;
	const shownHint = hint && available - hintWidth >= 12 ? hint : undefined;
	const room = Math.max(1, available - (shownHint ? hintWidth : 0));
	const [head = "", ...overflow] = wrapTextWithAnsi(first, room);
	return [
		cardTop({ ...card, title: head }, theme, target, shownHint),
		...cardBodyRows([...overflow, ...rest], card.tone, theme, target, { expanded: true }),
	];
}

export interface CardParts {
	head?: readonly string[];
	body?: readonly string[];
	bottom?: string;
	afterHeading?: boolean;
}

const FLOAT_MARGIN = 1;
const FLOAT_MIN_WIDTH = 10;
const FLOAT_BG: Record<CardTone, string> = {
	[CARD_TONE.INFO]: "#1f2335",
	[CARD_TONE.SUCCESS]: "#1f2335",
	[CARD_TONE.WARNING]: "#182433",
	[CARD_TONE.ERROR]: "#2d1f27",
};

function fondo(hex: string): string {
	const n = parseInt(hex.slice(1), 16);
	return `[48;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m`;
}
const BG_RESET = "\x1b[49m";
const BG_CLEARING = /\x1b\[(?:0|49)?m/g;

function paintSurfaceRow(row: string, open: string): string {
	return open ? `${open}${row.replace(BG_CLEARING, (reset) => reset + open)}${BG_RESET}` : row;
}

export function floatRows(tone: CardTone, theme: CardTheme, width: number, render: (width: number) => CardParts): string[] {
	const target = Math.max(0, Math.floor(width));
	const open = cardStyle() === CARD_STYLE.FLOAT && target >= FLOAT_MIN_WIDTH ? fondo(FLOAT_BG[tone]) : "";
	if (!open) {
		const { head = [], body = [], bottom } = render(width);
		return [...head, ...body, ...(bottom === undefined ? [] : [bottom])];
	}
	const inner = target - FLOAT_MARGIN * 2;
	const rows = withChrome(FLOAT_CHROME, () => {
		const { head = [], body = [], bottom, afterHeading = false } = render(inner);
		const blank = cardBottom(tone, theme, inner);
		return [
			...(head.length > 0 ? [blank, ...head] : []),
			...(body.length > 0 && (head.length > 0 || afterHeading) ? [blank] : []),
			...body,
			...(bottom === undefined ? [] : [bottom]),
		];
	});
	const margin = " ".repeat(FLOAT_MARGIN);
	return rows.map((row) => `${margin}${paintSurfaceRow(row, open)}${margin}`);
}
