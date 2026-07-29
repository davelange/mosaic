import { hexToOklab, oklabToOklch, oklchToHex } from '$lib/color';
import {
	assignFamily,
	type ColorFamily,
	familiesFromHexes,
	groupFamilies,
	representative,
} from '$lib/color/family';
import type { PoolEntry } from '$lib/types';

export interface PaletteColor {
	/** The color as shown: {@link base} turned by {@link tweak}. */
	hex: string;
	/** The color as it entered the palette, before any family tweak. */
	base: string;
	/**
	 * Offset from {@link base}, absolute rather than accumulated. A control
	 * can then sit at a fixed position for the family's current offset, and
	 * winding it back to zero returns the exact original color instead of
	 * one eroded by a dozen round-trips through the 8-bit hex.
	 */
	tweak: FamilyTweak;
	/**
	 * Lightness steps from {@link base}, positive lighter. Held apart from
	 * {@link tweak} because it belongs to this one swatch, where the tweak
	 * belongs to every swatch of its family — turning the greens must not
	 * flatten a green that was deliberately taken darker.
	 */
	shade: number;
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
		colors: hexes.map((hex) => newColor(hex, families)),
		pool,
		families,
		cursor: 0,
	};
}

/**
 * A color entering the palette adopts its family's current offset, so a
 * swatch rolled into a family that has already been turned arrives in step
 * with its siblings rather than at its raw extracted hue.
 */
function newColor(
	hex: string,
	families: ColorFamily[],
	inherit: (family: string) => FamilyTweak = () => NO_TWEAK,
): PaletteColor {
	const family = familyNameOf(hex, families);
	const tweak = family ? inherit(family) : NO_TWEAK;
	return {
		hex: applyTweak(hex, tweak),
		base: hex,
		tweak,
		shade: 0,
		locked: false,
		family,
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
	/** Hue rotation from base, in degrees; may be negative. */
	hue: number;
	/** Chroma multiplier — 1 leaves chroma alone, 0 fully desaturates. */
	chroma: number;
}

export const NO_TWEAK: FamilyTweak = { hue: 0, chroma: 1 };

/** OKLCH lightness between one shade step and the next. */
export const SHADE_STEP = 0.07;
/**
 * Shading stops short of the rails. Past these, chroma has collapsed and
 * every family's steps look the same near-black or near-white.
 */
const SHADE_MIN_L = 0.15;
const SHADE_MAX_L = 0.96;

/** Apply a family offset and a shade step to a base color, gamut-mapped. */
export function applyTweak(
	base: string,
	tweak: FamilyTweak,
	shade = 0,
): string {
	// Bit-for-bit identity at zero, so a control wound back to the middle
	// lands on the extracted color and not a near-miss of it.
	if (tweak.hue === 0 && tweak.chroma === 1 && shade === 0) return base;
	const { L, C, h } = oklabToOklch(hexToOklab(base));
	return oklchToHex({
		L: L + shade * SHADE_STEP,
		C: Math.max(0, C * tweak.chroma),
		h: (((h + tweak.hue) % 360) + 360) % 360,
	});
}

/**
 * How far a color can be taken light or dark before it hits the rails.
 * A base already near white has no lighter steps left, so the control
 * offers fewer rather than a row of identical whites.
 */
export function shadeRange(base: string): { min: number; max: number } {
	const { L } = oklabToOklch(hexToOklab(base));
	return {
		min: Math.ceil((SHADE_MIN_L - L) / SHADE_STEP),
		max: Math.floor((SHADE_MAX_L - L) / SHADE_STEP),
	};
}

/** Take one swatch lighter or darker, without disturbing its family. */
export function setShade(
	state: PaletteState,
	index: number,
	shade: number,
): PaletteState {
	const color = state.colors[index];
	if (!color || color.locked) return state;
	const { min, max } = shadeRange(color.base);
	const next = Math.max(min, Math.min(max, Math.round(shade)));
	if (next === color.shade) return state;
	return {
		...state,
		colors: state.colors.map((c, i) =>
			i === index
				? { ...c, shade: next, hex: applyTweak(c.base, c.tweak, next) }
				: c,
		),
	};
}

/**
 * Turn a whole family, by setting the same offset on every unlocked color
 * in it.
 *
 * One shared offset rather than a target each member snaps to is what keeps
 * this from flattening the palette: the greens stay a *range* of greens,
 * each color's lightness and its chroma relative to its siblings intact,
 * just shifted. Conversion runs through the gamut-aware {@link oklchToHex},
 * so a color turned into a corner of the space loses a little chroma
 * instead of skewing hue.
 *
 * The offset is absolute, measured from each color's base, so calling this
 * repeatedly while a slider moves neither compounds nor erodes. Locked
 * colors keep the offset they already had — a lock holds a color where it
 * is, and the rest of the family turns around it. Neutral families have no
 * chroma to turn, so nudging one changes nothing.
 */
export function nudgeFamily(
	state: PaletteState,
	family: string,
	tweak: FamilyTweak,
): PaletteState {
	let changed = false;
	const colors = state.colors.map((color) => {
		if (color.family !== family || color.locked) return color;
		if (color.tweak.hue === tweak.hue && color.tweak.chroma === tweak.chroma)
			return color;
		// The swatch keeps whatever shade step it was taken to.
		const hex = applyTweak(color.base, tweak, color.shade);
		changed = true;
		return { ...color, hex, tweak: { ...tweak } };
	});
	return changed ? { ...state, colors } : state;
}

/**
 * The offset a family currently sits at — read from its first unlocked
 * color, since those are what a further nudge would move.
 */
export function familyTweak(state: PaletteState, family: string): FamilyTweak {
	const color = state.colors.find((c) => c.family === family && !c.locked);
	return color ? color.tweak : NO_TWEAK;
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
		// Compare bases, not shown colors: a tweaked swatch still occupies
		// the pool candidate it came from.
		const inUse = new Set(colors.map((color) => color.base));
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
		colors[i] = newColor(chosen, state.families, (f) => familyTweak(state, f));
	}
	if (colors.every((color, i) => color.hex === state.colors[i].hex))
		return state;
	return { ...state, colors, cursor };
}

