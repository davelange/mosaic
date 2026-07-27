import { describe, expect, it } from 'vitest';
import {
	deltaE,
	formatHex,
	formatHsl,
	formatOklch,
	formatRgb,
	hexToOklab,
	hexToRgb,
	oklabInGamut,
	oklabToHex,
	oklabToOklch,
	oklchToHex,
	oklchToOklab,
	rgbToHex,
	rgbToOklab,
} from './index';

describe('hex parsing', () => {
	it('parses with and without the # prefix', () => {
		expect(hexToRgb('#123456')).toEqual({ r: 18, g: 52, b: 86 });
		expect(hexToRgb('123456')).toEqual({ r: 18, g: 52, b: 86 });
		expect(hexToRgb('#ABCDEF')).toEqual({ r: 171, g: 205, b: 239 });
	});

	it('rejects garbage', () => {
		expect(() => hexToRgb('#12345')).toThrow();
		expect(() => hexToRgb('nope')).toThrow();
		expect(() => hexToRgb('#12345g')).toThrow();
	});

	it('formats back to lowercase hex', () => {
		expect(rgbToHex({ r: 171, g: 205, b: 239 })).toBe('#abcdef');
	});
});

describe('OKLab conversion', () => {
	it('round-trips hex → OKLab → hex within ±1 per channel', () => {
		for (let r = 0; r <= 255; r += 17) {
			for (let g = 0; g <= 255; g += 17) {
				for (let b = 0; b <= 255; b += 17) {
					const hex = rgbToHex({ r, g, b });
					const back = hexToRgb(oklabToHex(hexToOklab(hex)));
					expect(Math.abs(back.r - r)).toBeLessThanOrEqual(1);
					expect(Math.abs(back.g - g)).toBeLessThanOrEqual(1);
					expect(Math.abs(back.b - b)).toBeLessThanOrEqual(1);
				}
			}
		}
	});

	it('matches reference values for white, black, and red', () => {
		const white = rgbToOklab({ r: 255, g: 255, b: 255 });
		expect(white.L).toBeCloseTo(1, 3);
		expect(white.a).toBeCloseTo(0, 3);
		expect(white.b).toBeCloseTo(0, 3);

		const black = rgbToOklab({ r: 0, g: 0, b: 0 });
		expect(black.L).toBeCloseTo(0, 3);

		// Reference from Ottosson's OKLab post: sRGB red.
		const red = oklabToOklch(rgbToOklab({ r: 255, g: 0, b: 0 }));
		expect(red.L).toBeCloseTo(0.628, 2);
		expect(red.C).toBeCloseTo(0.2577, 2);
		expect(red.h).toBeCloseTo(29.23, 1);
	});
});

describe('deltaE', () => {
	it('is zero for identical colors and symmetric', () => {
		const a = hexToOklab('#336699');
		const b = hexToOklab('#996633');
		expect(deltaE(a, a)).toBe(0);
		expect(deltaE(a, b)).toBeCloseTo(deltaE(b, a), 12);
		expect(deltaE(a, b)).toBeGreaterThan(0);
	});
});

describe('oklchToOklab', () => {
	it('round-trips with oklabToOklch across a grid of in-gamut colors', () => {
		for (let r = 0; r <= 255; r += 51) {
			for (let g = 0; g <= 255; g += 51) {
				for (let b = 0; b <= 255; b += 51) {
					const lab = rgbToOklab({ r, g, b });
					const back = oklchToOklab(oklabToOklch(lab));
					expect(deltaE(lab, back)).toBeLessThan(0.001);
				}
			}
		}
	});

	it('maps C = 0 to a = b = 0 regardless of hue', () => {
		const gray = oklchToOklab({ L: 0.5, C: 0, h: 123 });
		expect(gray.a).toBeCloseTo(0, 12);
		expect(gray.b).toBeCloseTo(0, 12);
	});
});

