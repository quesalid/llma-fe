<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import { backend } from '$lib/stores/backend.svelte';
	import * as m from '$lib/paraglide/messages.js';

	let { children } = $props();

	onMount(() => {
		if (!auth.isLoggedIn) {
			goto('/login');
			return;
		}
		auth.startSession();
		backend.load();
	});

	function handleLogout() {
		auth.endSession();
		goto('/login');
	}
</script>

{#if auth.isLoggedIn}
	<div class="shell">
		<header class="top-bar">
			<nav class="nav" aria-label="Menu">
				<a href="/">{m.nav_home()}</a>
				<a href="/tools">{m.nav_tools()}</a>
			</nav>
			<span class="user-label">{auth.user?.name}</span>
			<button class="logout-btn" type="button" onclick={handleLogout}>{m.home_logout()}</button>
		</header>

		<main>
			{@render children()}
		</main>
	</div>
{/if}

<style>
	.shell {
		min-height: 100vh;
		background: #ffffff;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.top-bar {
		width: 100%;
		max-width: 800px;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 12px;
		padding: 24px 24px 0;
	}

	.nav {
		display: flex;
		gap: 16px;
		margin-right: auto;
	}

	.nav a {
		font-size: 14px;
		color: #1e5c9c;
		text-decoration: none;
	}

	.nav a:hover {
		text-decoration: underline;
	}

	.user-label {
		font-size: 14px;
		color: #6b7280;
	}

	.logout-btn {
		padding: 8px 14px;
		font-size: 14px;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
	}

	.logout-btn:hover {
		background: #f4f1ea;
	}

	main {
		width: 100%;
		max-width: 800px;
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
</style>
