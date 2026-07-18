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
	class="upload"
	class:dragging
	ondragover={onDragOver}
	ondragleave={() => {
		dragging = false;
	}}
	ondrop={onDrop}
>
	<input type="file" accept="image/*" capture="environment" onchange={onFileChange} />
	<span>
		{dragging ? 'Drop the image!' : 'Snap or upload a photo — or drag & drop / paste one'}
	</span>
</label>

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

	.upload.dragging {
		border-color: var(--accent);
		color: var(--accent);
		background: color-mix(in srgb, var(--accent) 8%, var(--bg));
	}

	.upload input {
		display: none;
	}
</style>
