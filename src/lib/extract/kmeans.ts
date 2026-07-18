import type { Oklab } from '$lib/color';

/** Deterministic PRNG so extraction (and its tests) are reproducible. */
export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a += 0x6d2b79f5;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export interface Cluster {
	center: Oklab;
	count: number;
}

const MAX_ITERATIONS = 16;
const CONVERGENCE = 1e-4;

export function kmeans(
	points: Oklab[],
	k: number,
	rng: () => number,
): Cluster[] {
	if (points.length === 0 || k <= 0) return [];
	const centers = initCenters(points, Math.min(k, points.length), rng);
	const assignment = new Array<number>(points.length).fill(0);

	for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
		for (let i = 0; i < points.length; i++) {
			assignment[i] = nearest(centers, points[i]);
		}
		const sums = centers.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
		for (let i = 0; i < points.length; i++) {
			const sum = sums[assignment[i]];
			const point = points[i];
			sum.L += point.L;
			sum.a += point.a;
			sum.b += point.b;
			sum.n++;
		}
		let moved = 0;
		for (let c = 0; c < centers.length; c++) {
			if (sums[c].n === 0) continue;
			const next = {
				L: sums[c].L / sums[c].n,
				a: sums[c].a / sums[c].n,
				b: sums[c].b / sums[c].n,
			};
			moved = Math.max(moved, dist2(centers[c], next));
			centers[c] = next;
		}
		if (moved < CONVERGENCE * CONVERGENCE) break;
	}

	const counts = new Array<number>(centers.length).fill(0);
	for (const point of points) counts[nearest(centers, point)]++;
	return centers
		.map((center, i) => ({ center, count: counts[i] }))
		.filter((cluster) => cluster.count > 0);
}

function dist2(x: Oklab, y: Oklab): number {
	return (x.L - y.L) ** 2 + (x.a - y.a) ** 2 + (x.b - y.b) ** 2;
}

function nearest(centers: Oklab[], point: Oklab): number {
	let best = 0;
	let bestDist = Number.POSITIVE_INFINITY;
	for (let c = 0; c < centers.length; c++) {
		const d = dist2(centers[c], point);
		if (d < bestDist) {
			bestDist = d;
			best = c;
		}
	}
	return best;
}

/** k-means++ seeding: spread initial centers by distance-weighted sampling. */
function initCenters(points: Oklab[], k: number, rng: () => number): Oklab[] {
	const centers = [points[Math.floor(rng() * points.length)]];
	const distances = new Array<number>(points.length);
	while (centers.length < k) {
		let total = 0;
		for (let i = 0; i < points.length; i++) {
			let best = Number.POSITIVE_INFINITY;
			for (const center of centers)
				best = Math.min(best, dist2(center, points[i]));
			distances[i] = best;
			total += best;
		}
		if (total === 0) break; // every point already coincides with a center
		let target = rng() * total;
		let chosen = points.length - 1;
		for (let i = 0; i < points.length; i++) {
			target -= distances[i];
			if (target <= 0) {
				chosen = i;
				break;
			}
		}
		centers.push(points[chosen]);
	}
	return centers.map((c) => ({ ...c }));
}
