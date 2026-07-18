import { naivePool } from './naive';

interface ExtractRequest {
	pixels: Uint8ClampedArray;
	width: number;
	height: number;
	poolSize: number;
}

self.onmessage = (event: MessageEvent<ExtractRequest>) => {
	const { pixels, poolSize } = event.data;
	postMessage(naivePool(pixels, poolSize));
};
