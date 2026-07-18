import { describe, expect, it } from 'vitest';
import { hexToOklab } from '$lib/color';
import { pickDefaultPalette, poolFromClusters } from './rank';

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
		const picked = pickDefaultPalette(pool, 3);
		expect(picked).toEqual(['#808080', '#828282', '#848484']);
	});

	it('returns fewer colors than asked when the pool is small', () => {
		expect(pickDefaultPalette([entry('#123456', 1)], 5)).toEqual(['#123456']);
	});
});
