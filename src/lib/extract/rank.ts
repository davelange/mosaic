import { deltaE, hexToOklab, oklabToHex } from '$lib/color';
import type { PoolEntry } from '$lib/types';
import type { Cluster } from './kmeans';

/**
 * Minimum OKLab ΔE between default-palette picks. Empirical; tune on real
 * photos.
 */
export const DIVERSITY_THRESHOLD = 0.1;

export function poolFromClusters(clusters: Cluster[]): PoolEntry[] {
	const total = clusters.reduce((sum, cluster) => sum + cluster.count, 0);
	if (total === 0) return [];
	const merged = new Map<string, number>();
	for (const cluster of clusters) {
		const hex = oklabToHex(cluster.center);
		merged.set(hex, (merged.get(hex) ?? 0) + cluster.count);
	}
	return [...merged.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([hex, count]) => ({ hex, weight: count / total }));
}

/**
 * Pick the default palette: greedy by weight, skipping candidates within
 * ΔE `threshold` of an already-picked color. If the diversity filter leaves
 * fewer than `count` picks, backfill from the skipped candidates in rank
 * order.
 */
export function pickDefaultPalette(
	pool: PoolEntry[],
	count: number,
	threshold = DIVERSITY_THRESHOLD,
): string[] {
	const picked: string[] = [];
	const skipped: string[] = [];
	for (const entry of pool) {
		if (picked.length >= count) break;
		const lab = hexToOklab(entry.hex);
		const distinct = picked.every(
			(hex) => deltaE(hexToOklab(hex), lab) >= threshold,
		);
		(distinct ? picked : skipped).push(entry.hex);
	}
	for (const hex of skipped) {
		if (picked.length >= count) break;
		picked.push(hex);
	}
	return picked;
}
