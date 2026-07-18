import { describe, expect, it } from 'vitest';
import {
	addColor,
	createPalette,
	MAX_COLORS,
	MIN_COLORS,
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
		expect(next.colors[3]).toEqual({ hex: '#222222', locked: false });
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
			{ hex: '#111111', locked: false },
			{ hex: '#222222', locked: false },
			{ hex: '#333333', locked: false },
		]);
	});
});
