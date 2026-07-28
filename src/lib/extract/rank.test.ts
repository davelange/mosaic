import { describe, expect, it } from 'vitest';
import { hexToOklab, oklchToHex } from '$lib/color';
import { pickDefaultPalette, poolFromClusters } from './rank';

/** A hex at a chosen OKLCH hue and lightness. */
const at = (h: number, L: number) => oklchToHex({ L, C: 0.15, h });

describe('poolFromClusters', () => {
	it('sorts by count and normalizes weights', () => {
		const pool = poolFromClusters([
			{ center: hexToOklab('#ff0000'), count: 10 },
			{ center: hexToOklab('#0000ff'), count: 30 },
		]);
		expect(pool[0].hex).toBe('#0000ff');
		expect(pool[0].weight).toBeCloseTo(0.75);
		expect(pool[1].hex).toBe('#ff0000');
		expect(pool[1].weight).toBeCloseTo(0.25);
	});

	it('merges clusters that collapse to the same hex', () => {
		const pool = poolFromClusters([
			{ center: hexToOklab('#123456'), count: 5 },
			{ center: hexToOklab('#123456'), count: 5 },
		]);
		expect(pool).toHaveLength(1);
		expect(pool[0].weight).toBeCloseTo(1);
	});
});

describe('pickDefaultPalette', () => {
	const entry = (hex: string, weight: number) => ({ hex, weight });

	it('skips near-duplicates of already-picked colors', () => {
		// Near-dupes must be mid-tone: OKLab's cube root stretches ΔE near black.
		const pool = [
			entry('#808080', 0.4),
			entry('#838383', 0.3), // nearly identical to the first
			entry('#ff0000', 0.1),
			entry('#00aa00', 0.1),
			entry('#0000ff', 0.05),
			entry('#ffffff', 0.05),
		];
		const picked = pickDefaultPalette(pool, 5);
		expect(picked).toEqual([
			'#808080',
			'#ff0000',
			'#00aa00',
			'#0000ff',
			'#ffffff',
		]);
	});

	it('backfills from skipped candidates when diversity runs out', () => {
		const pool = [
			entry('#808080', 0.5),
			entry('#828282', 0.3),
			entry('#848484', 0.2),
		];
		// One gray family leads with its middle color, then the two it
		// passed over as near-dupes come back in the order they were skipped.
		const picked = pickDefaultPalette(pool, 3);
		expect(picked).toEqual(['#828282', '#808080', '#848484']);
	});

	it('returns fewer colors than asked when the pool is small', () => {
		expect(pickDefaultPalette([entry('#123456', 1)], 5)).toEqual(['#123456']);
	});

	it('returns nothing for an empty pool', () => {
		expect(pickDefaultPalette([], 5)).toEqual([]);
	});

	// A forest photo: greens own three quarters of the frame, so picking
	// straight down the weight ranking would spend every slot on them.
	// The mid green sits nearest the family centroid, so it leads.
	const green = [at(140, 0.35), at(145, 0.55), at(150, 0.75)];
	const red = at(29, 0.55);
	const blue = at(265, 0.55);
	const forest = [
		entry(green[0], 0.3),
		entry(green[1], 0.25),
		entry(green[2], 0.2),
		entry(red, 0.15),
		entry(blue, 0.1),
	];

	it('gives every family a color before any family gets a second', () => {
		expect(pickDefaultPalette(forest, 3)).toEqual([green[1], red, blue]);
	});

	it('leads with the heaviest family, represented by its centroid', () => {
		expect(pickDefaultPalette(forest, 1)).toEqual([green[1]]);
	});

	it('spends leftover slots on the heaviest families, by weight', () => {
		expect(pickDefaultPalette(forest, 5)).toEqual([
			green[1],
			red,
			blue,
			green[0],
			green[2],
		]);
	});

	it('stands a family on its mass, not its heaviest fragment', () => {
		// Clustering split one bank of bark three ways while a small patch
		// of tan stayed whole, so the tan outweighs each slice of the bark
		// that dwarfs it. The palette should still open on bark.
		const bark = [at(58, 0.28), at(58, 0.34), at(58, 0.4)];
		const tan = at(70, 0.75);
		const pool = [
			entry(tan, 0.2),
			entry(bark[0], 0.15),
			entry(bark[1], 0.15),
			entry(bark[2], 0.15),
		];
		expect(bark).toContain(pickDefaultPalette(pool, 1)[0]);
	});

	it('still skips a family member too close to an existing pick', () => {
		const pool = [
			entry(at(140, 0.35), 0.4),
			entry(at(142, 0.36), 0.3), // same family, near-identical
			entry(red, 0.3),
		];
		const picked = pickDefaultPalette(pool, 3);
		expect(picked[1]).toBe(red);
		// The near-dupe only lands once diversity has run out.
		expect(picked).toHaveLength(3);
		expect(new Set(picked).size).toBe(3);
	});
});
