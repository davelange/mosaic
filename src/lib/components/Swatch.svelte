<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { hexToOklab } from '$lib/color';
	import { applyTweak, type PaletteColor, shadeRange } from '$lib/transform';
	import Lock from '@lucide/svelte/icons/lock';
	import SwatchBook from '@lucide/svelte/icons/swatch-book';

	let {
		color,
		canRemove,
		index = 0,
		first = false,
		last = false,
		flatBottom = false,
		ontogglelock,
		onremove,
		onshade,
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
		onshade: (shade: number) => void;
	} = $props();

	/** How many steps the flyout offers in each direction. */
	const REACH = 4;

	let shadeOpen = $state(false);
	let tileEl: HTMLDivElement | undefined = $state();

	const range = $derived(shadeRange(color.base));

	/** Steps lighter than the current one, lightest first. */
	const lighter = $derived(
		steps(color.shade + 1, Math.min(range.max, color.shade + REACH)).reverse(),
	);
	/** Steps darker than the current one, nearest first. */
	const darker = $derived(
		steps(Math.max(range.min, color.shade - REACH), color.shade - 1).reverse(),
	);

	function steps(from: number, to: number): number[] {
		const out: number[] = [];
		for (let s = from; s <= to; s++) out.push(s);
		return out;
	}

	function pick(shade: number) {
		// Closing on selection keeps the choice from becoming a moving
		// target: a new lightness re-sorts the mosaic and the tile slides.
		shadeOpen = false;
		onshade(shade);
	}

	// Choose label ink from the tile's perceptual lightness, so the value
	// stays legible on any color.
	const darkInk = $derived(hexToOklab(color.hex).L > 0.62);

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy(value: string) {
		copied = await copyText(value);
		clearTimeout(timer);

		timer = setTimeout(() => {
			copied = false;
		}, 1200);
	}
</script>

<svelte:window
	onpointerdown={(event) => {
		if (shadeOpen && !tileEl?.contains(event.target as Node)) shadeOpen = false;
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') shadeOpen = false;
	}}
/>

<div
	class="tile"
	class:locked={color.locked}
	style="--i: {index}"
	bind:this={tileEl}
>
	{#if shadeOpen && lighter.length > 0}
		<div class="fly up">
			{#each lighter as shade (shade)}
				{@const hex = applyTweak(color.base, color.tweak, shade)}
				<button
					class="step"
					style:background={hex}
					onclick={() => pick(shade)}
					title={`Take this color lighter — ${hex}`}
					aria-label={`Set this color to ${hex}, ${shade - color.shade} steps lighter`}
				></button>
			{/each}
		</div>
	{/if}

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

	{#if shadeOpen && darker.length > 0}
		<div class="fly down">
			{#each darker as shade (shade)}
				{@const hex = applyTweak(color.base, color.tweak, shade)}
				<button
					class="step"
					style:background={hex}
					onclick={() => pick(shade)}
					title={`Take this color darker — ${hex}`}
					aria-label={`Set this color to ${hex}, ${color.shade - shade} steps darker`}
				></button>
			{/each}
		</div>
	{/if}

	<div class="tools">
		<button
			class="tool"
			onclick={() => (shadeOpen = !shadeOpen)}
			disabled={color.locked || range.min === range.max}
			aria-expanded={shadeOpen}
			title="Take this color lighter or darker"
			aria-label="Take this color lighter or darker"
		>
			<SwatchBook size={14} aria-hidden="true" />
		</button>
		<!-- The tile's own outline says whether it's locked, so the button
		     stays one icon: the control, not a second read-out. -->
		<button
			class="tool"
			onclick={ontogglelock}
			aria-pressed={color.locked}
			title={color.locked ? 'Unlock this color' : 'Lock this color'}
			aria-label={color.locked ? 'Unlock this color' : 'Lock this color'}
		>
			<Lock size={14} aria-hidden="true" />
		</button>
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

	/* The flyout: the same color at stepped lightness, stacked away from
	   the tile in the direction it is heading — lighter up, darker down. */
	.fly {
		position: absolute;
		left: 0;
		right: 0;
		z-index: 3;
		display: flex;
		flex-direction: column;
		gap: var(--grout-gap);
		padding: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius-sm);
		box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5);
	}

	.fly.up {
		bottom: calc(100% + var(--grout-gap));
	}

	.fly.down {
		top: calc(100% + var(--grout-gap));
	}

	.step {
		height: 2rem;
		border: none;
		border-radius: 3px;
		padding: 0;
		cursor: pointer;
		transition: outline-color 0.12s ease;
		outline: 2px solid transparent;
		outline-offset: -2px;
	}

	.step:hover {
		outline-color: var(--chalk);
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

	/* Locked reads as a white outline drawn on the tile itself — the one
	   signal, so nothing has to be labelled. */
	.locked .face {
		box-shadow: inset 0 0 0 2px var(--chalk);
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

	.tools {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		/* Bounded on the left so a narrow tile wraps its tools into a second
		   row instead of spilling them over the neighbouring swatches. */
		left: var(--space-2);
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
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
		width: 1.55rem;
		height: 1.55rem;
		font-size: 0.75rem;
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

	/* On a phone a tile is barely wider than two buttons; shrink them so
	   the four settle into a square instead of a column down the swatch. */
	@media screen and (max-width: 40rem) {
		.tools {
			left: 4px;
			right: 4px;
			gap: 3px;
		}

		.tool {
			width: 1.45rem;
			height: 1.45rem;
			font-size: 0.68rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tile {
			animation: none;
		}
	}
</style>
