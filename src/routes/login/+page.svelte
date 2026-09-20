<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { locales, getLocale, setLocale, type Locale } from '$lib/paraglide/runtime.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth } from '$lib/stores/auth.svelte';

	const localeLabels: Record<string, string> = {
		en: 'English',
		es: 'Español',
		it: 'Italiano',
		de: 'Deutsch',
		fr: 'Français',
		pt: 'Português',
		zh: '中文'
	};

	let currentLocale = $state(getLocale());

	function handleLocaleChange(event: Event) {
		const value = (event.target as HTMLSelectElement).value as Locale;
		setLocale(value);
	}

	let email = $state('');
	let password = $state('');
	let loading = $state(false);
	let error = $state(page.url.searchParams.get('expired') ? m.login_session_expired() : '');

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		error = '';
		loading = true;

		try {
			const res = await fetch('/api/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email, password })
			});

			const data = await res.json();

			if (!res.ok) {
				error = m.login_error_generic();
				return;
			}

			auth.login(data.token, data.user);
			goto('/');
		} catch (err) {
			error = m.login_error_generic();
		} finally {
			loading = false;
		}
	}
</script>

<div class="page">
	<div class="card">
		<div class="lang-switcher">
			<select value={currentLocale} onchange={handleLocaleChange} aria-label="Language">
				{#each locales as locale}
					<option value={locale}>{localeLabels[locale] ?? locale}</option>
				{/each}
			</select>
		</div>

		<div class="icon">
			<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
				<path
					d="M12 2L13.8 9.2 21 11l-7.2 1.8L12 20l-1.8-7.2L3 11l7.2-1.8L12 2z"
					fill="white"
				/>
			</svg>
		</div>

		<h1>{m.login_title()}</h1>
		<p class="subtitle">{m.login_subtitle()}</p>

		<form onsubmit={handleSubmit}>
			<div class="field">
				<label for="email">{m.login_email_label()}</label>
				<input
					id="email"
					name="email"
					type="email"
					autocomplete="email"
					placeholder={m.login_email_placeholder()}
					bind:value={email}
					required
				/>
			</div>

			<div class="field">
				<label for="password">{m.login_password_label()}</label>
				<input
					id="password"
					name="password"
					type="password"
					autocomplete="current-password"
					bind:value={password}
					required
				/>
			</div>

			{#if error}
				<p class="error" role="alert">{error}</p>
			{/if}

			<button type="submit" disabled={loading}>
				{loading ? m.login_button_loading() : m.login_button()}
			</button>
		</form>

		<p class="footer">
			{m.login_reviewer_line1()}<br />
			{m.login_reviewer_line2()}
		</p>
	</div>
</div>

<style>
	.page {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		background: #ffffff;
		padding: 24px;
	}

	.card {
		position: relative;
		width: 100%;
		max-width: 460px;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 20px;
		padding: 48px 44px;
		text-align: center;
	}

	.lang-switcher {
		position: absolute;
		top: 20px;
		right: 20px;
	}

	.lang-switcher select {
		font-size: 13px;
		color: #6b7280;
		background: transparent;
		border: 1px solid #c9c3b4;
		border-radius: 6px;
		padding: 4px 8px;
		cursor: pointer;
	}

	.lang-switcher select:focus {
		outline: none;
		border-color: #1e5c9c;
	}

	.icon {
		width: 60px;
		height: 60px;
		margin: 0 auto 20px;
		border-radius: 50%;
		background: #1e5c9c;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.icon svg {
		width: 24px;
		height: 24px;
	}

	h1 {
		margin: 0 0 6px;
		font-size: 28px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 32px;
		font-size: 15px;
		color: #6b7280;
	}

	form {
		text-align: left;
	}

	.field {
		margin-bottom: 18px;
	}

	label {
		display: block;
		margin-bottom: 6px;
		font-size: 14px;
		color: #4b5563;
	}

	input {
		width: 100%;
		box-sizing: border-box;
		padding: 12px 14px;
		font-size: 15px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		background: #ffffff;
		color: #1f2328;
	}

	input::placeholder {
		color: #9ca3af;
	}

	input:focus {
		outline: none;
		border-color: #1e5c9c;
		box-shadow: 0 0 0 3px rgba(30, 92, 156, 0.15);
	}

	.error {
		margin: -6px 0 14px;
		font-size: 14px;
		color: #b91c1c;
	}

	button[type='submit'] {
		width: 100%;
		padding: 14px;
		margin-top: 6px;
		font-size: 16px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}

	button[type='submit']:hover:not(:disabled) {
		background: #184a7e;
	}

	button[type='submit']:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.footer {
		margin: 24px 0 0;
		font-size: 13px;
		line-height: 1.6;
		color: #8a8574;
	}
</style>
