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

	/** The whole ladder in one column, lightest at the top. */
	const scale = $derived([...lighter, color.shade, ...darker]);

	function pick(shade: number) {
		// Closing on selection keeps the choice from becoming a moving
		// target: a new lightness re-sorts the mosaic and the tile slides.
		shadeOpen = false;
		sheetOpen = false;
		onshade(shade);
	}

	/**
	 * Whether the pointer is a finger. Touch has no hover to bring the tools
	 * out, and a tile is barely wider than the flyout's steps, which then run
	 * off the top or bottom of a phone. So a tap opens the lot in the middle
	 * of the screen instead.
	 */
	let coarse = $state(false);
	$effect(() => {
		const query = matchMedia('(hover: none)');
		const sync = () => (coarse = query.matches);
		sync();
		query.addEventListener('change', sync);
		return () => query.removeEventListener('change', sync);
	});

	let sheetEl: HTMLDialogElement | undefined = $state();
	let sheetOpen = $state(false);
	let sheetView = $state<'options' | 'scale'>('options');

	// showModal() puts it in the top layer, clear of the mosaic's stacking
	// and overflow — the reason the flyout had nowhere to go.
	$effect(() => {
		if (!sheetEl) return;
		if (sheetOpen && !sheetEl.open) sheetEl.showModal();
		else if (!sheetOpen && sheetEl.open) sheetEl.close();
	});

	function tapFace() {
		if (!coarse) {
			copy(color.hex);
			return;
		}
		sheetView = 'options';
		sheetOpen = true;
	}

	function act(run: () => void) {
		run();
		sheetOpen = false;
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
		onclick={tapFace}
		aria-label={coarse ? `Edit ${color.hex}` : `Copy ${color.hex}`}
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

	{#if coarse}
		<dialog
			class="sheet"
			bind:this={sheetEl}
			onclose={() => (sheetOpen = false)}
			onclick={(event) => {
				// Only a hit on the backdrop reports the dialog as the target;
				// anything in the body reports itself.
				if (event.target === sheetEl) sheetOpen = false;
			}}
		>
			<div class="body">
				<p class="head">
					{#if sheetView === 'scale'}
						<button class="back" onclick={() => (sheetView = 'options')}>
							‹ Back
						</button>
					{:else}
						<span class="chip" style:background={color.hex}></span>
						<span class="hex">{color.hex}</span>
					{/if}
					<button class="close" onclick={() => (sheetOpen = false)}>
						Done
					</button>
				</p>

				{#if sheetView === 'options'}
					<div class="actions">
						<button onclick={() => copy(color.hex)}>
							{copied ? 'Copied' : 'Copy hex'}
						</button>
						<button
							onclick={() => (sheetView = 'scale')}
							disabled={color.locked || range.min === range.max}
						>
							Lighter or darker
						</button>
						<button onclick={() => act(ontogglelock)}>
							{color.locked ? 'Unlock' : 'Lock'}
						</button>
						<button onclick={() => act(onremove)} disabled={!canRemove}>
							Remove
						</button>
					</div>
				{:else}
					<div class="ladder">
						{#each scale as shade (shade)}
							{@const hex = applyTweak(color.base, color.tweak, shade)}
							<button
								class="rung"
								class:current={shade === color.shade}
								class:darkInk={hexToOklab(hex).L > 0.62}
								style:background={hex}
								onclick={() => pick(shade)}
								aria-current={shade === color.shade}
								aria-label={shade === color.shade
									? `${hex}, the current lightness`
									: `Set this color to ${hex}`}
							>
								<span class="rungHex">{hex}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		</dialog>
	{/if}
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

	/* Nothing hovers on a touch screen, so these would never come out. The
	   sheet carries the same four actions instead. */
	@media (hover: none) {
		.tools {
			display: none;
		}
	}

	.sheet {
		margin: auto;
		width: calc(100% - 2.5rem);
		max-width: 21rem;
		max-height: calc(100dvh - 3rem);
		padding: 0;
		border: 1px solid var(--grout);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--chalk);
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
		overflow: auto;
	}

	.sheet::backdrop {
		background: rgba(8, 9, 11, 0.72);
		backdrop-filter: blur(2px);
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}

	.chip {
		width: 1.4rem;
		height: 1.4rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--grout);
	}

	.hex {
		font-family: var(--font-mono);
		font-size: 0.88rem;
	}

	.back,
	.close {
		font-family: var(--font-mono);
		font-size: 0.62rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--grout);
		border-radius: var(--radius-sm);
		background: var(--raised);
		color: var(--mist);
		cursor: pointer;
	}

	.close {
		margin-left: auto;
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.actions button {
		font-family: var(--font-mono);
		font-size: 0.8rem;
		text-align: left;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--grout);
		border-radius: var(--radius-sm);
		background: var(--raised);
		color: var(--chalk);
		cursor: pointer;
	}

	.actions button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	/* The same grout-and-tile grammar as the mosaic, turned on its side:
	   lightest rung at the top, darkest at the bottom. */
	.ladder {
		display: flex;
		flex-direction: column;
		gap: var(--grout-gap);
		padding: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius-sm);
	}

	.rung {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		height: 2.4rem;
		padding: 0 var(--space-2);
		border: none;
		border-radius: 3px;
		cursor: pointer;
	}

	.rung.current {
		outline: 2px solid var(--chalk);
		outline-offset: -2px;
	}

	.rungHex {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		color: rgba(255, 255, 255, 0.92);
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
	}

	.rung.darkInk .rungHex {
		color: rgba(0, 0, 0, 0.68);
		text-shadow: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.tile {
			animation: none;
		}
	}
</style>
