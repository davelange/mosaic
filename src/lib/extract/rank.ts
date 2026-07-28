import { deltaE, hexToOklab, type Oklab, oklabToHex } from '$lib/color';
import { groupFamilies, representative } from '$lib/color/family';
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
 * Pick the default palette by color family, round-robin.
 *
 * Families are visited heaviest first and each contributes its
 * {@link representative} before any family contributes a second color, so
 * the opening palette covers what the image actually holds. Picking straight
 * down the weight ranking instead hands every slot to whichever family
 * dominates the frame — five greens off a forest photo, the one red never
 * surfacing — and makes the choice of *which* green look arbitrary.
 *
 * Later rounds fall back to weight order within each family.
 *
 * Candidates within ΔE `threshold` of an existing pick are still skipped, so
 * a family's second and third members have to earn their slot. If that
 * leaves fewer than `count` picks, the skipped candidates backfill in the
 * order they were passed over.
 */
export function pickDefaultPalette(
	pool: PoolEntry[],
	count: number,
	threshold = DIVERSITY_THRESHOLD,
): string[] {
	// Each family offers its representative first, then the rest by weight.
	const families = groupFamilies(pool).map((family) => {
		const first = representative(family);
		return [first, ...family.members.filter((m) => m !== first)];
	});
	const picked: string[] = [];
	const skipped: string[] = [];
	const labs: Oklab[] = [];

	const consider = (hex: string) => {
		const lab = hexToOklab(hex);
		if (labs.every((picked) => deltaE(picked, lab) >= threshold)) {
			picked.push(hex);
			labs.push(lab);
		} else {
			skipped.push(hex);
		}
	};

	const deepest = Math.max(0, ...families.map((members) => members.length));
	for (let round = 0; round < deepest && picked.length < count; round++) {
		for (const members of families) {
			if (picked.length >= count) break;
			const member = members[round];
			if (member) consider(member.hex);
		}
	}
	for (const hex of skipped) {
		if (picked.length >= count) break;
		picked.push(hex);
	}
	return picked;
}
