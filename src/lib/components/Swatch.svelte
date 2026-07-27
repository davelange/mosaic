<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { formatHsl, formatOklch, formatRgb, hexToOklab } from '$lib/color';
	import type { PaletteColor } from '$lib/transform';

	let {
		color,
		canRemove,
		index = 0,
		first = false,
		last = false,
		flatBottom = false,
		ontogglelock,
		onremove,
	}: {
		color: PaletteColor;
		canRemove: boolean;
		index?: number;
		first?: boolean;
		last?: boolean;
		/** True while a scale strip hangs below — the strip takes the corner. */
		flatBottom?: boolean;
		ontogglelock: () => void;

		onremove: () => void;
	} = $props();

	// Choose label ink from the tile's perceptual lightness, so the value
	// stays legible on any color.
	const darkInk = $derived(hexToOklab(color.hex).L > 0.62);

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

<div class="tile" class:locked={color.locked} style="--i: {index}">
	<button
		class="face"
		class:darkInk
		class:roundStart={first}
		class:roundEnd={last}
		class:flatBottom
		style:background={color.hex}
		onclick={() => copy(color.hex)}
		aria-label={`Copy ${color.hex}`}
	>
		<span class="value">{copied ? 'Copied' : color.hex}</span>
	</button>

	{#if color.locked}
		<span class="flag" aria-hidden="true">Locked</span>
	{/if}

	<div class="tools">
		<button
			class="tool"
			onclick={ontogglelock}
			aria-pressed={color.locked}
			title={color.locked ? 'Unlock this color' : 'Lock this color'}
		>
			{color.locked ? '🔒' : '🔓'}
		</button>
		<details class="menu" bind:open={menuOpen}>
			<summary class="tool" title="Copy as…">⋯</summary>
			<div class="options">
				<button onclick={() => copy(formatRgb(color.hex))}>rgb()</button>
				<button onclick={() => copy(formatHsl(color.hex))}>hsl()</button>
				<button onclick={() => copy(formatOklch(color.hex))}>oklch()</button>
			</div>
		</details>
		<button
			class="tool"
			onclick={onremove}
			disabled={!canRemove}
			title="Remove this color"
		>
			✕
		</button>
	</div>
</div>

<style>
	.tile {
		position: relative;
		min-width: 0;
		display: flex;
		/* Develop-in: color surfaces out of graphite, staggered like a
		   print coming up in a darkroom tray. */
		animation: develop 0.62s cubic-bezier(0.2, 0.7, 0.2, 1) backwards;
		animation-delay: calc(var(--i) * 70ms);
	}

	@keyframes develop {
		from {
			filter: grayscale(1) brightness(0.55);
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			filter: none;
			opacity: 1;
			transform: none;
		}
	}

	.face {
		position: relative;
		flex: 1;
		min-width: 0;
		height: clamp(6rem, 20vw, 8rem);
		border: none;
		padding: 0;
		cursor: pointer;
		transition: background-color 0.4s ease;
	}

	.face.roundStart {
		border-top-left-radius: var(--radius-sm);
		border-bottom-left-radius: var(--radius-sm);
	}

	.face.roundEnd {
		border-top-right-radius: var(--radius-sm);
		border-bottom-right-radius: var(--radius-sm);
	}

	.face.flatBottom {
		border-bottom-left-radius: 0;
		border-bottom-right-radius: 0;
	}

	.locked .face {
		box-shadow: inset 0 0 0 2px var(--safelight);
	}

	.value {
		position: absolute;
		left: 0;
		right: 0;
		bottom: var(--space-2);
		text-align: center;
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.04em;
		color: rgba(255, 255, 255, 0.92);
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
		transition: color 0.4s ease;
	}

	.face.darkInk .value {
		color: rgba(0, 0, 0, 0.68);
		text-shadow: none;
	}

	.flag {
		position: absolute;
		top: var(--space-2);
		left: var(--space-2);
		font-family: var(--font-mono);
		font-size: 0.58rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--void);
		background: var(--safelight);
		padding: 2px 6px;
		border-radius: 3px;
		pointer-events: none;
	}

	.tools {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		display: flex;
		gap: 4px;
		opacity: 0;
		transform: translateY(-4px);
		transition:
			opacity 0.16s ease,
			transform 0.16s ease;
	}

	.tile:hover .tools,
	.tile:focus-within .tools {
		opacity: 1;
		transform: none;
	}

	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.7rem;
		height: 1.7rem;
		font-size: 0.8rem;
		line-height: 1;
		border: 1px solid var(--grout);
		background: color-mix(in srgb, var(--void) 78%, transparent);
		color: var(--chalk);
		border-radius: var(--radius-sm);
		cursor: pointer;
		list-style: none;
		backdrop-filter: blur(4px);
	}

	.tool:hover {
		background: var(--void);
		border-color: var(--grout-hi);
	}

	.tool:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.menu {
		position: relative;
	}

	.menu summary::-webkit-details-marker {
		display: none;
	}

	.options {
		position: absolute;
		right: 0;
		z-index: 2;
		margin-top: 4px;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--grout);
		border-radius: var(--radius-sm);
		padding: 4px;
		gap: 2px;
		box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
	}

	.options button {
		font-family: var(--font-mono);
		font-size: 0.76rem;
		text-align: left;
		white-space: nowrap;
		border: none;
		background: none;
		color: var(--chalk);
		padding: var(--space-1) var(--space-2);
		border-radius: 4px;
		cursor: pointer;
	}

	.options button:hover {
		background: var(--raised-hi);
	}

	@media (prefers-reduced-motion: reduce) {
		.tile {
			animation: none;
		}
	}
</style>
