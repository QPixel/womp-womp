import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			// Consult https://kit.svelte.dev/docs/integrations#preprocessors
			// for more information about preprocessors
			preprocess: [vitePreprocess({})],

			adapter: adapter({
				// See below for an explanation of these options
				routes: { include: ['/*'], exclude: ['<all>'] },
				platformProxy: { persist: { path: './cloudflare-dev/v3' } }
			})
		})
	]
});
