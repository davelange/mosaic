import type { PoolEntry } from '$lib/types';
import {
	deltaE,
	hexToOklab,
	type Oklch,
	oklabToOklch,
	oklchToHex,
} from './index';
import { GRAY_CHROMA_THRESHOLD, hueBucket } from './name';

/**
 * Hue arc, in degrees, within which two colors join the same family.
 * Wide enough that an image's foliage doesn't split across the lime/green
 * bucket boundary, narrow enough to keep green and teal apart.
 */
export const FAMILY_ARC = 25;

/** Neutral lightness cuts: above is white, below is black, between is gray. */
const NEUTRAL_LIGHT = 0.9;
const NEUTRAL_DARK = 0.3;

/**
 * Brown, cream and olive are not hues — they are a muted warm, a pale warm
 * and a dark yellow-green, each sharing its hue bucket with a far more
 * vivid color. Naming them takes lightness and chroma on top of the bucket:
 * brown and amber differ only in chroma, tan and brown only in lightness.
 */
const BROWN_BUCKETS = new Set(['red', 'orange', 'amber', 'yellow']);
const OLIVE_BUCKETS = new Set(['yellow', 'lime']);
const MUTED_MAX_C = 0.13;
const PALE_MIN_L = 0.82;
const CREAM_MAX_C = 0.07;
const OLIVE_MAX_L = 0.62;

export interface FamilyMember extends PoolEntry {
	/** Position of this entry in the input array. */
	index: number;
}

export interface ColorFamily {
	/** Display name, deduped across families with -2, -3, … suffixes. */
	name: string;
	/** Weighted mean hue in degrees; null when the family is neutral. */
	hue: number | null;
	/** The family's weighted centroid, gamut-mapped to a hex. */
	hex: string;
	/** Members, heaviest first. */
	members: FamilyMember[];
	/** Summed member weight — the member count for an unweighted input. */
	weight: number;
}

/**
 * Name an OKLCH color as a color family: a hue bucket, refined to brown or
 * cream for dark/pale warms, or a neutral when chroma is too low for hue to
 * mean anything. Distinct from {@link nameColor}, which stays purely
 * hue-based because it keys export slugs.
 */
export function nameFamily({ L, C, h }: Oklch): string {
	if (C < GRAY_CHROMA_THRESHOLD) return neutralName(L);
	const bucket = hueBucket(h);
	if (C > MUTED_MAX_C) return bucket;
	if (L >= PALE_MIN_L) {
		return BROWN_BUCKETS.has(bucket) && C <= CREAM_MAX_C ? 'cream' : bucket;
	}
	// Yellow sits in both sets: dark and muted, it reads olive before brown.
	if (OLIVE_BUCKETS.has(bucket) && L <= OLIVE_MAX_L) return 'olive';
	return BROWN_BUCKETS.has(bucket) ? 'brown' : bucket;
}

function neutralName(L: number): string {
	if (L >= NEUTRAL_LIGHT) return 'white';
	if (L <= NEUTRAL_DARK) return 'black';
	return 'gray';
}

/** Shortest distance between two hues in degrees, 0–180. */
export function hueArc(a: number, b: number): number {
	const d = Math.abs(a - b) % 360;
	return d > 180 ? 360 - d : d;
}

/**
 * A family under construction: weighted sums of the chroma vector and
 * lightness, from which the centroid falls out at the end.
 */
interface Bucket {
	/** Fixed name for neutral buckets; null when named from the centroid. */
	name: string | null;
	members: FamilyMember[];
	weight: number;
	sumL: number;
	x: number;
	y: number;
	/** Centroid fallback when every member carries zero weight. */
	seed: Oklch;
}

/**
 * Group colors into families by hue proximity.
 *
 * Entries are visited heaviest first, so dominant colors anchor families and
 * lesser ones join the nearest anchor within {@link FAMILY_ARC} — a running,
 * weight-driven agglomeration rather than fixed hue slots, so a family comes
 * out as "the greens in this image" instead of whatever straddles a boundary.
 * Neutrals bypass hue entirely and group by lightness into white/gray/black.
 *
 * The result is sorted heaviest family first, with duplicate names
 * disambiguated by -2, -3, … suffixes in that order.
 */
