import { error } from '@sveltejs/kit';
import { getDashboardData } from '#lib/db/dashboard.ts';
import type { PageServerLoad } from './$types';
import { env } from 'cloudflare:workers';

export const load: PageServerLoad = async ({ params }) => {
	if (params.id !== undefined && !/^\d+$/.test(params.id)) {
		error(404, 'Not found');
	}

	if (!env.WOMP_DB || !env.WOMP_KV) {
		throw new Error('Missing env bindings');
	}

	const { leaderboard, counter, quarters } = await getDashboardData(env);

	return {
		leaderboard,
		counter,
		quarters,
		id: params.id ? parseInt(params.id, 10) : null
	};
};
