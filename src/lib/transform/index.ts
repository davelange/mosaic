import type { PoolEntry } from '$lib/types';

export interface PaletteColor {
	hex: string;
	locked: boolean;
}

export interface PaletteState {
	colors: PaletteColor[];
	/** Ranked candidate pool from extraction; null for shared links. */
	pool: PoolEntry[] | null;
	/** Next pool index a re-roll draws from; cycles through the pool. */
	cursor: number;
}

export const MIN_COLORS = 3;
export const MAX_COLORS = 8;
export const DEFAULT_COLORS = 5;

/**
 * Every palette operation is a pure `(state) => state` function. Returning
 * the input state unchanged signals a no-op (nothing is pushed to history).
 * Future operations (tweak, harmonize, …) follow the same contract.
 */
export type Transformation = (state: PaletteState) => PaletteState;

export function createPalette(
	hexes: string[],
	pool: PoolEntry[] | null,
): PaletteState {
	return {
		colors: hexes.map((hex) => ({ hex, locked: false })),
		pool,
		cursor: 0,
	};
}

/** Replace every unlocked color with the next pool candidates, cycling. */
export function reroll(state: PaletteState): PaletteState {
	const { pool } = state;
	if (!pool || pool.length === 0) return state;
	if (state.colors.every((color) => color.locked)) return state;

	const colors = state.colors.map((color) => ({ ...color }));
	let cursor = state.cursor;
	for (let i = 0; i < colors.length; i++) {
		if (colors[i].locked) continue;
		const inUse = new Set(colors.map((color) => color.hex));
		let chosen = pool[cursor % pool.length].hex;
		for (let step = 0; step < pool.length; step++) {
			const candidate = pool[(cursor + step) % pool.length].hex;
			if (!inUse.has(candidate)) {
				chosen = candidate;
				cursor = cursor + step;
				break;
			}
		}
		cursor = (cursor + 1) % pool.length;
		colors[i] = { hex: chosen, locked: false };
	}
	if (colors.every((color, i) => color.hex === state.colors[i].hex))
		return state;
	return { ...state, colors, cursor };
}

/** Append the highest-ranked pool color not already in the palette. */
export function addColor(state: PaletteState): PaletteState {
	if (state.colors.length >= MAX_COLORS || !state.pool) return state;
	const inUse = new Set(state.colors.map((color) => color.hex));
	const next = state.pool.find((entry) => !inUse.has(entry.hex));
	if (!next) return state;
	return {
		...state,
		colors: [...state.colors, { hex: next.hex, locked: false }],
	};
}

export function removeColor(state: PaletteState, index: number): PaletteState {
	if (state.colors.length <= MIN_COLORS) return state;
	if (index < 0 || index >= state.colors.length) return state;
	return { ...state, colors: state.colors.filter((_, i) => i !== index) };
}

export function toggleLock(state: PaletteState, index: number): PaletteState {
	if (index < 0 || index >= state.colors.length) return state;
	return {
		...state,
		colors: state.colors.map((color, i) =>
			i === index ? { ...color, locked: !color.locked } : color,
		),
	};
}
