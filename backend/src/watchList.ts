import getClient from '@/cache';
import { simklListTypes } from '@/catalog';
import { deleteCache, readCache, writeCache } from '@/lib/jsonCache';
import { SimklMediaType } from '@/lib/mediaTypes';
import { shareRequest } from '@/lib/shareRequest';
import { queueSimklRequest } from '@/lib/simklQueue';
import {
	SimklActivities,
	SimklListStatus,
	getSimklV2Activities,
	getSimklV2UserWatchList,
} from '@/simkl';
import { SimklHistoryResponse } from '@/types';

const activitiesTTL = 60;
const watchListTTL = 6 * 60 * 60;

type CachedWatchList = {
	changedAt: string;
	history: SimklHistoryResponse;
};

type WatchListRequest = {
	accountId: number;
	token: string;
	type: SimklMediaType;
	status: SimklListStatus;
};

const activityGroups = {
	[SimklMediaType.Movie]: 'movies',
	[SimklMediaType.Show]: 'tv_shows',
	[SimklMediaType.Anime]: 'anime',
} as const;

const activitiesKey = (accountId: number) => `simkl:activities:${accountId}`;

const watchListKey = (
	accountId: number,
	type: SimklMediaType,
	status: SimklListStatus,
) => `simkl:list:${accountId}:${type}:${status}`;

export const getActivities = (accountId: number, token: string) => {
	const key = activitiesKey(accountId);

	return shareRequest(key, async () => {
		const cached = await readCache<SimklActivities>(key);
		if (cached) return cached;

		const activities = await queueSimklRequest(accountId, () =>
			getSimklV2Activities(token),
		);
		await writeCache(key, activities, activitiesTTL);
		return activities;
	});
};

export const getWatchList = async ({
	accountId,
	token,
	type,
	status,
}: WatchListRequest): Promise<SimklHistoryResponse> => {
	const download = () =>
		queueSimklRequest(accountId, () =>
			getSimklV2UserWatchList(token, type, status),
		);

	if (!getClient()) return download();

	const activities = await getActivities(accountId, token);
	const changedAt = activities[activityGroups[type]]?.all;
	const key = watchListKey(accountId, type, status);

	return shareRequest(`${key}:${changedAt}`, async () => {
		const cached = await readCache<CachedWatchList>(key);
		if (changedAt && cached?.changedAt === changedAt) return cached.history;

		const history = await download();
		await writeCache(key, { changedAt, history }, watchListTTL);
		return history;
	});
};

export const deleteWatchLists = (accountId: number) =>
	deleteCache([
		activitiesKey(accountId),
		...Object.values(SimklMediaType).flatMap((type) =>
			Object.values(simklListTypes).map((status) =>
				watchListKey(accountId, type, status),
			),
		),
	]);
