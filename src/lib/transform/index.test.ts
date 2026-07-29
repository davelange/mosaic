import { describe, expect, it } from 'vitest';
import { hexToOklab, oklabToOklch, oklchToHex } from '$lib/color';
import {
	activeFamilies,
	addColor,
	addFromFamily,
	createPalette,
	familyTweak,
	MAX_COLORS,
	MIN_COLORS,
	moveToFamily,
	NO_TWEAK,
	nudgeFamily,
	type PaletteState,
	removeColor,
	reroll,
	SHADE_STEP,
	setShade,
	shadeRange,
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
			base: '#222222',
			tweak: NO_TWEAK,
			shade: 0,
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

	const turn = (s: PaletteState, hue: number, chroma = 1) =>
		nudgeFamily(s, 'green', { hue, chroma });

	it('turns every color of the family by the same amount', () => {
		const next = turn(state, 20);
		expect(oklch(next.colors[0].hex).h).toBeCloseTo(160, 0);
		expect(oklch(next.colors[1].hex).h).toBeCloseTo(168, 0);
	});

	it('preserves the spread and lightness within the family', () => {
		const next = turn(state, 20);
		const gap = (s: PaletteState) =>
			oklch(s.colors[1].hex).h - oklch(s.colors[0].hex).h;
		expect(gap(next)).toBeCloseTo(gap(state), 0);
		expect(oklch(next.colors[0].hex).L).toBeCloseTo(
			oklch(state.colors[0].hex).L,
			2,
		);
	});

	it('leaves other families alone', () => {
		expect(turn(state, 20).colors[2].hex).toBe(state.colors[2].hex);
	});

	it('skips locked colors', () => {
		const locked = toggleLock(state, 0);
		const next = turn(locked, 20);
		expect(next.colors[0].hex).toBe(state.colors[0].hex);
		expect(next.colors[1].hex).not.toBe(state.colors[1].hex);
	});

	it('measures from base, so repeating a tweak does not compound', () => {
		const once = turn(state, 20);
		expect(turn(once, 20)).toBe(once);
		expect(oklch(turn(turn(once, 40), 20).colors[0].hex).h).toBeCloseTo(
			oklch(once.colors[0].hex).h,
			1,
		);
	});

	it('returns the exact original color when wound back to zero', () => {
		// Not merely close: a slider dragged out and back must land on the
		// extracted color, not a hex eroded by repeated round-trips.
		const wandered = turn(turn(turn(state, 55, 1.4), -33, 0.6), 12, 1.1);
		const back = turn(wandered, 0, 1);
		expect(back.colors[0].hex).toBe(state.colors[0].hex);
		expect(back.colors[1].hex).toBe(state.colors[1].hex);
	});

	it('keeps the family assignment when a color is turned out of its arc', () => {
		// 60 degrees puts these greens nowhere near the green family's hue;
		// they must still answer to it, or a slider would lose them mid-drag.
		const next = turn(state, 60);
		expect(next.colors.map((c) => c.family)).toEqual(['green', 'green', 'red']);
		expect(turn(next, 20).colors[0].hex).toBe(turn(state, 20).colors[0].hex);
	});

	it('scales chroma without moving hue', () => {
		const next = turn(state, 0, 0.5);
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
		const next = nudgeFamily(state, 'red', { hue: -60, chroma: 1 });
		expect(oklch(next.colors[2].hex).h).toBeGreaterThan(300);
	});

	it('reports the offset a family currently sits at', () => {
		expect(familyTweak(state, 'green')).toEqual(NO_TWEAK);
		expect(familyTweak(turn(state, 20, 1.2), 'green')).toEqual({
			hue: 20,
			chroma: 1.2,
		});
		// A locked color is not what a further nudge would move, so it is
		// not what the control should read.
		const half = toggleLock(turn(state, 20), 0);
		expect(familyTweak(turn(half, 45), 'green').hue).toBe(45);
	});

	it('no-ops on an unchanged tweak or an unknown family', () => {
		expect(turn(state, 0)).toBe(state);
		expect(nudgeFamily(state, 'blue', { hue: 20, chroma: 1 })).toBe(state);
	});

	it('cannot move a neutral family, which has no chroma to turn', () => {
		const grays = createPalette(['#111111', '#222222', '#333333'], pool);
		const next = nudgeFamily(grays, 'black', { hue: 40, chroma: 1 });
		expect(next.colors.map((c) => c.hex)).toEqual(
			grays.colors.map((c) => c.hex),
		);
	});

	it('brings a rerolled color in at its family offset', () => {
		const turned = turn(state, 30);
		const next = reroll(turned);
		for (const color of next.colors) {
			if (color.family !== 'green') continue;
			expect(color.tweak.hue).toBe(30);
			expect(color.hex).not.toBe(color.base);
		}
	});
});

