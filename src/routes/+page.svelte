<script lang="ts">
	import Editor from '$lib/components/Editor.svelte';
	import { EditorStore } from '$lib/editor.svelte';
	import { extractFromImage } from '$lib/extract';
	import { pickDefaultPalette } from '$lib/extract/rank';
	import { createPalette, DEFAULT_COLORS } from '$lib/transform';

	interface Session {
		store: EditorStore;
		previewUrl: string | null;
		thumbnail: string | null;
	}

	let session = $state<Session | null>(null);
	let busy = $state(false);
	let error = $state('');

	async function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) await handleImage(file);
		input.value = '';
	}

	async function handleImage(blob: Blob) {
		busy = true;
		error = '';
		try {
			const result = await extractFromImage(blob);
			const defaults = pickDefaultPalette(result.pool, DEFAULT_COLORS);
			if (session?.previewUrl) URL.revokeObjectURL(session.previewUrl);
			session = {
				store: new EditorStore(createPalette(defaults, result.pool)),
				previewUrl: result.previewUrl,
				thumbnail: result.thumbnail,
			};
		} catch (err) {
			session = null;
			error = err instanceof Error ? err.message : 'Could not read that image.';
		} finally {
			busy = false;
		}
	}
</script>

<label class="upload">
	<input type="file" accept="image/*" capture="environment" onchange={onFileChange} />
	<span>Snap or upload a photo</span>
</label>

{#if busy}
	<p>Extracting colors…</p>
{:else if error}
	<p class="error">{error}</p>
{/if}

{#if session}
	{#if session.previewUrl}
		<img class="preview" src={session.previewUrl} alt="Uploaded source" />
	{/if}
	<Editor store={session.store} />
{/if}

<style>
	.upload {
		display: block;
		padding: var(--space-4);
		border: 2px dashed var(--line);
		border-radius: var(--radius);
		text-align: center;
		cursor: pointer;
		color: var(--muted);
	}

	.upload input {
		display: none;
	}

	.preview {
		max-width: 100%;
		max-height: 16rem;
		margin-top: var(--space-3);
		border-radius: var(--radius);
	}

	.error {
		color: #c0392b;
	}
</style>
