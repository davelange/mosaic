import type { PoolEntry } from '$lib/types';

/**
 * Tracer-bullet quantizer: bucket pixels to 4 bits per channel and count.
 * Replaced by OKLab k-means in the real extractor.
 */
export function naivePool(
	pixels: Uint8ClampedArray,
	size: number,
): PoolEntry[] {
	const counts = new Map<number, number>();
	let total = 0;
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] < 128) continue;
		const key =
			((pixels[i] >> 4) << 8) |
			((pixels[i + 1] >> 4) << 4) |
			(pixels[i + 2] >> 4);
		counts.set(key, (counts.get(key) ?? 0) + 1);
		total++;
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, size)
		.map(([key, count]) => ({ hex: keyToHex(key), weight: count / total }));
}

function keyToHex(key: number): string {
	const channel = (nibble: number) =>
		(nibble * 17).toString(16).padStart(2, '0');
	return `#${channel((key >> 8) & 0xf)}${channel((key >> 4) & 0xf)}${channel(key & 0xf)}`;
}
