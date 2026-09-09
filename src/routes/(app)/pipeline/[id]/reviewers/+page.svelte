<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import { daysSince } from '$lib/utils/time';

	type Reviewer = {
		email: string;
		name: string | null;
		roleLabel: string | null;
		status: 'active' | 'pending';
		invitedAt: string; // ISO 8601 UTC
	};

	const pipelineId = page.params.id;

	const AVATAR_COLORS = ['#cfe0f5', '#f3d9a4', '#f5d4d9', '#d6ead9', '#e3d6f5'];

	function avatarColor(email: string): string {
		let hash = 0;
		for (const char of email) hash = (hash * 31 + char.charCodeAt(0)) % AVATAR_COLORS.length;
		return AVATAR_COLORS[hash];
	}

	function initials(name: string): string {
		return name
			.split(' ')
			.map((part) => part[0])
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}

	function translateErrorCode(code: string | undefined, fallback: string): string {
		switch (code) {
			case 'EMAIL_REQUIRED':
				return m.reviewers_error_email_required();
			case 'ALREADY_INVITED':
				return m.reviewers_error_already_invited();
			default:
				return fallback;
		}
	}

	let pipelineName = $state('');
	let reviewers = $state<Reviewer[]>([]);
	let loading = $state(true);
	let error = $state('');
	let newEmail = $state('');
	let submitting = $state(false);

	async function loadReviewers() {
		loading = true;
		error = '';
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/reviewers`, {
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			const data = await res.json();
			pipelineName = data.pipelineName ?? pipelineId;
			reviewers = data.reviewers ?? [];
		} catch {
			error = m.reviewers_error_load();
		} finally {
			loading = false;
		}
	}

	loadReviewers();

	async function inviteReviewer(event: SubmitEvent) {
		event.preventDefault();
		if (!newEmail.trim()) return;

		submitting = true;
		error = '';
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/reviewers`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({ email: newEmail.trim() })
			});
			const data = await res.json();

			if (!res.ok) {
				error = translateErrorCode(data.error, m.reviewers_error_invite());
				return;
			}

			reviewers = data.reviewers;
			newEmail = '';
		} catch {
			error = m.reviewers_error_invite();
		} finally {
			submitting = false;
		}
	}

	let reviewerToRevoke = $state<Reviewer | null>(null);

	function requestRevokeReviewer(reviewer: Reviewer) {
		reviewerToRevoke = reviewer;
	}

	async function confirmRevokeReviewer() {
		if (!reviewerToRevoke) return;
		const email = reviewerToRevoke.email;
		reviewerToRevoke = null;

		try {
			const res = await fetch(
				`/api/pipelines/${pipelineId}/reviewers/${encodeURIComponent(email)}`,
				{
					method: 'DELETE',
					headers: { Authorization: `Bearer ${auth.token}` }
				}
			);
			const data = await res.json();
			reviewers = data.reviewers ?? reviewers.filter((r) => r.email !== email);
		} catch {
			error = m.reviewers_error_revoke();
		}
	}
</script>