export function groupFamilies(entries: PoolEntry[]): ColorFamily[] {
	// With no weights to go on (a bare palette), every entry counts equally.
	const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0);
	const weigh = (e: PoolEntry) => (total > 0 ? Math.max(0, e.weight) : 1);

	const ordered = entries
		.map((entry, index) => ({ entry, index }))
		.sort((a, b) => weigh(b.entry) - weigh(a.entry) || a.index - b.index);

	const chromatic: Bucket[] = [];
	const neutral = new Map<string, Bucket>();

	for (const { entry, index } of ordered) {
		const oklch = oklabToOklch(hexToOklab(entry.hex));
		const member: FamilyMember = { ...entry, index };
		const w = weigh(entry);

		if (oklch.C < GRAY_CHROMA_THRESHOLD) {
			const name = neutralName(oklch.L);
			const bucket = neutral.get(name) ?? newBucket(name, oklch);
			neutral.set(name, bucket);
			add(bucket, member, oklch, w);
			continue;
		}

		let nearest: Bucket | null = null;
		let nearestArc = FAMILY_ARC;
		for (const bucket of chromatic) {
			const arc = hueArc(centroid(bucket).h, oklch.h);
			if (arc <= nearestArc) {
				nearest = bucket;
				nearestArc = arc;
			}
		}
		if (!nearest) {
			nearest = newBucket(null, oklch);
			chromatic.push(nearest);
		}
		add(nearest, member, oklch, w);
	}

	const families = [...chromatic, ...neutral.values()]
		.map(toFamily)
		.sort(
			(a, b) => b.weight - a.weight || a.members[0].index - b.members[0].index,
		);
	return dedupeNames(families);
}

/**
 * The member that best stands for its family: the one nearest the family's
 * centroid, not the heaviest.
 *
 * Weight alone is unreliable here. Clustering splits a large smooth region —
 * a bank of tree bark shading from light to dark — across several clusters,
 * while a small uniform patch stays whole, so the patch can outweigh every
 * individual slice of the region that dwarfs it. Distance to the centroid
 * reads the family's mass instead of its fragments.
 */
export function representative(family: ColorFamily): FamilyMember {
	const center = hexToOklab(family.hex);
	let best = family.members[0];
	let bestDistance = Number.POSITIVE_INFINITY;
	for (const member of family.members) {
		const distance = deltaE(center, hexToOklab(member.hex));
		if (distance < bestDistance) {
			best = member;
			bestDistance = distance;
		}
	}
	return best;
}

/** Group a bare list of hexes, each counting equally. */
export function familiesFromHexes(hexes: string[]): ColorFamily[] {
	return groupFamilies(hexes.map((hex) => ({ hex, weight: 1 })));
}

/**
 * Index of the family a hex belongs to, or -1 when none is close enough —
 * for placing a palette color into families derived from the extraction
 * pool, including after the color has been nudged off its original hue.
 */
export function assignFamily(hex: string, families: ColorFamily[]): number {
	const { L, C, h } = oklabToOklch(hexToOklab(hex));
	if (C < GRAY_CHROMA_THRESHOLD) {
		const name = neutralName(L);
		return families.findIndex((f) => f.hue === null && f.name === name);
	}
	let best = -1;
	let bestArc = FAMILY_ARC;
	families.forEach((family, i) => {
		if (family.hue === null) return;
		const arc = hueArc(family.hue, h);
		if (arc <= bestArc) {
			best = i;
			bestArc = arc;
		}
	});
	return best;
}

function newBucket(name: string | null, seed: Oklch): Bucket {
	return {
		name,
		members: [],
		weight: 0,
		sumL: 0,
		x: 0,
		y: 0,
		seed,
	};
}

function add(bucket: Bucket, member: FamilyMember, oklch: Oklch, w: number) {
	bucket.members.push(member);
	bucket.weight += w;
	bucket.sumL += w * oklch.L;
	// Chroma-weighted vectors, so washed-out members sway the hue less than
	// saturated ones and drag the family's chroma down rather than its hue.
	const rad = (oklch.h * Math.PI) / 180;
	bucket.x += w * oklch.C * Math.cos(rad);
	bucket.y += w * oklch.C * Math.sin(rad);
}

function centroid(bucket: Bucket): Oklch {
	if (bucket.weight === 0) return bucket.seed;
	return {
		L: bucket.sumL / bucket.weight,
		C: Math.hypot(bucket.x, bucket.y) / bucket.weight,
		h: ((Math.atan2(bucket.y, bucket.x) * 180) / Math.PI + 360) % 360,
	};
}

function toFamily(bucket: Bucket): ColorFamily {
	const center = centroid(bucket);
	return {
		name: bucket.name ?? nameFamily(center),
		hue: bucket.name === null ? center.h : null,
		hex: oklchToHex(center),
		members: bucket.members,
		weight: bucket.weight,
	};
}

function dedupeNames(families: ColorFamily[]): ColorFamily[] {
	const counts = new Map<string, number>();
	return families.map((family) => {
		const count = (counts.get(family.name) ?? 0) + 1;
		counts.set(family.name, count);
		return count === 1
			? family
			: { ...family, name: `${family.name}-${count}` };
	});
}
