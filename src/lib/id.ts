/**
 * A unique id that works outside secure contexts. `crypto.randomUUID` is only
 * defined over HTTPS / localhost, so on a phone hitting the dev server over LAN
 * http it throws — `getRandomValues` stays available there, and a timestamp
 * seed is the last resort.
 */
export function newId(): string {
	const c = globalThis.crypto;
	if (c && typeof c.randomUUID === 'function') return c.randomUUID();

	if (c && typeof c.getRandomValues === 'function') {
		const bytes = c.getRandomValues(new Uint8Array(16));
		bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
		bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
		const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
		return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	}

	return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
