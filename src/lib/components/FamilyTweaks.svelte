<script lang="ts">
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
		selected = null,
	}: { store: EditorStore; selected?: string | null } = $props();

	const current = $derived(
		selected
			? (store.state.families.find((f) => f.name === selected) ?? null)
			: null,
	);
	const inPalette = $derived(
		store.state.colors.some((color) => color.family === selected),
	);
	/** Neutrals have no chroma, so there is nothing to turn or drain. */
	const tweakable = $derived(
		current !== null && current.hue !== null && inPalette,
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

	function nudge(nextHue: number, nextChroma: number) {
		if (!selected) return;
		hue = nextHue;
		chroma = nextChroma;
		store.preview((s) =>
			nudgeFamily(s, selected as string, { hue: nextHue, chroma: nextChroma }),
		);
	}
</script>

{#if current}
	<div class="panel">
		{#if tweakable}
			<div class="sliders">
				<span class="who">{current.name}</span>
				<label>
					<span class="caption">hue</span>
					<!-- Value read off the event rather than bound: a binding and
					     this handler race, and the resync effect above would then
					     wind the control straight back. -->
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
					onclick={() =>
						store.apply((s) => nudgeFamily(s, selected as string, NO_TWEAK))}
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

<style>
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

	.who {
		font-family: var(--font-mono);
		font-size: 0.62rem;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--chalk);
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		/* Two sliders share a row on desktop and stack on a phone. */
		flex: 1 1 12rem;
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
</style>
