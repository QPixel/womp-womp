import type { ENV } from '../../app';
import { getDashboardData, type LeaderboardData } from './dashboard';

export type { LeaderboardData };

export async function getLeaderboard(env: ENV): Promise<LeaderboardData> {
	const { leaderboard } = await getDashboardData(env);
	return leaderboard;
}
