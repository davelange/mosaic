/**
 * Copy text to the clipboard. When the Clipboard API is unavailable or
 * denied (non-secure context, permissions), fall back to a prompt the user
 * can copy from manually. Returns whether the silent copy succeeded.
 */
export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		window.prompt('Clipboard unavailable — copy manually:', text);
		return false;
	}
}