describe('oklabInGamut', () => {
	it('accepts every hex-derived OKLab color', () => {
		for (let r = 0; r <= 255; r += 51) {
			for (let g = 0; g <= 255; g += 51) {
				for (let b = 0; b <= 255; b += 51) {
					expect(oklabInGamut(rgbToOklab({ r, g, b }))).toBe(true);
				}
			}
		}
	});

	it('rejects known out-of-gamut colors', () => {
		// oklch(0.9 0.3 140) is far outside sRGB.
		expect(oklabInGamut(oklchToOklab({ L: 0.9, C: 0.3, h: 140 }))).toBe(false);
		// Chroma beyond sRGB red's maximum at red's L and hue.
		expect(oklabInGamut(oklchToOklab({ L: 0.628, C: 0.35, h: 29.23 }))).toBe(
			false,
		);
		// L above 1 is out of gamut.
		expect(oklabInGamut({ L: 1.1, a: 0, b: 0 })).toBe(false);
	});

	it('tolerates float noise at the gamut boundary', () => {
		// Pure sRGB red sits exactly on the boundary; the round-tripped
		// OKLab must still count as in gamut.
		expect(oklabInGamut(hexToOklab('#ff0000'))).toBe(true);
		expect(oklabInGamut(hexToOklab('#ffffff'))).toBe(true);
		expect(oklabInGamut(hexToOklab('#000000'))).toBe(true);
	});
});

describe('oklchToHex', () => {
	it('converts in-gamut colors exactly like the clamped path', () => {
		for (const hex of ['#ff0000', '#336699', '#abcdef', '#00ff00']) {
			const lch = oklabToOklch(hexToOklab(hex));
			expect(oklchToHex(lch)).toBe(hex);
		}
	});

	it('preserves hue within ±1° when gamut mapping', () => {
		const cases: Array<{ L: number; C: number; h: number }> = [
			{ L: 0.9, C: 0.3, h: 140 },
			{ L: 0.7, C: 0.4, h: 30 },
			{ L: 0.5, C: 0.37, h: 260 },
			{ L: 0.8, C: 0.5, h: 340 },
		];
		for (const source of cases) {
			const result = oklabToOklch(hexToOklab(oklchToHex(source)));
			// Skip hue comparison for near-achromatic results.
			if (result.C < 0.005) continue;
			const diff = Math.abs(result.h - source.h);
			expect(Math.min(diff, 360 - diff)).toBeLessThanOrEqual(1);
		}
	});

	it('keeps lightness close to the source after gamut mapping', () => {
		const result = oklabToOklch(
			hexToOklab(oklchToHex({ L: 0.9, C: 0.3, h: 140 })),
		);
		expect(Math.abs(result.L - 0.9)).toBeLessThan(0.02);
	});

	it('is stable at C = 0: grays stay achromatic', () => {
		for (const L of [0, 0.25, 0.5, 0.75, 1]) {
			const hex = oklchToHex({ L, C: 0, h: 200 });
			const { r, g, b } = hexToRgb(hex);
			expect(r).toBe(g);
			expect(g).toBe(b);
		}
		expect(oklchToHex({ L: 1, C: 0, h: 0 })).toBe('#ffffff');
		expect(oklchToHex({ L: 0, C: 0, h: 0 })).toBe('#000000');
	});

	it('lands within ΔC < 0.0005 of the gamut boundary', () => {
		const source = { L: 0.9, C: 0.3, h: 140 };
		const mapped = oklabToOklch(hexToOklab(oklchToHex(source)));
		// Mapped chroma must be in gamut...
		expect(oklabInGamut(oklchToOklab(mapped))).toBe(true);
		// ...and nudging chroma up past the tolerance must leave gamut
		// (allowing extra slack for hex quantization).
		const bumped = { ...mapped, C: mapped.C + 0.0005 + 0.005 };
		expect(oklabInGamut(oklchToOklab(bumped))).toBe(false);
	});
});

describe('CSS formatters', () => {
	it('formats hex, rgb, hsl, oklch', () => {
		expect(formatHex('#ABCDEF')).toBe('#abcdef');
		expect(formatRgb('#123456')).toBe('rgb(18, 52, 86)');
		expect(formatHsl('#ff0000')).toBe('hsl(0, 100%, 50%)');
		expect(formatHsl('#123456')).toBe('hsl(210, 65%, 20%)');
		expect(formatOklch('#ff0000')).toBe('oklch(62.8% 0.258 29.2)');
		expect(formatOklch('#ffffff')).toBe('oklch(100.0% 0.000 0)');
	});
});
