import type { ENV } from '../../app';
import { getDashboardData } from './dashboard';

export async function getQuarters(env: ENV): Promise<string[]> {
	const { quarters } = await getDashboardData(env);
	return quarters;
}
