<script lang="ts">
	import { extractFromImage, type ExtractResult } from '$lib/extract';
	import { pickDefaultPalette } from '$lib/extract/rank';

	let result = $state<ExtractResult | null>(null);
	const palette = $derived(result ? pickDefaultPalette(result.pool, 5) : []);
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
			if (result) URL.revokeObjectURL(result.previewUrl);
			result = await extractFromImage(blob);
		} catch (err) {
			result = null;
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

{#if result}
	<img class="preview" src={result.previewUrl} alt="Uploaded source" />
	<div class="palette">
		{#each palette as hex (hex)}
			<div class="swatch">
				<div class="chip" style:background={hex}></div>
				<code>{hex}</code>
			</div>
		{/each}
	</div>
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

	.palette {
		display: flex;
		gap: var(--space-2);
		margin-top: var(--space-3);
		flex-wrap: wrap;
	}

	.swatch {
		text-align: center;
	}

	.chip {
		width: 5rem;
		height: 5rem;
		border-radius: var(--radius);
		border: 1px solid var(--line);
	}

	.error {
		color: #c0392b;
	}
</style>
