import { describe, expect, it } from 'vitest';
import { hexToOklab, oklabToOklch, oklchToHex } from '$lib/color';
import {
	activeFamilies,
	addColor,
	createPalette,
	MAX_COLORS,
	MIN_COLORS,
	nudgeFamily,
	removeColor,
	reroll,
	toggleLock,
} from './index';

const pool = [
	{ hex: '#111111', weight: 0.3 },
	{ hex: '#222222', weight: 0.25 },
	{ hex: '#333333', weight: 0.2 },
	{ hex: '#444444', weight: 0.15 },
	{ hex: '#555555', weight: 0.06 },
	{ hex: '#666666', weight: 0.04 },
];

/** A hex at a chosen OKLCH hue, mid-lightness and vivid unless overridden. */
const at = (h: number, L = 0.6, C = 0.15) => oklchToHex({ L, C, h });

const oklch = (hex: string) => oklabToOklch(hexToOklab(hex));

/** Three greens and a red, as an image's pool would give them. */
const scenePool = [
	{ hex: at(140, 0.45), weight: 0.4 },
	{ hex: at(148, 0.6), weight: 0.25 },
	{ hex: at(152, 0.75), weight: 0.15 },
	{ hex: at(29), weight: 0.2 },
];

describe('reroll', () => {
	it('replaces only unlocked colors with unused pool candidates', () => {
		let state = createPalette(['#111111', '#222222', '#333333'], pool);
		state = toggleLock(state, 0);
		const next = reroll(state);
		expect(next.colors[0].hex).toBe('#111111');
		expect(next.colors[0].locked).toBe(true);
		expect(next.colors[1].hex).not.toBe('#222222');
		expect(next.colors[2].hex).not.toBe('#333333');
		const hexes = next.colors.map((c) => c.hex);
		expect(new Set(hexes).size).toBe(hexes.length);
		for (const hex of hexes) {
			expect(pool.map((p) => p.hex)).toContain(hex);
		}
	});

	it('cycles when repeated re-rolls exhaust the pool', () => {
		let state = createPalette(['#111111', '#222222', '#333333'], pool);
		for (let i = 0; i < 10; i++) {
			const next = reroll(state);
			expect(next.colors).toHaveLength(3);
			expect(new Set(next.colors.map((c) => c.hex)).size).toBe(3);
			state = next;
		}
	});

	it('is a no-op without a pool or with everything locked', () => {
		const shared = createPalette(['#111111', '#222222', '#333333'], null);
		expect(reroll(shared)).toBe(shared);

		let locked = createPalette(['#111111', '#222222', '#333333'], pool);
		locked = toggleLock(locked, 0);
		locked = toggleLock(locked, 1);
		locked = toggleLock(locked, 2);
		expect(reroll(locked)).toBe(locked);
	});
});

describe('addColor', () => {
	it('appends the highest-ranked unused pool color', () => {
		const state = createPalette(['#111111', '#333333', '#555555'], pool);
		const next = addColor(state);
		expect(next.colors).toHaveLength(4);
		expect(next.colors[3]).toEqual({
			hex: '#222222',
			locked: false,
			family: 'black',
		});
	});

	it('enforces the maximum and requires a pool', () => {
		const full = createPalette(
			Array.from({ length: MAX_COLORS }, (_, i) => `#${i}${i}${i}${i}${i}${i}`),
			pool,
		);
		expect(addColor(full)).toBe(full);

		const shared = createPalette(['#111111', '#222222', '#333333'], null);
		expect(addColor(shared)).toBe(shared);
	});

	it('no-ops when every pool color is already used', () => {
		const state = createPalette(
			pool.map((p) => p.hex),
			pool,
		);
		expect(addColor(state)).toBe(state);
	});
});

describe('removeColor', () => {
	it('removes at an index but never below the minimum', () => {
		const state = createPalette(
			['#111111', '#222222', '#333333', '#444444'],
			pool,
		);
		const next = removeColor(state, 1);
		expect(next.colors.map((c) => c.hex)).toEqual([
			'#111111',
			'#333333',
			'#444444',
		]);
		expect(next.colors).toHaveLength(MIN_COLORS);
		expect(removeColor(next, 0)).toBe(next);
	});
});

