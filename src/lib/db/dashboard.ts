import { desc, eq, sql } from 'drizzle-orm';
import type { ENV } from '../../app';
import { getDB } from './drizzle';
import { Womps } from './schema';

export type CounterData = {
	total: number;
	last_updated: Date;
	updated_by: number;
	resolved_username: string;
};

export type LeaderboardEntry = {
	updated_by: number;
	total: number;
	resolved_username: string;
};

export type LeaderboardData = Record<
	string,
	{
		data: LeaderboardEntry[];
		total: number;
	}
>;

export type DashboardData = {
	counter: CounterData;
	leaderboard: LeaderboardData;
	quarters: string[];
};

type CachedDashboard = {
	latestId: number | null;
	currentQuarter: string;
	counter: Omit<CounterData, 'last_updated'> & { last_updated: string };
	leaderboard: LeaderboardData;
	quarters: string[];
};

const DASHBOARD_CACHE_KEY = 'dashboard_cache_v1';
const DASHBOARD_CACHE_TTL_SECONDS = 3600;
const DEFAULT_QUARTER = '24-Q2';
const LEADERBOARD_LIMIT = 10;

function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
	if (a.total !== b.total) {
		return b.total - a.total;
	}
	if (a.resolved_username < b.resolved_username) {
		return -1;
	}
	if (a.resolved_username > b.resolved_username) {
		return 1;
	}
	return 0;
}

async function resolveUsernames(
	ids: Iterable<number>,
	kv: KVNamespace
): Promise<Map<number, string>> {
	const uniqueIds = Array.from(new Set(ids));
	const entries = await Promise.all(
		uniqueIds.map(async (id) => {
			const username = await kv.get<string>(`user:${id}`);
			return [id, username ?? 'Unknown'] as const;
		})
	);
	return new Map(entries);
}

export async function invalidateDashboardCache(kv: KVNamespace): Promise<void> {
	await kv.delete(DASHBOARD_CACHE_KEY);
}

/**
 * Loads counter, leaderboard, and quarters using a KV snapshot validated
 * against a 1-row MAX(id) check in D1 so normal page loads avoid full table scans.
 */
export async function getDashboardData(env: ENV): Promise<DashboardData> {
	const kv = env.WOMP_KV;
	const db = getDB(env);

	const currentQuarter = (await kv.get<string>('current_quarter')) ?? DEFAULT_QUARTER;

	const [latestIdResult, cached] = await Promise.all([
		db.select({ max_id: sql<number | null>`max(${Womps.id})` }).from(Womps),
		kv.get<CachedDashboard>(DASHBOARD_CACHE_KEY, 'json').catch(() => null)
	]);

	const latestId = latestIdResult[0]?.max_id ?? null;

	if (
		cached &&
		cached.latestId === latestId &&
		cached.currentQuarter === currentQuarter &&
		cached.counter &&
		cached.leaderboard &&
		Array.isArray(cached.quarters)
	) {
		return {
			counter: {
				...cached.counter,
				last_updated: new Date(cached.counter.last_updated)
			},
			leaderboard: cached.leaderboard,
			quarters: cached.quarters
		};
	}

	const [groupedRows, latestQuarterRows] = await db.batch([
		db
			.select({
				quarter: Womps.quarter_id,
				updated_by: Womps.updated_by,
				total: sql<number>`count(*)`.as('total')
			})
			.from(Womps)
			.groupBy(Womps.quarter_id, Womps.updated_by),
		db
			.select({
				updated_by: Womps.updated_by,
				last_updated: Womps.last_updated
			})
			.from(Womps)
			.where(eq(Womps.quarter_id, currentQuarter))
			.orderBy(desc(Womps.last_updated), desc(Womps.id))
			.limit(1)
	]);

	const latestQuarterRow = latestQuarterRows[0];
	const userIds = groupedRows.map((row) => row.updated_by);
	if (latestQuarterRow) {
		userIds.push(latestQuarterRow.updated_by);
	}
	const usernames = await resolveUsernames(userIds, kv);

	const leaderboard: LeaderboardData = {
		all_time: { data: [], total: 0 }
	};
	const allTimeTotals = new Map<number, number>();
	const quarterSet = new Set<string>();

	for (const row of groupedRows) {
		quarterSet.add(row.quarter);
		if (!leaderboard[row.quarter]) {
			leaderboard[row.quarter] = { data: [], total: 0 };
		}
		leaderboard[row.quarter].data.push({
			updated_by: row.updated_by,
			total: row.total,
			resolved_username: usernames.get(row.updated_by) ?? 'Unknown'
		});
		leaderboard[row.quarter].total += row.total;

		allTimeTotals.set(row.updated_by, (allTimeTotals.get(row.updated_by) ?? 0) + row.total);
		leaderboard.all_time.total += row.total;
	}

	for (const [updatedBy, total] of allTimeTotals) {
		leaderboard.all_time.data.push({
			updated_by: updatedBy,
			total,
			resolved_username: usernames.get(updatedBy) ?? 'Unknown'
		});
	}

	for (const entry of Object.values(leaderboard)) {
		entry.data.sort(compareLeaderboardEntries);
		if (entry.data.length > LEADERBOARD_LIMIT) {
			entry.data = entry.data.slice(0, LEADERBOARD_LIMIT);
		}
	}

	const quarters = Array.from(quarterSet).sort((a, b) =>
		a === currentQuarter ? -1 : b === currentQuarter ? 1 : 0
	);

	const currentQuarterTotal = leaderboard[currentQuarter]?.total ?? 0;
	const counter: CounterData =
		latestQuarterRow && latestQuarterRow.last_updated
			? {
					total: currentQuarterTotal,
					last_updated: new Date(latestQuarterRow.last_updated),
					updated_by: latestQuarterRow.updated_by,
					resolved_username: usernames.get(latestQuarterRow.updated_by) ?? 'Unknown'
				}
			: {
					total: 0,
					last_updated: new Date(),
					updated_by: 0,
					resolved_username: 'Unknown'
				};

	const cachePayload: CachedDashboard = {
		latestId,
		currentQuarter,
		counter: {
			...counter,
			last_updated: counter.last_updated.toISOString()
		},
		leaderboard,
		quarters
	};

	await kv.put(DASHBOARD_CACHE_KEY, JSON.stringify(cachePayload), {
		expirationTtl: DASHBOARD_CACHE_TTL_SECONDS
	});

	return {
		counter,
		leaderboard,
		quarters
	};
}
