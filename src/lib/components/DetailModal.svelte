<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { Snippet } from 'svelte';

	let {
		title,
		onClose,
		children
	}: {
		title: string;
		onClose: () => void;
		children: Snippet;
	} = $props();
</script>

<div class="overlay" role="presentation" onclick={onClose}>
	<div class="dialog" role="dialog" aria-modal="true" aria-label={title} onclick={(e) => e.stopPropagation()}>
		<div class="header">
			<h2>{title}</h2>
			<button class="close-btn" type="button" onclick={onClose} aria-label={m.dialog_close()}>
				✕
			</button>
		</div>

		<div class="content">
			{@render children()}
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
		max-width: 440px;
		background: #ffffff;
		border-radius: 16px;
		padding: 28px;
	}

	.header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		margin-bottom: 16px;
	}

	h2 {
		margin: 0;
		font-size: 19px;
		font-weight: 700;
		color: #1f2328;
	}

	.close-btn {
		width: 28px;
		height: 28px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: none;
		border: none;
		color: #6b7280;
		cursor: pointer;
		flex-shrink: 0;
	}

	.close-btn:hover {
		color: #1f2328;
	}

	.content {
		font-size: 14px;
		color: #1f2328;
		line-height: 1.6;
	}
</style>
