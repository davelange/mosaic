import { describe, expect, it } from 'vitest';
import { nameColor, namePalette } from './name';

describe('nameColor', () => {
	it('buckets canonical sRGB primaries and secondaries', () => {
		expect(nameColor('#ff0000')).toBe('red');
		expect(nameColor('#ff8000')).toBe('orange');
		expect(nameColor('#ffff00')).toBe('yellow');
		expect(nameColor('#00ff00')).toBe('green');
		expect(nameColor('#00ffff')).toBe('cyan');
		expect(nameColor('#0000ff')).toBe('blue');
		expect(nameColor('#ff00ff')).toBe('purple');
	});

	it('buckets representative in-between hues', () => {
		expect(nameColor('#dc2626')).toBe('red');
		expect(nameColor('#f97316')).toBe('orange');
		expect(nameColor('#ffbf00')).toBe('amber');
		expect(nameColor('#84cc16')).toBe('lime');
		expect(nameColor('#22c55e')).toBe('green');
		expect(nameColor('#14b8a6')).toBe('teal');
		expect(nameColor('#06b6d4')).toBe('cyan');
		expect(nameColor('#3b82f6')).toBe('blue');
		expect(nameColor('#8b5cf6')).toBe('violet');
		expect(nameColor('#a855f7')).toBe('purple');
		expect(nameColor('#ec4899')).toBe('pink');
	});

	it('handles hue wrap-around near 0 degrees', () => {
		// #ff0080 sits at OKLCH hue ~2.5, inside the wrapped pink bucket.
		expect(nameColor('#ff0080')).toBe('pink');
	});

	it('names low-chroma colors gray', () => {
		expect(nameColor('#808080')).toBe('gray');
		expect(nameColor('#1a1a1a')).toBe('gray');
		expect(nameColor('#f5f5f5')).toBe('gray');
		expect(nameColor('#000000')).toBe('gray');
		expect(nameColor('#ffffff')).toBe('gray');
	});

	it('accepts hex with or without the # prefix', () => {
		expect(nameColor('ff0000')).toBe('red');
	});

	it('returns lowercase CSS-safe names for every bucket', () => {
		const hexes = [
			'#ff0000',
			'#ff8000',
			'#ffbf00',
			'#ffff00',
			'#84cc16',
			'#00ff00',
			'#14b8a6',
			'#00ffff',
			'#0000ff',
			'#8b5cf6',
			'#ff00ff',
			'#ec4899',
			'#808080',
		];
		for (const hex of hexes) {
			expect(nameColor(hex)).toMatch(/^[a-z][a-z0-9-]*$/);
		}
	});
});

describe('namePalette', () => {
	it('names distinct buckets without suffixes', () => {
		expect(namePalette(['#ff0000', '#00ff00', '#0000ff'])).toEqual([
			'red',
			'green',
			'blue',
		]);
	});

	it('dedupes repeated buckets with -2, -3 suffixes in order', () => {
		expect(namePalette(['#ff0000', '#dc2626', '#0000ff', '#f43f5e'])).toEqual([
			'red',
			'red-2',
			'blue',
			'red-3',
		]);
	});

	it('dedupes grays too', () => {
		expect(namePalette(['#1a1a1a', '#808080', '#f5f5f5'])).toEqual([
			'gray',
			'gray-2',
			'gray-3',
		]);
	});

	it('returns an empty array for an empty palette', () => {
		expect(namePalette([])).toEqual([]);
	});

	it('yields unique lowercase CSS-safe slugs', () => {
		const slugs = namePalette([
			'#ff0000',
			'#ff0000',
			'#808080',
			'#ffffff',
			'#3b82f6',
		]);
		expect(new Set(slugs).size).toBe(slugs.length);
		for (const slug of slugs) {
			expect(slug).toMatch(/^[a-z][a-z0-9-]*$/);
		}
	});
});
