<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';

	let {
		title,
		config,
		onSave,
		onCancel
	}: {
		title: string;
		config: Record<string, string | number>;
		onSave: (config: Record<string, string | number>) => void;
		onCancel: () => void;
	} = $props();

	let draft = $state<Record<string, string | number>>({ ...config });

	function updateField(key: string, raw: string, isNumber: boolean) {
		draft[key] = isNumber ? Number(raw) : raw;
	}
</script>

<div class="overlay" role="presentation" onclick={onCancel}>
	<div class="modal" role="dialog" aria-modal="true" aria-label={title} onclick={(e) => e.stopPropagation()}>
		<h2>{title}</h2>

		<div class="fields">
			{#each Object.entries(draft) as [key, value]}
				{@const isNumber = typeof value === 'number'}
				<div class="field">
					<label for={key}>{key}</label>
					<input
						id={key}
						type={isNumber ? 'number' : 'text'}
						step={isNumber ? 'any' : undefined}
						value={value}
						oninput={(e) => updateField(key, (e.target as HTMLInputElement).value, isNumber)}
					/>
				</div>
			{/each}
		</div>

		<div class="actions">
			<button class="cancel-btn" type="button" onclick={onCancel}>{m.pipeline_settings_cancel()}</button>
			<button class="save-btn" type="button" onclick={() => onSave(draft)}>{m.pipeline_settings_save()}</button>
		</div>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
		z-index: 200;
	}

	.modal {
		width: 100%;
		max-width: 420px;
		background: #ffffff;
		border-radius: 16px;
		padding: 28px;
	}

	h2 {
		margin: 0 0 18px;
		font-size: 19px;
		font-weight: 700;
		color: #1f2328;
	}

	.fields {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-bottom: 24px;
	}

	.field label {
		display: block;
		margin-bottom: 6px;
		font-size: 13px;
		color: #6b7280;
		font-family: monospace;
	}

	.field input {
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		font-size: 14px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		font-family: inherit;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
	}

	.cancel-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
	}

	.save-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}
</style>
