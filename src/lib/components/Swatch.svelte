<script lang="ts">
	import type { PaletteColor } from '$lib/transform';

	let {
		color,
		canRemove,
		ontogglelock,
		onremove,
	}: {
		color: PaletteColor;
		canRemove: boolean;
		ontogglelock: () => void;
		onremove: () => void;
	} = $props();
</script>

<div class="swatch" class:locked={color.locked}>
	<div class="chip" style:background={color.hex}></div>
	<code>{color.hex}</code>
	<div class="actions">
		<button
			onclick={ontogglelock}
			aria-pressed={color.locked}
			title={color.locked ? 'Unlock' : 'Lock'}
		>
			{color.locked ? '🔒' : '🔓'}
		</button>
		<button onclick={onremove} disabled={!canRemove} title="Remove color">✕</button>
	</div>
</div>

<style>
	.swatch {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1);
		border-radius: var(--radius);
	}

	.swatch.locked {
		outline: 2px solid var(--accent);
	}

	.chip {
		width: 5rem;
		height: 5rem;
		border-radius: var(--radius);
		border: 1px solid var(--line);
	}

	.actions {
		display: flex;
		gap: var(--space-1);
	}

	.actions button {
		border: 1px solid var(--line);
		background: var(--bg);
		border-radius: var(--radius);
		cursor: pointer;
		padding: 0 var(--space-1);
	}

	.actions button:disabled {
		opacity: 0.4;
		cursor: default;
	}
</style>