describe('addFromFamily', () => {
	it('appends a family candidate the palette had passed over', () => {
		const state = createPalette([at(140, 0.45), at(29)], scenePool);
		const next = addFromFamily(state, 'green');
		expect(next.colors).toHaveLength(3);
		expect(next.colors[2].family).toBe('green');
		expect(state.colors.map((c) => c.base)).not.toContain(next.colors[2].base);
	});

	it('brings it in at the family offset', () => {
		const state = nudgeFamily(
			createPalette([at(140, 0.45), at(29)], scenePool),
			'green',
			{ hue: 25, chroma: 1 },
		);
		expect(addFromFamily(state, 'green').colors[2].tweak.hue).toBe(25);
	});

	it('no-ops for an unknown family', () => {
		const state = createPalette([at(140, 0.45), at(29)], scenePool);
		expect(addFromFamily(state, 'cyan')).toBe(state);
	});

	it('derives a shade for a family whose one candidate is already taken', () => {
		// The pool holds a single red and the palette already has it, so the
		// second red has to be stepped off the first rather than refused.
		const state = createPalette([at(140, 0.45), at(29)], scenePool);
		const next = addFromFamily(state, 'red');
		expect(next).not.toBe(state);
		expect(next.colors[2].family).toBe('red');
		expect(next.colors[2].base).not.toBe(state.colors[1].base);
	});
});

describe('setShade', () => {
	const state = createPalette([at(140, 0.45), at(148, 0.6), at(29)], scenePool);

	it('takes one swatch lighter or darker in even steps', () => {
		const lighter = setShade(state, 0, 2);
		expect(oklch(lighter.colors[0].hex).L).toBeCloseTo(
			0.45 + 2 * SHADE_STEP,
			2,
		);
		const darker = setShade(state, 0, -2);
		expect(oklch(darker.colors[0].hex).L).toBeCloseTo(0.45 - 2 * SHADE_STEP, 2);
	});

	it('holds hue and chroma while lightness moves', () => {
		const next = setShade(state, 0, 2);
		expect(oklch(next.colors[0].hex).h).toBeCloseTo(oklch(at(140, 0.45)).h, 0);
		expect(oklch(next.colors[0].hex).C).toBeCloseTo(oklch(at(140, 0.45)).C, 2);
	});

	it('leaves the rest of the palette alone', () => {
		const next = setShade(state, 0, 2);
		expect(next.colors[1].hex).toBe(state.colors[1].hex);
		expect(next.colors[2].hex).toBe(state.colors[2].hex);
	});

	it('is absolute, and zero returns the exact base color', () => {
		const wandered = setShade(setShade(setShade(state, 0, 3), 0, -2), 0, 1);
		expect(setShade(wandered, 0, 0).colors[0].hex).toBe(state.colors[0].hex);
	});

	it('survives a family tweak, and the tweak survives it', () => {
		// A green taken deliberately dark must stay dark when the greens turn.
		const shaded = setShade(state, 0, -2);
		const turned = nudgeFamily(shaded, 'green', { hue: 20, chroma: 1 });
		expect(turned.colors[0].shade).toBe(-2);
		expect(oklch(turned.colors[0].hex).L).toBeCloseTo(0.45 - 2 * SHADE_STEP, 2);
		expect(oklch(turned.colors[0].hex).h).toBeCloseTo(160, 0);
		// And its sibling, unshaded, turns by the same amount.
		expect(oklch(turned.colors[1].hex).h).toBeCloseTo(168, 0);
	});

	it('clamps to the range the base leaves, short of the rails', () => {
		const pale = createPalette([at(140, 0.94), at(29)], scenePool);
		const { min, max } = shadeRange(at(140, 0.94));
		expect(max).toBe(0); // already too light to go lighter
		expect(min).toBeLessThan(-9);
		expect(setShade(pale, 0, 3)).toBe(pale);
		expect(oklch(setShade(pale, 0, -99).colors[0].hex).L).toBeGreaterThan(0.1);
	});

	it('refuses a locked swatch, an unknown index, or no change', () => {
		expect(setShade(toggleLock(state, 0), 0, 2).colors[0].hex).toBe(
			state.colors[0].hex,
		);
		expect(setShade(state, 99, 2)).toBe(state);
		expect(setShade(state, 0, 0)).toBe(state);
	});
});

