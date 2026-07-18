import { describe, expect, it } from 'vitest';
import {
	deltaE,
	formatHex,
	formatHsl,
	formatOklch,
	formatRgb,
	hexToOklab,
	hexToRgb,
	oklabToHex,
	oklabToOklch,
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
