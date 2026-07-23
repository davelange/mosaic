<script lang="ts">
	let {
		onimage,
		onreject,
	}: {
		onimage: (blob: Blob) => void;
		onreject: (message: string) => void;
	} = $props();

	let dragging = $state(false);

	/** Single entry point for all three input paths: pick, drop, paste. */
	function submit(file: File | null | undefined) {
		if (!file) return;
		if (!file.type.startsWith('image/')) {
			onreject('That file is not an image — try a photo instead.');
			return;
		}
		onimage(file);
	}

	function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		submit(input.files?.[0]);
		input.value = '';
	}

	function onDragOver(event: DragEvent) {
		event.preventDefault();
		dragging = true;
	}

	function onDrop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		submit(event.dataTransfer?.files?.[0]);
	}

	function onPaste(event: ClipboardEvent) {
		const items = event.clipboardData?.items;
		if (!items) return;
		for (const item of items) {
			if (item.type.startsWith('image/')) {
				submit(item.getAsFile());
				return;
			}
		}
	}
</script>

<svelte:window onpaste={onPaste} />

<label
	class="tray"
	class:dragging
	ondragover={onDragOver}
	ondragleave={() => {
		dragging = false;
	}}
	ondrop={onDrop}
>
	<input
		type="file"
		accept="image/*"
		capture="environment"
		onchange={onFileChange}
	/>
	<span class="corner tl" aria-hidden="true"></span>
	<span class="corner tr" aria-hidden="true"></span>
	<span class="corner bl" aria-hidden="true"></span>
	<span class="corner br" aria-hidden="true"></span>
	<span class="headline">{dragging ? 'Drop it in' : 'Drop a photo here'}</span>
	<span class="hint">click to browse · snap a photo · paste from clipboard</span
	>
</label>

<style>
	/* A light table / developer tray — the register frame invites you to
	   lay a photo down on it. */
	.tray {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-5) var(--space-4);
		background: var(--surface);
		border: 1px solid var(--grout);
		border-radius: var(--radius);
		text-align: center;
		cursor: pointer;
		transition:
			border-color 0.16s ease,
			background 0.16s ease;
	}

	.tray:hover {
		border-color: var(--grout-hi);
	}

	.tray.dragging {
		border-color: var(--safelight);
		background: color-mix(in srgb, var(--safelight) 7%, var(--surface));
	}

	.headline {
		font-family: var(--font-display);
		font-size: 1.15rem;
		font-weight: 500;
		color: var(--chalk);
	}

	.tray.dragging .headline {
		color: var(--safelight);
	}

	.hint {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		letter-spacing: 0.06em;
		color: var(--fog);
	}

	/* Register corners — the crop marks of the frame. */
	.corner {
		position: absolute;
		width: 12px;
		height: 12px;
		border: 1.5px solid var(--grout-hi);
		transition: border-color 0.16s ease;
	}

	.tray.dragging .corner {
		border-color: var(--safelight);
	}

	.tl {
		top: 10px;
		left: 10px;
		border-right: none;
		border-bottom: none;
	}
	.tr {
		top: 10px;
		right: 10px;
		border-left: none;
		border-bottom: none;
	}
	.bl {
		bottom: 10px;
		left: 10px;
		border-right: none;
		border-top: none;
	}
	.br {
		bottom: 10px;
		right: 10px;
		border-left: none;
		border-top: none;
	}

	.tray input {
		display: none;
	}
</style>
