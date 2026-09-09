<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';

	let {
		title,
		message,
		confirmLabel,
		danger = false,
		onConfirm,
		onCancel
	}: {
		title: string;
		message: string;
		confirmLabel: string;
		danger?: boolean;
		onConfirm: () => void;
		onCancel: () => void;
	} = $props();
</script>

<div class="overlay" role="presentation" onclick={onCancel}>
	<div class="dialog" role="alertdialog" aria-modal="true" aria-label={title} onclick={(e) => e.stopPropagation()}>
		<h2>{title}</h2>
		<p>{message}</p>

		<div class="actions">
			<button class="cancel-btn" type="button" onclick={onCancel}>
				{m.dialog_cancel()}
			</button>
			<button class="confirm-btn" class:danger type="button" onclick={onConfirm}>
				{confirmLabel}
			</button>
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

	.dialog {
		width: 100%;
		max-width: 400px;
		background: #ffffff;
		border-radius: 16px;
		padding: 28px;
	}

	h2 {
		margin: 0 0 10px;
		font-size: 19px;
		font-weight: 700;
		color: #1f2328;
	}

	p {
		margin: 0 0 24px;
		font-size: 14px;
		line-height: 1.5;
		color: #6b7280;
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

	.confirm-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}

	.confirm-btn.danger {
		background: #b91c1c;
	}

	.confirm-btn.danger:hover {
		background: #991717;
	}

	.confirm-btn:not(.danger):hover {
		background: #184a7e;
	}
</style>
