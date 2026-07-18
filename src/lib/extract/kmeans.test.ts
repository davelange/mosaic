import { describe, expect, it } from 'vitest';
import type { Oklab } from '$lib/color';
import { kmeans, mulberry32 } from './kmeans';

/** Three tight, well-separated OKLab groups with seeded jitter. */
function syntheticPoints(): {
	points: Oklab[];
	groups: Oklab[];
	sizes: number[];
} {
	const groups: Oklab[] = [
		{ L: 0.2, a: 0.1, b: 0.0 },
		{ L: 0.5, a: -0.1, b: 0.1 },
		{ L: 0.8, a: 0.0, b: -0.1 },
	];
	const sizes = [300, 200, 100];
	const jitter = mulberry32(42);
	const points: Oklab[] = [];
	groups.forEach((center, g) => {
		for (let i = 0; i < sizes[g]; i++) {
			points.push({
				L: center.L + (jitter() - 0.5) * 0.01,
				a: center.a + (jitter() - 0.5) * 0.01,
				b: center.b + (jitter() - 0.5) * 0.01,
			});
		}
	});
	return { points, groups, sizes };
}

describe('kmeans', () => {
	it('recovers well-separated clusters with correct sizes', () => {
		const { points, groups, sizes } = syntheticPoints();
		const clusters = kmeans(points, 3, mulberry32(1));
		expect(clusters).toHaveLength(3);
		const byCount = [...clusters].sort((a, b) => b.count - a.count);
		expect(byCount.map((c) => c.count)).toEqual(sizes);
		byCount.forEach((cluster, i) => {
			const expected = groups[i];
			expect(cluster.center.L).toBeCloseTo(expected.L, 2);
			expect(cluster.center.a).toBeCloseTo(expected.a, 2);
			expect(cluster.center.b).toBeCloseTo(expected.b, 2);
		});
	});

	it('is deterministic for a fixed seed', () => {
		const { points } = syntheticPoints();
		const first = kmeans(points, 5, mulberry32(7));
		const second = kmeans(points, 5, mulberry32(7));
		expect(second).toEqual(first);
	});

	it('caps cluster count at the number of points and drops empties', () => {
		const points: Oklab[] = [
			{ L: 0.1, a: 0, b: 0 },
			{ L: 0.9, a: 0, b: 0 },
		];
		const clusters = kmeans(points, 20, mulberry32(3));
		expect(clusters.length).toBeLessThanOrEqual(2);
		expect(clusters.reduce((sum, c) => sum + c.count, 0)).toBe(2);
	});

	it('handles empty input', () => {
		expect(kmeans([], 5, mulberry32(1))).toEqual([]);
	});
});
