<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { ClassMember } from '$lib/domain/modelClass';
	import { CLASS_MEMBER_PHASE_RANGE } from '$lib/domain/modelClass';
	import { PHASE_ORDER } from '$lib/domain/pipeline';
	import { phaseIndexLabel, classMemberStatusLabel, phaseNumberLabel, pipelinePhaseLabel } from '$lib/domain/labels';
	import { pipelineStatusColor } from '$lib/domain/colors';
	import DetailModal from './DetailModal.svelte';

	let { member, onClose }: { member: ClassMember; onClose: () => void } = $props();

	const [start, end] = CLASS_MEMBER_PHASE_RANGE;
	const phaseIndices = Array.from({ length: end - start + 1 }, (_, i) => start + i);

	function phaseStatusFor(index: number): 'completed' | 'in_progress' | 'errored' | 'todo' {
		if (index < member.currentPhaseIndex) return 'completed';
		if (index > member.currentPhaseIndex) return 'todo';
		return member.status;
	}

	function icon(status: string): string {
		switch (status) {
			case 'completed':
				return '✓';
			case 'in_progress':
				return '▶';
			case 'errored':
				return '✕';
			default:
				return '▪';
		}
	}
</script>

<DetailModal title={m.population_variant_name({ n: member.index })} {onClose}>
	<ul class="mini-stepper">
		{#each phaseIndices as index}
			{@const status = phaseStatusFor(index)}
			<li>
				<span
					class="mini-icon"
					style="background:{status === 'todo' ? '#e2ded2' : pipelineStatusColor(status)}"
				>
					{icon(status)}
				</span>
				{phaseIndexLabel(index, PHASE_ORDER[index])}
			</li>
		{/each}
	</ul>
</DetailModal>

<style>
	.mini-stepper {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.mini-stepper li {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 14px;
		color: #1f2328;
	}

	.mini-icon {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 11px;
		flex-shrink: 0;
	}
</style>
