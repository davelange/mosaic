<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { formatHsl, formatOklch, formatRgb } from '$lib/color';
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

	let copied = $state(false);
	let menuOpen = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy(value: string) {
		menuOpen = false;
		copied = await copyText(value);
		clearTimeout(timer);
		timer = setTimeout(() => {
			copied = false;
		}, 1200);
	}
</script>

<div class="swatch" class:locked={color.locked}>
	<button
		class="chip"
		style:background={color.hex}
		onclick={() => copy(color.hex)}
		title="Copy hex"
		aria-label={`Copy ${color.hex}`}
	></button>
	<code>{copied ? 'Copied!' : color.hex}</code>
	<div class="actions">
		<button
			onclick={ontogglelock}
			aria-pressed={color.locked}
			title={color.locked ? 'Unlock' : 'Lock'}
		>
			{color.locked ? '🔒' : '🔓'}
		</button>
		<details class="menu" bind:open={menuOpen}>
			<summary title="Copy as…">⋯</summary>
			<div class="options">
				<button onclick={() => copy(formatRgb(color.hex))}>rgb()</button>
				<button onclick={() => copy(formatHsl(color.hex))}>hsl()</button>
				<button onclick={() => copy(formatOklch(color.hex))}>oklch()</button>
			</div>
		</details>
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
		cursor: pointer;
	}

	.actions {
		display: flex;
		gap: var(--space-1);
		align-items: flex-start;
	}

	.actions button,
	.menu summary {
		border: 1px solid var(--line);
		background: var(--bg);
		border-radius: var(--radius);
		cursor: pointer;
		padding: 0 var(--space-1);
		list-style: none;
	}

	.actions button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.menu {
		position: relative;
	}

	.options {
		position: absolute;
		z-index: 1;
		display: flex;
		flex-direction: column;
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: var(--space-1);
		gap: var(--space-1);
	}
</style>
