import { describe, expect, it } from 'vitest';
import {
	deletePalette,
	loadPalettes,
	type SavedPalette,
	savePalette,
} from './storage';

function fakeStorage(initial: Record<string, string> = {}) {
	const map = new Map(Object.entries(initial));
	return {
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => {
			map.set(key, value);
		},
	};
}

const palette = (id: string, createdAt = 0): SavedPalette => ({
	id,
	createdAt,
	colors: ['#111111', '#222222', '#333333'],
	locked: [false, true, false],
	pool: [{ hex: '#111111', weight: 1 }],
	thumbnail: null,
});

describe('storage', () => {
	it('round-trips palettes, newest first', () => {
		const storage = fakeStorage();
		savePalette(palette('a', 1), storage);
		savePalette(palette('b', 2), storage);
		const loaded = loadPalettes(storage);
		expect(loaded.map((p) => p.id)).toEqual(['b', 'a']);
		expect(loaded[1]).toEqual(palette('a', 1));
	});

	it('re-saving the same id replaces it', () => {
		const storage = fakeStorage();
		savePalette(palette('a', 1), storage);
		savePalette(
			{ ...palette('a', 5), colors: ['#444444', '#555555', '#666666'] },
			storage,
		);
		const loaded = loadPalettes(storage);
		expect(loaded).toHaveLength(1);
		expect(loaded[0].colors).toEqual(['#444444', '#555555', '#666666']);
	});

	it('deletes by id', () => {
		const storage = fakeStorage();
		savePalette(palette('a'), storage);
		savePalette(palette('b'), storage);
		deletePalette('a', storage);
		expect(loadPalettes(storage).map((p) => p.id)).toEqual(['b']);
	});

	it('degrades to empty on corrupt or foreign data', () => {
		expect(loadPalettes(fakeStorage({ 'mosaic:v1': 'not json{' }))).toEqual([]);
		expect(
			loadPalettes(fakeStorage({ 'mosaic:v1': '{"version":99}' })),
		).toEqual([]);
		expect(
			loadPalettes(
				fakeStorage({
					'mosaic:v1': '{"version":1,"palettes":[{"bogus":true}]}',
				}),
			),
		).toEqual([]);
		expect(loadPalettes(fakeStorage())).toEqual([]);
	});

	it('falls back to the legacy paleta:v1 key', () => {
		const storage = fakeStorage({
			'paleta:v1': JSON.stringify({ version: 1, palettes: [palette('old')] }),
		});
		expect(loadPalettes(storage).map((p) => p.id)).toEqual(['old']);
		savePalette(palette('new', 9), storage);
		expect(loadPalettes(storage).map((p) => p.id)).toEqual(['new', 'old']);
	});

	it('keeps valid entries when some are malformed', () => {
		const storage = fakeStorage();
		savePalette(palette('good'), storage);
		const raw = JSON.parse(storage.getItem('mosaic:v1') ?? '');
		raw.palettes.push({ junk: 1 });
		storage.setItem('mosaic:v1', JSON.stringify(raw));
		expect(loadPalettes(storage).map((p) => p.id)).toEqual(['good']);
	});
});