/** Append the highest-ranked pool color not already in the palette. */
export function addColor(state: PaletteState): PaletteState {
	if (state.colors.length >= MAX_COLORS || !state.pool) return state;
	const inUse = new Set(state.colors.map((color) => color.base));
	const next = state.pool.find((entry) => !inUse.has(entry.hex));
	if (!next) return state;
	return {
		...state,
		colors: [
			...state.colors,
			newColor(next.hex, state.families, (f) => familyTweak(state, f)),
		],
	};
}

/**
 * How far a derived candidate steps from its family's representative before
 * the search gives up. Past a few steps a color has run at the rails and
 * stopped reading as a member of the family it came from.
 */
const DERIVED_STEPS = 4;

/**
 * A shade of the family's representative, for a family whose own candidates
 * are all spoken for.
 *
 * Clustering gives a small family few candidates and a tiny one exactly
 * one — a single flash of pink across a purple photo. Without this, such a
 * family could never take a second slot: it holds its one color from the
 * moment the palette opens and refuses every drop onto it for good, which
 * is precisely the family a rebalance most wants to give room to.
 *
 * The step is the one the shade control already takes, so the color it
 * lands on is one the palette could hold anyway. Nearest steps come first
 * and darker before lighter, keeping the newcomer recognisably of its
 * family; a step is only offered if it still *reads* as that family, since
 * gamut mapping near the top of the range can wash a light step's chroma
 * out until it belongs to the neutrals instead.
 */
function derivedFrom(
	family: ColorFamily,
	families: ColorFamily[],
	inUse: Set<string>,
): string | null {
	const base = representative(family).hex;
	const { min, max } = shadeRange(base);
	for (let step = 1; step <= DERIVED_STEPS; step++) {
		for (const shade of [-step, step]) {
			if (shade < min || shade > max) continue;
			const hex = applyTweak(base, NO_TWEAK, shade);
			if (inUse.has(hex)) continue;
			if (familyNameOf(hex, families) !== family.name) continue;
			return hex;
		}
	}
	return null;
}

/**
 * The strongest candidate a family still has spare: its representative if
 * the palette hasn't taken it, else the heaviest member left, else a shade
 * derived from the family — see {@link derivedFrom}.
 */
function spareFrom(
	family: ColorFamily,
	families: ColorFamily[],
	inUse: Set<string>,
): string | null {
	const first = representative(family);
	return (
		[first, ...family.members.filter((member) => member !== first)].find(
			(member) => !inUse.has(member.hex),
		)?.hex ?? derivedFrom(family, families, inUse)
	);
}

/**
 * Append a family's strongest unused candidate. The overview shows families
 * the palette never picked up, and this is how one gets in.
 */
export function addFromFamily(
	state: PaletteState,
	family: string,
): PaletteState {
	if (state.colors.length >= MAX_COLORS) return state;
	const group = state.families.find((f) => f.name === family);
	if (!group) return state;
	const inUse = new Set(state.colors.map((color) => color.base));
	const spare = spareFrom(group, state.families, inUse);
	if (!spare) return state;
	return {
		...state,
		colors: [
			...state.colors,
			newColor(spare, state.families, (f) => familyTweak(state, f)),
		],
	};
}

/**
 * Hand one palette slot from its family to another — the palette keeps its
 * size and loses a color here to gain one there. This is how the balance
 * between families gets adjusted: not by adding and removing, but by
 * moving a slot across.
 *
 * The color's own base is exempt from the in-use check, so a slot can be
 * handed back to the family it came from and land on the same color.
 */
export function moveToFamily(
	state: PaletteState,
	index: number,
	family: string,
): PaletteState {
	const color = state.colors[index];
	if (!color || color.locked || color.family === family) return state;
	const group = state.families.find((f) => f.name === family);
	if (!group) return state;
	const inUse = new Set(
		state.colors.filter((_, i) => i !== index).map((c) => c.base),
	);
	const spare = spareFrom(group, state.families, inUse);
	if (!spare) return state;
	const colors = [...state.colors];
	colors[index] = newColor(spare, state.families, (f) => familyTweak(state, f));
	return { ...state, colors };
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
