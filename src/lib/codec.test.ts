import { describe, expect, it } from 'vitest';
import { mulberry32 } from '$lib/extract/kmeans';
import { decodePalette, encodePalette } from './codec';

describe('palette codec', () => {
	it('encodes without # and joins with dashes', () => {
		expect(encodePalette(['#1a2b3c', '#FFCC00', '#000000'])).toBe(
			'1a2b3c-ffcc00-000000',
		);
	});

	it('round-trips random palettes losslessly', () => {
		const rng = mulberry32(2026);
		const randomHex = () =>
			`#${Math.floor(rng() * 0xffffff)
				.toString(16)
				.padStart(6, '0')}`;
		for (let run = 0; run < 200; run++) {
			const size = 3 + Math.floor(rng() * 6);
			const palette = Array.from({ length: size }, randomHex);
			const decoded = decodePalette(encodePalette(palette));
			expect(decoded).toEqual({ ok: true, colors: palette });
		}
	});

	it('accepts uppercase input', () => {
		expect(decodePalette('AABBCC-DDEEFF-112233')).toEqual({
			ok: true,
			colors: ['#aabbcc', '#ddeeff', '#112233'],
		});
	});

	it('rejects wrong segment counts', () => {
		expect(decodePalette('aabbcc-ddeeff').ok).toBe(false);
		expect(decodePalette(Array(9).fill('aabbcc').join('-')).ok).toBe(false);
		expect(decodePalette('').ok).toBe(false);
	});

	it('rejects malformed segments', () => {
		expect(decodePalette('aabbcc-ddeeff-11223').ok).toBe(false);
		expect(decodePalette('aabbcc-ddeeff-11223g').ok).toBe(false);
		expect(decodePalette('aabbcc--ddeeff-112233').ok).toBe(false);
	});
});