describe('families', () => {
	it('assigns each color the family of its pool neighbours', () => {
		const state = createPalette([at(140, 0.45), at(29)], scenePool);
		expect(state.colors.map((c) => c.family)).toEqual(['green', 'red']);
	});

	it('draws families from the whole pool, not just the picked colors', () => {
		const state = createPalette([at(140, 0.45), at(29)], scenePool);
		const green = state.families.find((f) => f.name === 'green');
		// All three greens are in the family; only one is in the palette.
		expect(green?.members).toHaveLength(3);
		expect(activeFamilies(state).map((f) => f.name)).toEqual(['green', 'red']);
	});

	it('falls back to the palette itself for a shared link', () => {
		const state = createPalette([at(140), at(148), at(29)], null);
		expect(state.families.map((f) => f.name)).toEqual(['green', 'red']);
		expect(state.colors.map((c) => c.family)).toEqual([
			'green',
			'green',
			'red',
		]);
	});

	it('gives a rerolled color the family of its new hex', () => {
		const state = createPalette([at(140, 0.45), at(29)], scenePool);
		const next = reroll(state);
		for (const color of next.colors) {
			expect(color.family).toBe(
				next.families[
					next.families.findIndex((f) =>
						f.members.some((m) => m.hex === color.hex),
					)
				].name,
			);
		}
	});
});

describe('nudgeFamily', () => {
	const state = createPalette([at(140, 0.45), at(148, 0.6), at(29)], scenePool);

	it('turns every color of the family by the same amount', () => {
		const next = nudgeFamily(state, 'green', { hue: 20 });
		expect(oklch(next.colors[0].hex).h).toBeCloseTo(160, 0);
		expect(oklch(next.colors[1].hex).h).toBeCloseTo(168, 0);
	});

	it('preserves the spread and lightness within the family', () => {
		const next = nudgeFamily(state, 'green', { hue: 20 });
		const gap = (s: typeof state) =>
			oklch(s.colors[1].hex).h - oklch(s.colors[0].hex).h;
		expect(gap(next)).toBeCloseTo(gap(state), 0);
		expect(oklch(next.colors[0].hex).L).toBeCloseTo(
			oklch(state.colors[0].hex).L,
			2,
		);
	});

	it('leaves other families alone', () => {
		const next = nudgeFamily(state, 'green', { hue: 20 });
		expect(next.colors[2].hex).toBe(state.colors[2].hex);
	});

	it('skips locked colors', () => {
		const locked = toggleLock(state, 0);
		const next = nudgeFamily(locked, 'green', { hue: 20 });
		expect(next.colors[0].hex).toBe(state.colors[0].hex);
		expect(next.colors[1].hex).not.toBe(state.colors[1].hex);
	});

	it('keeps the family assignment when a color is turned out of its arc', () => {
		// 60 degrees puts these greens nowhere near the green family's hue;
		// they must still answer to it, or a slider would lose them mid-drag.
		const next = nudgeFamily(state, 'green', { hue: 60 });
		expect(next.colors.map((c) => c.family)).toEqual(['green', 'green', 'red']);
		const back = nudgeFamily(next, 'green', { hue: -60 });
		expect(oklch(back.colors[0].hex).h).toBeCloseTo(
			oklch(state.colors[0].hex).h,
			0,
		);
	});

	it('scales chroma without moving hue', () => {
		const next = nudgeFamily(state, 'green', { chroma: 0.5 });
		expect(oklch(next.colors[0].hex).C).toBeCloseTo(
			oklch(state.colors[0].hex).C / 2,
			2,
		);
		expect(oklch(next.colors[0].hex).h).toBeCloseTo(
			oklch(state.colors[0].hex).h,
			0,
		);
	});

	it('wraps hue around the circle', () => {
		const next = nudgeFamily(state, 'red', { hue: -60 });
		expect(oklch(next.colors[2].hex).h).toBeGreaterThan(300);
	});

	it('no-ops on an empty tweak, an unknown family, or a neutral one', () => {
		expect(nudgeFamily(state, 'green', {})).toBe(state);
		expect(nudgeFamily(state, 'green', { hue: 0, chroma: 1 })).toBe(state);
		expect(nudgeFamily(state, 'blue', { hue: 20 })).toBe(state);

		const grays = createPalette(['#111111', '#222222', '#333333'], pool);
		expect(nudgeFamily(grays, 'black', { hue: 40 })).toBe(grays);
	});
});

describe('toggleLock', () => {
	it('toggles a single color and leaves the rest untouched', () => {
		const state = createPalette(['#111111', '#222222', '#333333'], pool);
		const locked = toggleLock(state, 1);
		expect(locked.colors[1].locked).toBe(true);
		expect(locked.colors[0].locked).toBe(false);
		const unlocked = toggleLock(locked, 1);
		expect(unlocked.colors[1].locked).toBe(false);
	});

	it('does not mutate the input state', () => {
		const state = createPalette(['#111111', '#222222', '#333333'], pool);
		toggleLock(state, 0);
		reroll(state);
		addColor(state);
		removeColor(state, 0);
		expect(state.colors).toEqual([
			{ hex: '#111111', locked: false, family: 'black' },
			{ hex: '#222222', locked: false, family: 'black' },
			{ hex: '#333333', locked: false, family: 'gray' },
		]);
	});
});
