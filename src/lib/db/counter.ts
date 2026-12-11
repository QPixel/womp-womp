import type { ENV } from '../../app';
import { getDashboardData, type CounterData } from './dashboard';

export type { CounterData };

export async function getCounterData(env: ENV): Promise<CounterData> {
	const { counter } = await getDashboardData(env);
	return counter;
}
