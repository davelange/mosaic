import { describe, expect, it } from 'vitest';
import {
	assignFamily,
	familiesFromHexes,
	groupFamilies,
	hueArc,
	nameFamily,
	representative,
} from './family';
import { hexToOklab, oklabToOklch, oklchToHex } from './index';

/** A hex at a chosen OKLCH hue, mid-lightness and vivid unless overridden. */
const at = (h: number, L = 0.6, C = 0.15) => oklchToHex({ L, C, h });

const oklch = (hex: string) => oklabToOklch(hexToOklab(hex));

const entry = (hex: string, weight: number) => ({ hex, weight });

describe('nameFamily', () => {
	it('names dark muted warms brown, whatever their lightness', () => {
		expect(nameFamily(oklch('#6f4e37'))).toBe('brown'); // coffee
		expect(nameFamily(oklch('#a0522d'))).toBe('brown'); // sienna
		expect(nameFamily(oklch('#3b2417'))).toBe('brown'); // chocolate
		expect(nameFamily(oklch('#d2b48c'))).toBe('brown'); // tan
	});

	it('keeps vivid warms on their hue bucket', () => {
		expect(nameFamily(oklch('#ff7f00'))).toBe('orange');
		expect(nameFamily(oklch('#ff0000'))).toBe('red');
	});

	it('names pale washed warms cream', () => {
		expect(nameFamily(oklch('#f5deb3'))).toBe('cream'); // wheat
		expect(nameFamily(oklch('#fffdd0'))).toBe('cream');
	});

	it('names dark muted yellow-greens olive, not lime', () => {
		expect(nameFamily(oklch('#556b2f'))).toBe('olive');
		expect(nameFamily(oklch('#00ff00'))).toBe('green');
	});

	it('splits neutrals by lightness', () => {
		expect(nameFamily(oklch('#f5f5f5'))).toBe('white');
		expect(nameFamily(oklch('#808080'))).toBe('gray');
		expect(nameFamily(oklch('#111111'))).toBe('black');
	});
});

describe('hueArc', () => {
	it('measures the short way around the circle', () => {
		expect(hueArc(10, 350)).toBe(20);
		expect(hueArc(350, 10)).toBe(20);
		expect(hueArc(0, 180)).toBe(180);
		expect(hueArc(140, 140)).toBe(0);
	});
});

