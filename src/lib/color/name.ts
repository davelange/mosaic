import { hexToOklab, oklabToOklch } from './index';

/** OKLCH chroma below which a color reads as neutral gray. */
export const GRAY_CHROMA_THRESHOLD = 0.03;

/**
 * Hue bucket boundaries as [hueStartDegrees, name] pairs, sorted by start.
 * Each bucket runs from its start up to the next entry's start; the last
 * bucket wraps around 360 back to the first entry's start. Anchored so
 * canonical sRGB hexes land where expected: #ff0000 (h≈29) → red,
 * #ffff00 (h≈110) → yellow, #00ff00 (h≈143) → green, #00ffff (h≈195) →
 * cyan, #0000ff (h≈264) → blue, #ff00ff (h≈328) → purple.
 */
export const HUE_BUCKETS: readonly [number, string][] = [
	[10, 'red'],
	[40, 'orange'],
	[62, 'amber'],
	[85, 'yellow'],
	[115, 'lime'],
	[135, 'green'],
	[160, 'teal'],
	[190, 'cyan'],
	[235, 'blue'],
	[275, 'violet'],
	[300, 'purple'],
	[330, 'pink'],
];

/** The {@link HUE_BUCKETS} name containing an OKLCH hue in degrees. */
export function hueBucket(h: number): string {
	for (let i = HUE_BUCKETS.length - 1; i >= 0; i--) {
		if (h >= HUE_BUCKETS[i][0]) return HUE_BUCKETS[i][1];
	}
	// Below the first boundary: wrap around into the last bucket.
	return HUE_BUCKETS[HUE_BUCKETS.length - 1][1];
}

/**
 * Name a hex color after its OKLCH hue bucket, or "gray" when chroma is
 * too low for the hue to be meaningful. Cosmetic only — used for slugs in
 * exports, never shown in place of the hex.
 */
export function nameColor(hex: string): string {
	const { C, h } = oklabToOklch(hexToOklab(hex));
	if (C < GRAY_CHROMA_THRESHOLD) return 'gray';
	return hueBucket(h);
}

/**
 * Name each color in a palette, deduping repeated buckets with -2, -3, …
 * suffixes in input order. Slugs are lowercase and safe for CSS custom
 * property names.
 */
export function namePalette(hexes: string[]): string[] {
	const counts = new Map<string, number>();
	return hexes.map((hex) => {
		const name = nameColor(hex);
		const count = (counts.get(name) ?? 0) + 1;
		counts.set(name, count);
		return count === 1 ? name : `${name}-${count}`;
	});
}
