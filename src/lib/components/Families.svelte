<script lang="ts">
	import { hexToOklab, oklabToOklch } from '$lib/color';
	import type { ColorFamily } from '$lib/color/family';
	import type { EditorStore } from '$lib/editor.svelte';
	import {
		addFromFamily,
		familyTweak,
		MAX_COLORS,
		NO_TWEAK,
		nudgeFamily,
	} from '$lib/transform';

	let {
		store,
		selected = $bindable(null),
	}: { store: EditorStore; selected?: string | null } = $props();

	// Every family the image holds, not only the ones a swatch landed on —
	// the point of the strip is to show what was there to choose from.
	const families = $derived(store.state.families);
	const inPalette = $derived(
		new Set(store.state.colors.map((color) => color.family)),
	);
	const total = $derived(
		families.reduce((sum, family) => sum + family.weight, 0) || 1,
	);

	const current = $derived(
		selected ? (families.find((f) => f.name === selected) ?? null) : null,
	);
	/** Neutrals have no chroma, so there is nothing to turn or drain. */
	const tweakable = $derived(
		current !== null && current.hue !== null && inPalette.has(current.name),
	);

	let hue = $state(0);
	let chroma = $state(1);

	// Follow the recorded state: undo, redo or a re-roll while a family is
	// open must move the controls with it. During a drag the previewed state
	// already matches the controls, so this settles immediately.
	$effect(() => {
		const tweak = selected ? familyTweak(store.state, selected) : NO_TWEAK;
		if (tweak.hue !== hue) hue = tweak.hue;
		if (tweak.chroma !== chroma) chroma = tweak.chroma;
	});

	function select(family: ColorFamily) {
		selected = selected === family.name ? null : family.name;
	}

	function nudge(nextHue: number, nextChroma: number) {
		if (!selected) return;
		hue = nextHue;
		chroma = nextChroma;
		store.preview((s) =>
			nudgeFamily(s, selected as string, { hue: nextHue, chroma: nextChroma }),
		);
	}

	function reset() {
		if (!selected) return;
		store.apply((s) => nudgeFamily(s, selected as string, NO_TWEAK));
	}

	function share(family: ColorFamily): number {
		return Math.round((family.weight / total) * 100);
	}

	/** Dark ink on a light family, so the label stays legible either way. */
	function lightFamily(family: ColorFamily): boolean {
		return oklabToOklch(hexToOklab(family.hex)).L > 0.62;
	}
</script>

<section class="families" aria-label="Colors in this image">
	<div class="bar">
		{#each families as family (family.name)}
			<button
				class="segment"
				class:selected={selected === family.name}
				class:darkInk={lightFamily(family)}
				class:absent={!inPalette.has(family.name)}
				style:background={family.hex}
				style:flex-grow={family.weight}
				onclick={() => select(family)}
				aria-pressed={selected === family.name}
				title={`${family.name} — ${share(family)}% of the image, ${family.members.length} shade${family.members.length === 1 ? '' : 's'}`}
			>
				<span class="label">
					<span class="name">{family.name}</span>
					<span class="share">{share(family)}%</span>
				</span>
			</button>
		{/each}
	</div>

	{#if current}
		<div class="panel">
			{#if tweakable}
				<div class="sliders">
					<label>
						<span class="caption">hue</span>
						<!-- Value read off the event rather than bound: a binding
						     and this handler race, and the resync effect below
						     would then wind the control straight back. -->
						<input
							type="range"
							min="-60"
							max="60"
							step="1"
							value={hue}
							oninput={(event) =>
								nudge(event.currentTarget.valueAsNumber, chroma)}
							onchange={() => store.commit()}
							aria-label={`Turn the ${current.name} family's hue`}
						/>
						<output>{hue > 0 ? `+${hue}` : hue}°</output>
					</label>
					<label>
						<span class="caption">vivid</span>
						<input
							type="range"
							min="0"
							max="1.6"
							step="0.05"
							value={chroma}
							oninput={(event) => nudge(hue, event.currentTarget.valueAsNumber)}
							onchange={() => store.commit()}
							aria-label={`Set how vivid the ${current.name} family is`}
						/>
						<output>{chroma.toFixed(2)}×</output>
					</label>
					<button
						class="reset"
						onclick={reset}
						disabled={hue === 0 && chroma === 1}
					>
						Reset
					</button>
				</div>
			{:else if current.hue === null}
				<p class="note">
					<strong>{current.name}</strong> is neutral — no hue to turn.
				</p>
			{:else}
				<p class="note">
					<strong>{current.name}</strong> isn't in this palette yet.
					<button
						class="add"
						onclick={() => store.apply((s) => addFromFamily(s, current.name))}
						disabled={store.state.colors.length >= MAX_COLORS}
					>
						Add it
					</button>
				</p>
			{/if}
		</div>
	{/if}
</section>

<style>
	.families {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	/* A strip of the image's colors at the size they actually occupy it,
	   laid out like the mosaic below so the two read as one instrument. */
	.bar {
		display: flex;
		gap: var(--grout-gap);
		padding: var(--grout-gap);
		background: var(--grout);
		border-radius: var(--radius);
	}

	.segment {
		position: relative;
		flex: 1 1 0;
		/* Even a two-percent family stays wide enough to hit. */
		min-width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		cursor: pointer;
		overflow: hidden;
		transition: box-shadow 0.14s ease;
	}

	.segment:first-child {
		border-radius: var(--radius-sm) 0 0 var(--radius-sm);
	}

	.segment:last-child {
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
	}

	/* A family with no swatch in the palette is still part of the image;
	   hatch it rather than hide it. */
	.absent::after {
		content: '';
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			45deg,
			rgba(13, 14, 17, 0.22) 0 3px,
			transparent 3px 8px
		);
	}

	.segment.selected {
		box-shadow: inset 0 0 0 2px var(--safelight);
	}

	.label {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1px;
		font-family: var(--font-mono);
		font-size: 0.58rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--chalk);
		text-shadow: 0 1px 2px rgba(13, 14, 17, 0.55);
		/* Narrow segments clip their own label instead of spilling it over
		   the neighbours. */
		overflow: hidden;
		white-space: nowrap;
	}

	.darkInk .label {
		color: var(--void);
		text-shadow: none;
	}

	.share {
		opacity: 0.72;
		font-size: 0.54rem;
	}

	.panel {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--grout);
		border-radius: var(--radius-sm);
		background: var(--surface);
	}

	.sliders {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		/* Two sliders share a row on desktop and stack on a phone. */
		flex: 1 1 13rem;
	}

	.caption {
		font-family: var(--font-mono);
		font-size: 0.62rem;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--fog);
		width: 3.2rem;
	}

	input[type='range'] {
		flex: 1 1 auto;
		min-width: 0;
		accent-color: var(--safelight);
	}

	output {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--mist);
		width: 3.2rem;
		text-align: right;
	}

	.note {
		margin: 0;
		font-size: 0.82rem;
		color: var(--mist);
	}

	.note strong {
		color: var(--chalk);
		font-weight: 500;
		text-transform: capitalize;
	}

	.reset,
	.add {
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

	.reset:hover:not(:disabled),
	.add:hover:not(:disabled) {
		background: var(--raised-hi);
		border-color: var(--grout-hi);
		color: var(--chalk);
	}

	.reset:disabled,
	.add:disabled {
		opacity: 0.45;
		cursor: default;
	}

	@media (prefers-reduced-motion: reduce) {
		.segment {
			transition: none;
		}
	}
</style>