describe('groupFamilies', () => {
	it('merges neighbouring hues that a fixed bucket table would split', () => {
		// 128 is lime and 138 is green under HUE_BUCKETS, but they are the
		// same foliage to the eye — and to the family grouping.
		const families = groupFamilies([
			entry(at(128), 0.3),
			entry(at(133), 0.2),
			entry(at(138), 0.2),
		]);
		expect(families).toHaveLength(1);
		expect(families[0].members).toHaveLength(3);
	});

	it('keeps hues further apart than the arc in separate families', () => {
		const families = groupFamilies([
			entry(at(145), 0.4), // green
			entry(at(200), 0.3), // cyan
			entry(at(29), 0.3), // red
		]);
		expect(families).toHaveLength(3);
		expect(families.map((f) => f.name).sort()).toEqual([
			'cyan',
			'green',
			'red',
		]);
	});

	it('groups neutrals by lightness, with no hue', () => {
		const families = groupFamilies([
			entry('#fafafa', 0.4),
			entry('#f0f0f0', 0.3),
			entry('#1a1a1a', 0.3),
		]);
		expect(families.map((f) => f.name)).toEqual(['white', 'black']);
		expect(families[0].members).toHaveLength(2);
		expect(families.every((f) => f.hue === null)).toBe(true);
	});

	it('sorts families heaviest first and sums their weights', () => {
		// Red is the single heaviest color, but the two greens outweigh it
		// together — families rank by their summed weight, not their anchor.
		const families = groupFamilies([
			entry(at(145), 0.12),
			entry(at(29), 0.25),
			entry(at(150), 0.18),
		]);
		expect(families[0].name).toBe('green');
		expect(families[0].weight).toBeCloseTo(0.3);
		expect(families[1].name).toBe('red');
		expect(families[1].weight).toBeCloseTo(0.25);
	});

	it('orders members heaviest first and keeps their input index', () => {
		const families = groupFamilies([
			entry(at(145), 0.1),
			entry(at(29), 0.3),
			entry(at(150), 0.2),
		]);
		const green = families.find((f) => f.name === 'green');
		expect(green?.members.map((m) => m.index)).toEqual([2, 0]);
	});

	it('lets the dominant color anchor the family hue', () => {
		// The heavy 140 anchors; the light 160 joins it rather than the
		// reverse, so the centroid stays close to the dominant color.
		const families = groupFamilies([entry(at(140), 0.9), entry(at(160), 0.1)]);
		expect(families).toHaveLength(1);
		expect(families[0].hue).toBeGreaterThan(138);
		expect(families[0].hue).toBeLessThan(145);
	});

	it('disambiguates families that name the same', () => {
		// Both land in the wide 235–275 blue bucket, but 34° apart.
		const families = groupFamilies([entry(at(238), 0.6), entry(at(272), 0.4)]);
		expect(families.map((f) => f.name)).toEqual(['blue', 'blue-2']);
	});

	it('returns a gamut-mapped centroid hex per family', () => {
		const families = groupFamilies([entry(at(145), 0.5), entry(at(150), 0.5)]);
		expect(families[0].hex).toMatch(/^#[0-9a-f]{6}$/);
		expect(oklch(families[0].hex).h).toBeGreaterThan(144);
		expect(oklch(families[0].hex).h).toBeLessThan(151);
	});

	it('counts entries equally when no weights are given', () => {
		const families = groupFamilies([
			entry(at(145), 0),
			entry(at(150), 0),
			entry(at(29), 0),
		]);
		expect(families[0].name).toBe('green');
		expect(families[0].weight).toBe(2);
		expect(families[1].weight).toBe(1);
	});

	it('returns nothing for an empty input', () => {
		expect(groupFamilies([])).toEqual([]);
	});
});

describe('representative', () => {
	it('picks the member nearest the centroid, not the heaviest', () => {
		// One region split three ways plus a whole, lighter patch that
		// outweighs each slice on its own.
		const family = groupFamilies([
			entry(at(58, 0.75), 0.2),
			entry(at(58, 0.28), 0.15),
			entry(at(58, 0.34), 0.15),
			entry(at(58, 0.4), 0.15),
		])[0];
		expect(family.members[0].hex).toBe(at(58, 0.75)); // heaviest
		expect(representative(family).hex).not.toBe(at(58, 0.75));
		expect(oklch(representative(family).hex).L).toBeLessThan(0.5);
	});

	it('returns the only member of a single-color family', () => {
		const family = groupFamilies([entry(at(145), 1)])[0];
		expect(representative(family).hex).toBe(at(145));
	});
});

describe('familiesFromHexes', () => {
	it('weights each color equally, so weight is a member count', () => {
		const families = familiesFromHexes([at(145), at(150), at(29)]);
		expect(families[0].name).toBe('green');
		expect(families[0].weight).toBe(2);
		expect(families[1].weight).toBe(1);
	});
});

describe('assignFamily', () => {
	const families = groupFamilies([
		entry(at(145), 0.5),
		entry(at(29), 0.3),
		entry('#f5f5f5', 0.2),
	]);

	it('places a color in the family whose hue it sits nearest', () => {
		expect(families[assignFamily(at(150), families)].name).toBe('green');
		expect(families[assignFamily(at(35), families)].name).toBe('red');
	});

	it('places a color that has drifted off its original hex', () => {
		// Same family even though this exact hex was never in the pool.
		expect(families[assignFamily(at(155, 0.3, 0.08), families)].name).toBe(
			'green',
		);
	});

	it('routes a neutral to the matching neutral family', () => {
		expect(families[assignFamily('#fbfbfb', families)].name).toBe('white');
		expect(assignFamily('#808080', families)).toBe(-1);
	});

	it('reports no family when nothing is close enough', () => {
		expect(assignFamily(at(265), families)).toBe(-1);
	});
});
