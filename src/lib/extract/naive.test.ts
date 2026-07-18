import { describe, expect, it } from 'vitest';
import { naivePool } from './naive';

function pixelsOf(
	colors: Array<[number, number, number, number]>,
): Uint8ClampedArray {
	return new Uint8ClampedArray(colors.flat());
}

describe('naivePool', () => {
	it('ranks colors by pixel count', () => {
		const pixels = pixelsOf([
			[255, 0, 0, 255],
			[255, 0, 0, 255],
			[0, 0, 255, 255],
		]);
		const pool = naivePool(pixels, 5);
		expect(pool[0].hex).toBe('#ff0000');
		expect(pool[1].hex).toBe('#0000ff');
		expect(pool[0].weight).toBeCloseTo(2 / 3);
	});

	it('ignores transparent pixels', () => {
		const pixels = pixelsOf([
			[0, 255, 0, 255],
			[255, 0, 0, 0],
		]);
		const pool = naivePool(pixels, 5);
		expect(pool).toHaveLength(1);
		expect(pool[0].hex).toBe('#00ff00');
	});
});