<div class="card">
	<button class="back-btn" type="button" onclick={() => goto('/')}>← {m.reviewers_back()}</button>

	<h1>{m.reviewers_title()}</h1>
	<p class="subtitle">{m.reviewers_subtitle({ pipelineName })}</p>

	{#if loading}
		<p class="status-text">{m.reviewers_loading()}</p>
	{:else}
		{#if reviewers.length === 0}
			<p class="status-text">{m.reviewers_empty()}</p>
		{:else}
			<div class="rows">
				{#each reviewers as reviewer (reviewer.email)}
					<div class="row">
						<div class="avatar" style="background:{avatarColor(reviewer.email)}">
							{reviewer.name ? initials(reviewer.name) : '?'}
						</div>
						<div class="row-info">
							<div class="row-name">{reviewer.name ?? reviewer.email}</div>
							<div class="row-meta">
								{#if reviewer.status === 'active'}
									{reviewer.email}{#if reviewer.roleLabel}
										· {reviewer.roleLabel}{/if}
								{:else}
									{daysSince(reviewer.invitedAt) === 0
										? m.reviewers_invited_today()
										: m.reviewers_invited_days_ago({ days: daysSince(reviewer.invitedAt) })}
								{/if}
							</div>
						</div>
						<span class="badge {reviewer.status}">
							{reviewer.status === 'active'
								? m.reviewers_status_active()
								: m.reviewers_status_pending()}
						</span>
						<button
							class="icon-btn"
							type="button"
							aria-label={m.reviewers_revoke_aria()}
							onclick={() => requestRevokeReviewer(reviewer)}
						>
							✕
						</button>
					</div>
				{/each}
			</div>
		{/if}

		<hr />

		<form class="invite-form" onsubmit={inviteReviewer}>
			<label for="invite-email">{m.reviewers_invite_label()}</label>
			<div class="invite-row">
				<input
					id="invite-email"
					type="email"
					placeholder={m.reviewers_invite_placeholder()}
					bind:value={newEmail}
					required
				/>
				<button type="submit" disabled={submitting}>
					{submitting ? m.reviewers_invite_button_loading() : m.reviewers_invite_button()}
				</button>
			</div>
			{#if error}
				<p class="error" role="alert">{error}</p>
			{/if}
		</form>
	{/if}
</div>

{#if reviewerToRevoke}
	<ConfirmDialog
		title={m.reviewers_revoke_title()}
		message={m.reviewers_revoke_message({ name: reviewerToRevoke.name ?? reviewerToRevoke.email })}
		confirmLabel={m.reviewers_revoke_confirm()}
		danger
		onConfirm={confirmRevokeReviewer}
		onCancel={() => (reviewerToRevoke = null)}
	/>
{/if}

<style>
	.card {
		width: 100%;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 20px;
		padding: 32px 36px;
	}

	.back-btn {
		background: none;
		border: none;
		color: #6b7280;
		font-size: 14px;
		cursor: pointer;
		padding: 0;
		margin-bottom: 20px;
	}

	.back-btn:hover {
		color: #1f2328;
	}

	h1 {
		margin: 0 0 4px;
		font-size: 24px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 24px;
		font-size: 14px;
		color: #6b7280;
	}

	.status-text {
		font-size: 14px;
		color: #6b7280;
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 16px 20px;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
	}

	.avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 13px;
		font-weight: 700;
		color: #1f2328;
		flex-shrink: 0;
	}

	.row-info {
		flex: 1;
		min-width: 0;
	}

	.row-name {
		font-weight: 700;
		color: #1f2328;
		font-size: 15px;
	}

	.row-meta {
		font-size: 13px;
		color: #6b7280;
		margin-top: 2px;
	}

	.badge {
		padding: 6px 14px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
		white-space: nowrap;
	}

	.badge.active {
		background: #d9f0e3;
		color: #1a7a4c;
	}

	.badge.pending {
		background: #f6e3c4;
		color: #8a5a1f;
	}

	.icon-btn {
		width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: none;
		border: none;
		color: #6b7280;
		cursor: pointer;
		flex-shrink: 0;
	}

	.icon-btn:hover {
		color: #b91c1c;
	}

	hr {
		border: none;
		border-top: 1px solid #e3ddd0;
		margin: 28px 0 20px;
	}

	.invite-form label {
		display: block;
		margin-bottom: 10px;
		font-size: 14px;
		color: #6b7280;
	}

	.invite-row {
		display: flex;
		gap: 10px;
	}

	.invite-row input {
		flex: 1;
		padding: 12px 14px;
		font-size: 15px;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
	}

	.invite-row button {
		padding: 12px 22px;
		font-size: 15px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 10px;
		cursor: pointer;
		white-space: nowrap;
	}

	.invite-row button:hover:not(:disabled) {
		background: #184a7e;
	}

	.invite-row button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.error {
		margin: 10px 0 0;
		font-size: 13px;
		color: #b91c1c;
	}
</style>
