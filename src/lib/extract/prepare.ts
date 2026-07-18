/** Downscale target for clustering — keeps k-means fast on any source size. */
const TARGET_PIXELS = 10_000;
const THUMBNAIL_MAX = 200;

export interface PreparedImage {
	pixels: Uint8ClampedArray;
	width: number;
	height: number;
	/** ~200px JPEG data URL for saved-palette lists. */
	thumbnail: string;
	/** Object URL of the original image, for previewing. Revoke when done. */
	previewUrl: string;
}

export async function prepareImage(blob: Blob): Promise<PreparedImage> {
	const bitmap = await createImageBitmap(blob);
	try {
		const scale = Math.min(
			1,
			Math.sqrt(TARGET_PIXELS / (bitmap.width * bitmap.height)),
		);
		const { canvas, context } = draw(bitmap, scale);
		const { width, height } = canvas;
		const pixels = context.getImageData(0, 0, width, height).data;

		const thumbScale = Math.min(
			1,
			THUMBNAIL_MAX / Math.max(bitmap.width, bitmap.height),
		);
		const thumbnail = draw(bitmap, thumbScale).canvas.toDataURL(
			'image/jpeg',
			0.7,
		);

		return {
			pixels,
			width,
			height,
			thumbnail,
			previewUrl: URL.createObjectURL(blob),
		};
	} finally {
		bitmap.close();
	}
}

function draw(bitmap: ImageBitmap, scale: number) {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Canvas 2D is not available in this browser.');
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	return { canvas, context };
}
