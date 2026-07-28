import { hexToOklab, oklabToOklch, oklchToHex } from '$lib/color';
import {
	assignFamily,
	type ColorFamily,
	familiesFromHexes,
	groupFamilies,
} from '$lib/color/family';
import type { PoolEntry } from '$lib/types';

export interface PaletteColor {
	hex: string;
	locked: boolean;
	/**
	 * Name of the color family this swatch belongs to, or null when it sits
	 * outside every family. Assigned when the color enters the palette and
	 * held from then on: a tweak can walk a color further than
	 * {@link FAMILY_ARC} from its family's hue, and it must stay under that
	 * family's control when it does.
	 */
	family: string | null;
}

export interface PaletteState {
	colors: PaletteColor[];
	/** Ranked candidate pool from extraction; null for shared links. */
	pool: PoolEntry[] | null;
	/**
	 * Hue families of the whole pool — including candidates the palette
	 * never picked up, so a family shows what the image holds, not just
	 * what is on screen. Fixed for the palette's lifetime.
	 */
	families: ColorFamily[];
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
	// A shared link arrives without a pool, so its families can only come
	// from the palette itself.
	const families = pool ? groupFamilies(pool) : familiesFromHexes(hexes);
	return {
		colors: hexes.map((hex) => ({
			hex,
			locked: false,
			family: familyNameOf(hex, families),
		})),
		pool,
		families,
		cursor: 0,
	};
}

/**
 * Rebuild a palette that was saved to storage. Families are derived from the
 * stored pool rather than stored themselves, so a saved palette needs no
 * migration when the grouping changes.
 */
export function restorePalette(
	hexes: string[],
	locked: boolean[],
	pool: PoolEntry[] | null,
): PaletteState {
	const state = createPalette(hexes, pool);
	return {
		...state,
		colors: state.colors.map((color, i) => ({
			...color,
			locked: locked[i] ?? false,
		})),
	};
}

function familyNameOf(hex: string, families: ColorFamily[]): string | null {
	return families[assignFamily(hex, families)]?.name ?? null;
}

/** Families with at least one swatch in the palette, heaviest family first. */
export function activeFamilies(state: PaletteState): ColorFamily[] {
	const inUse = new Set(state.colors.map((color) => color.family));
	return state.families.filter((family) => inUse.has(family.name));
}

export interface FamilyTweak {
	/** Hue rotation in degrees; may be negative. */
	hue?: number;
	/** Chroma multiplier — 1 leaves chroma alone, 0 fully desaturates. */
	chroma?: number;
}

/**
 * Turn every unlocked color of one family by the same amount.
 *
 * Applying a shared delta rather than snapping each member to a target is
 * what keeps this from flattening the palette: the greens stay a *range* of
 * greens, each color's lightness and its chroma relative to its siblings
 * intact, just shifted. Conversion runs through the gamut-aware
 * {@link oklchToHex}, so a color turned into a corner of the space loses a
 * little chroma instead of skewing hue.
 *
 * Neutral families have no chroma to turn, so nudging one is a no-op.
 */
export function nudgeFamily(
	state: PaletteState,
	family: string,
	tweak: FamilyTweak,
): PaletteState {
	const hue = tweak.hue ?? 0;
	const chroma = tweak.chroma ?? 1;
	if (hue === 0 && chroma === 1) return state;

	let changed = false;
	const colors = state.colors.map((color) => {
		if (color.family !== family || color.locked) return color;
		const { L, C, h } = oklabToOklch(hexToOklab(color.hex));
		const hex = oklchToHex({
			L,
			C: Math.max(0, C * chroma),
			h: (((h + hue) % 360) + 360) % 360,
		});
		if (hex === color.hex) return color;
		changed = true;
		return { ...color, hex };
	});
	return changed ? { ...state, colors } : state;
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
		colors[i] = {
			hex: chosen,
			locked: false,
			family: familyNameOf(chosen, state.families),
		};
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
		colors: [
			...state.colors,
			{
				hex: next.hex,
				locked: false,
				family: familyNameOf(next.hex, state.families),
			},
		],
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
