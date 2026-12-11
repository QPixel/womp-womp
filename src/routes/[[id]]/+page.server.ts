import { error } from '@sveltejs/kit';
import { getDashboardData } from '#lib/db/dashboard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ platform, params }) => {
	if (params.id !== undefined && !/^\d+$/.test(params.id)) {
		error(404, 'Not found');
	}

	if (!platform?.env) {
		throw new Error('Missing env');
	}

	const { leaderboard, counter, quarters } = await getDashboardData(platform.env);

	return {
		leaderboard,
		counter,
		quarters,
		id: params.id ? parseInt(params.id, 10) : null
	};
};
