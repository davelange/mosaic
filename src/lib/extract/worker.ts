import { type Oklab, rgbToOklab } from '$lib/color';
import { kmeans, mulberry32 } from './kmeans';
import { poolFromClusters } from './rank';

interface ExtractRequest {
	pixels: Uint8ClampedArray;
	width: number;
	height: number;
	poolSize: number;
}

const SEED = 0x9e3779b9;

self.onmessage = (event: MessageEvent<ExtractRequest>) => {
	const { pixels, poolSize } = event.data;
	const points: Oklab[] = [];
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] < 128) continue;
		points.push(
			rgbToOklab({ r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] }),
		);
	}
	const clusters = kmeans(points, poolSize, mulberry32(SEED));
	postMessage(poolFromClusters(clusters));
};
