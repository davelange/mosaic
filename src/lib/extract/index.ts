import type { PoolEntry } from '$lib/types';
import { prepareImage } from './prepare';

export const POOL_SIZE = 20;

export interface ExtractResult {
	pool: PoolEntry[];
	thumbnail: string;
	previewUrl: string;
}

export async function extractFromImage(blob: Blob): Promise<ExtractResult> {
	const prepared = await prepareImage(blob);
	const pool = await runWorker(
		prepared.pixels,
		prepared.width,
		prepared.height,
	);
	return {
		pool,
		thumbnail: prepared.thumbnail,
		previewUrl: prepared.previewUrl,
	};
}

function runWorker(
	pixels: Uint8ClampedArray,
	width: number,
	height: number,
): Promise<PoolEntry[]> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./worker.ts', import.meta.url), {
			type: 'module',
		});
		worker.onmessage = (event: MessageEvent<PoolEntry[]>) => {
			resolve(event.data);
			worker.terminate();
		};
		worker.onerror = (event) => {
			reject(new Error(event.message || 'Color extraction failed.'));
			worker.terminate();
		};
		worker.postMessage({ pixels, width, height, poolSize: POOL_SIZE }, [
			pixels.buffer,
		]);
	});
}
