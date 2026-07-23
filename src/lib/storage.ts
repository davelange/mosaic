import type { PoolEntry } from '$lib/types';

const KEY = 'mosaic:v1';
/** Pre-rename key; read as a fallback so existing palettes survive. */
const LEGACY_KEY = 'paleta:v1';
const VERSION = 1;

export interface SavedPalette {
	id: string;
	createdAt: number;
	colors: string[];
	locked: boolean[];
	pool: PoolEntry[] | null;
	/** ~200px JPEG data URL, null when saved from a shared link. */
	thumbnail: string | null;
}

interface StorageShape {
	version: number;
	palettes: SavedPalette[];
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** Corrupt or unknown data degrades to an empty list — never a crash. */
function read(storage: StorageLike): StorageShape {
	try {
		const raw = storage.getItem(KEY) ?? storage.getItem(LEGACY_KEY);
		if (!raw) return { version: VERSION, palettes: [] };
		const parsed: unknown = JSON.parse(raw);
		if (
			typeof parsed !== 'object' ||
			parsed === null ||
			(parsed as StorageShape).version !== VERSION ||
			!Array.isArray((parsed as StorageShape).palettes)
		) {
			return { version: VERSION, palettes: [] };
		}
		return {
			version: VERSION,
			palettes: (parsed as StorageShape).palettes.filter(isSavedPalette),
		};
	} catch {
		return { version: VERSION, palettes: [] };
	}
}

function isSavedPalette(value: unknown): value is SavedPalette {
	if (typeof value !== 'object' || value === null) return false;
	const p = value as Record<string, unknown>;
	return (
		typeof p.id === 'string' &&
		typeof p.createdAt === 'number' &&
		Array.isArray(p.colors) &&
		p.colors.every((c) => typeof c === 'string') &&
		Array.isArray(p.locked) &&
		(p.pool === null || Array.isArray(p.pool)) &&
		(p.thumbnail === null || typeof p.thumbnail === 'string')
	);
}

/** Newest first. */
export function loadPalettes(
	storage: StorageLike = localStorage,
): SavedPalette[] {
	return read(storage).palettes;
}

export function savePalette(
	palette: SavedPalette,
	storage: StorageLike = localStorage,
): void {
	const shape = read(storage);
	shape.palettes = [
		palette,
		...shape.palettes.filter((p) => p.id !== palette.id),
	];
	storage.setItem(KEY, JSON.stringify(shape));
}

export function deletePalette(
	id: string,
	storage: StorageLike = localStorage,
): void {
	const shape = read(storage);
	shape.palettes = shape.palettes.filter((p) => p.id !== id);
	storage.setItem(KEY, JSON.stringify(shape));
}
