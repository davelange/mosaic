/**
 * Generates placeholder PWA icons (five palette stripes) as PNGs without any
 * image dependency — raw PNG encoding over node:zlib.
 * Run: node scripts/make-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	CRC_TABLE[n] = c;
}

function crc32(bytes) {
	let c = 0xffffffff;
	for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
	const typeBytes = Buffer.from(type, 'ascii');
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
	return Buffer.concat([length, typeBytes, data, crc]);
}

/** drawPixel(x, y) → [r, g, b, a] */
function encodePng(size, drawPixel) {
	const stride = size * 4 + 1;
	const raw = Buffer.alloc(size * stride);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			raw.set(drawPixel(x, y), y * stride + 1 + x * 4);
		}
	}
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(size, 0);
	ihdr.writeUInt32BE(size, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 6; // color type RGBA
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(raw)),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

const STRIPES = ['#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#264653'].map(
	(hex) => {
		const value = Number.parseInt(hex.slice(1), 16);
		return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff, 255];
	},
);

const stripePainter = (size) => (x) =>
	STRIPES[
		Math.min(STRIPES.length - 1, Math.floor((x / size) * STRIPES.length))
	];

mkdirSync('static/icons', { recursive: true });
for (const [name, size] of [
	['icon-192.png', 192],
	['icon-512.png', 512],
	['apple-touch-icon.png', 180],
]) {
	writeFileSync(`static/icons/${name}`, encodePng(size, stripePainter(size)));
	console.log(`static/icons/${name} (${size}x${size})`);
}
