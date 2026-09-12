<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { ModelClass, ClassMember } from '$lib/domain/modelClass';
	import { PHASE_ORDER } from '$lib/domain/pipeline';
	import { phaseIndexLabel, classMemberStatusLabel } from '$lib/domain/labels';
	import { pipelineStatusColor } from '$lib/domain/colors';
	import MemberStepperModal from './MemberStepperModal.svelte';

	let {
		phaseIndex,
		pipelineName,
		modelClass,
		onRetry,
		onDeleteRequest
	}: {
		phaseIndex: number;
		pipelineName: string;
		modelClass: ModelClass;
		onRetry: (member: ClassMember) => void;
		onDeleteRequest: (member: ClassMember) => void;
	} = $props();

	let openStepperFor = $state<ClassMember | null>(null);

	const activeMembers = $derived(modelClass.members.filter((m) => !m.discarded));
	const completedCount = $derived(activeMembers.filter((m) => m.status === 'completed').length);

	function icon(status: ClassMember['status']): string {
		switch (status) {
			case 'completed':
				return '✓';
			case 'in_progress':
				return '▶';
			case 'errored':
				return '!';
		}
	}

	function memberPhaseLabel(member: ClassMember): string {
		return phaseIndexLabel(member.currentPhaseIndex, PHASE_ORDER[member.currentPhaseIndex]);
	}
</script>

<h2>{m.population_class_title({ number: phaseIndex })}</h2>
<p class="subtitle">
	{pipelineName}-classe —
	{m.population_class_subtitle({ completed: completedCount, total: activeMembers.length })}
</p>

<div class="rows">
	{#each activeMembers as member (member.id)}
		<div class="row" class:errored={member.status === 'errored'}>
			<span class="icon" style="background:{pipelineStatusColor(member.status)}">
				{icon(member.status)}
			</span>
			<div class="info">
				<div class="name">{m.population_variant_name({ n: member.index })}</div>
				<div class="status" class:errored-text={member.status === 'errored'}>
					{classMemberStatusLabel(member.status, memberPhaseLabel(member), member.attempts)}
				</div>
			</div>

			{#if member.status === 'errored'}
				<button class="secondary-btn" type="button" onclick={() => onRetry(member)}>
					{m.population_retry()}
				</button>
				<button class="danger-btn" type="button" onclick={() => onDeleteRequest(member)}>
					{m.population_delete_member()}
				</button>
			{:else}
				<button class="secondary-btn" type="button" onclick={() => (openStepperFor = member)}>
					{m.population_open_stepper()}
				</button>
			{/if}
		</div>
	{/each}
</div>

<div class="notice">
	ℹ {m.population_merge_notice()}
</div>

{#if openStepperFor}
	<MemberStepperModal member={openStepperFor} onClose={() => (openStepperFor = null)} />
{/if}

<style>
	h2 {
		margin: 0 0 4px;
		font-size: 20px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 20px;
		font-size: 14px;
		color: #6b7280;
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-bottom: 20px;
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

	.row.errored {
		background: #fbe9ea;
		border-color: #f0c2c6;
	}

	.icon {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 13px;
		font-weight: 700;
		color: #1f2328;
		flex-shrink: 0;
	}

	.info {
		flex: 1;
		min-width: 0;
	}

	.name {
		font-weight: 700;
		color: #1f2328;
		font-size: 15px;
	}

	.status {
		font-size: 13px;
		color: #6b7280;
		margin-top: 2px;
	}

	.status.errored-text {
		color: #b91c1c;
	}

	.secondary-btn {
		padding: 10px 16px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
		white-space: nowrap;
	}

	.danger-btn {
		padding: 10px 16px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #b91c1c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
		white-space: nowrap;
	}

	.notice {
		display: flex;
		gap: 8px;
		font-size: 13px;
		color: #6b7280;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		padding: 12px 16px;
	}
</style>
