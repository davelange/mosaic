/** One entry of the ranked candidate pool an image extraction produces. */
export interface PoolEntry {
	hex: string;
	/** Fraction of sampled pixels belonging to this color, 0..1. */
	weight: number;
}