describe('moveToFamily', () => {
	// Three greens and two reds in the pool; the palette opens two-and-one,
	// so each family still has something spare to hand over.
	const richPool = [
		{ hex: at(140, 0.45), weight: 0.3 },
		{ hex: at(148, 0.6), weight: 0.2 },
		{ hex: at(152, 0.75), weight: 0.15 },
		{ hex: at(29, 0.5), weight: 0.2 },
		{ hex: at(33, 0.7), weight: 0.15 },
	];
	const state = createPalette(
		[at(140, 0.45), at(148, 0.6), at(29, 0.5)],
		richPool,
	);

	it('hands a slot to another family without changing the count', () => {
		const next = moveToFamily(state, 0, 'red');
		expect(next.colors).toHaveLength(3);
		expect(next.colors.map((c) => c.family)).toEqual(['red', 'green', 'red']);
	});

	it('takes a color the palette does not already hold', () => {
		const next = moveToFamily(state, 0, 'red');
		const bases = next.colors.map((c) => c.base);
		expect(new Set(bases).size).toBe(bases.length);
	});

	it('lets a slot go back to the family it came from', () => {
		const away = moveToFamily(state, 0, 'red');
		const back = moveToFamily(away, 0, 'green');
		expect(back.colors[0].base).toBe(state.colors[0].base);
	});

	it('brings the new color in at the target family offset', () => {
		const turned = nudgeFamily(state, 'red', { hue: 15, chroma: 1 });
		const next = moveToFamily(turned, 0, 'red');
		expect(next.colors[0].tweak.hue).toBe(15);
	});

	it('derives a shade once the family has no candidate left', () => {
		// Both reds are in the palette now, so a third slot has to be given a
		// red the pool never held — a step off the family's representative,
		// still a red and still distinct from the two already there.
		const drained = moveToFamily(state, 0, 'red');
		const third = moveToFamily(drained, 1, 'red');
		expect(third).not.toBe(drained);
		expect(third.colors.map((c) => c.family)).toEqual(['red', 'red', 'red']);
		const bases = third.colors.map((c) => c.base);
		expect(new Set(bases).size).toBe(bases.length);
		expect(richPool.map((entry) => entry.hex)).not.toContain(
			third.colors[1].base,
		);
	});

	it('steps the derived shade by the same amount the shade control does', () => {
		const drained = moveToFamily(state, 0, 'red');
		const third = moveToFamily(drained, 1, 'red');
		const from = oklch(at(29, 0.5)).L;
		expect(oklch(third.colors[1].base).L).toBeCloseTo(from - SHADE_STEP, 2);
	});

	it('refuses a family that has no room to derive one either', () => {
		// A lone white sitting just inside the neutral cut: a step down lands
		// on a gray and a step up is past the rail, so nothing it can offer is
		// still a white. That family really does hold only the one slot.
		const white = oklchToHex({ L: 0.91, C: 0, h: 0 });
		const paleState = createPalette(
			[white, at(140, 0.45), at(29, 0.5)],
			[
				{ hex: white, weight: 0.1 },
				...richPool.map((entry) => ({ ...entry, weight: entry.weight * 0.9 })),
			],
		);
		expect(paleState.colors[0].family).toBe('white');
		expect(moveToFamily(paleState, 1, 'white')).toBe(paleState);
	});

	it('refuses to move a locked color, an unknown family, or a no-op', () => {
		const locked = toggleLock(state, 0);
		expect(moveToFamily(locked, 0, 'red')).toBe(locked);
		expect(moveToFamily(state, 0, 'cyan')).toBe(state);
		expect(moveToFamily(state, 0, 'green')).toBe(state);
		expect(moveToFamily(state, 99, 'red')).toBe(state);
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
		const untouched = (hex: string, family: string) => ({
			hex,
			base: hex,
			tweak: NO_TWEAK,
			shade: 0,
			locked: false,
			family,
		});
		expect(state.colors).toEqual([
			untouched('#111111', 'black'),
			untouched('#222222', 'black'),
			untouched('#333333', 'gray'),
		]);
	});
});
