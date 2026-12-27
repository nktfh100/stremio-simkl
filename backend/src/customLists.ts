import axios from 'axios';

import getClient from '@/cache';
import { SimklItem } from '@/catalog';
import { deleteCache, readCache, writeCache } from '@/lib/jsonCache';
import { shareRequest } from '@/lib/shareRequest';
import { queueSimklRequest } from '@/lib/simklQueue';
import {
	SimklPage,
	getSimklV2CustomListItems,
	getSimklV2CustomLists,
	isSimklV2AccountFree,
} from '@/simkl';
import { SimklCustomList, SimklCustomListItem } from '@/types';
import { isRecord, nowSeconds } from '@/utils';
import { getActivities } from '@/watchList';
import {
	CustomCatalog,
	defaultCatalogSort,
	toCustomCatalogId,
} from '@shared/catalogs';

const day = 24 * 60 * 60;
const setupMaxAge = 60;
const freeAccountMaxAge = 10 * 60;
const listTTL = 7 * day;
// Outlives the cached lists, so deleting an account can find them
const indexTTL = 8 * day;

const maxPages = 4;

const catalogTypes: Partial<Record<string, CustomCatalog['type']>> = {
	movies: 'movie',
	tv: 'series',
	anime: 'anime',
};

type Account = { accountId: number; token: string };

type CustomList = {
	id: number;
	name: string;
	type: CustomCatalog['type'];
	isAuto: boolean;
	updatedAt: string;
};

type CachedIndex = {
	changedAt: string | null;
	checkedAt: number;
	isFree: boolean;
	lists: CustomList[];
};

type CachedList = { updatedAt: string; items: SimklItem[] };

const indexKey = (accountId: number) => `simkl:custom-lists:${accountId}`;

const listKey = (accountId: number, listId: number) =>
	`simkl:custom-list:${accountId}:${listId}`;

const getAllPages = async <T>(
	accountId: number,
	getPage: (page: number) => Promise<SimklPage<T> | null>,
	page = 1,
): Promise<T[] | null> => {
	const result = await queueSimklRequest(accountId, () => getPage(page));
	if (!result) return null;

	const { entries, totalPages } = result;
	if (page >= Math.min(totalPages, maxPages)) return entries;

	const nextEntries = await getAllPages(accountId, getPage, page + 1);
	return nextEntries && [...entries, ...nextEntries];
};

const toCustomList = (list: SimklCustomList): CustomList[] => {
	const type = catalogTypes[list.media_type];

	return type
		? [
				{
					id: list.id,
					name: list.name,
					type,
					isAuto: list.type === 'auto',
					updatedAt: list.updated_at,
				},
			]
		: [];
};

const downloadIndex = async ({ accountId, token }: Account) => {
	const isFree = await queueSimklRequest(accountId, () =>
		isSimklV2AccountFree(token),
	);
	const lists = isFree
		? null
		: await getAllPages(accountId, (page) =>
				getSimklV2CustomLists(token, accountId, page),
			);

	return { lists: (lists ?? []).flatMap(toCustomList), isFree: !lists };
};

const isIndexFresh = ({ checkedAt, isFree }: CachedIndex, maxAge: number) =>
	nowSeconds() - checkedAt <
	(isFree ? Math.min(maxAge, freeAccountMaxAge) : maxAge);

const deleteRemovedLists = async (
	accountId: number,
	previous: CustomList[],
	current: CustomList[],
) => {
	const currentIds = new Set(current.map(({ id }) => id));
	const removedKeys = previous
		.filter(({ id }) => !currentIds.has(id))
		.map(({ id }) => listKey(accountId, id));

	if (removedKeys.length) await deleteCache(removedKeys);
};

const getIndex = async (
	account: Account,
	maxAge: number,
): Promise<CustomList[]> => {
	if (!getClient()) return (await downloadIndex(account)).lists;

	const { accountId, token } = account;
	const activities = await getActivities(accountId, token);
	const changedAt = activities.custom_lists?.lists?.all ?? null;
	const key = indexKey(accountId);

	return shareRequest(`${key}:${changedAt}:${maxAge}`, async () => {
		const cached = await readCache<CachedIndex>(key);
		if (cached?.changedAt === changedAt && isIndexFresh(cached, maxAge)) {
			return cached.lists;
		}

		const { lists, isFree } = await downloadIndex(account);
		const index = { changedAt, checkedAt: nowSeconds(), isFree, lists };
		await writeCache(key, index, indexTTL);
		await deleteRemovedLists(accountId, cached?.lists ?? [], lists);
		return lists;
	});
};

const toSimklItem = (
	{ title, year, poster, anime_type, ids }: SimklCustomListItem,
	type: CustomList['type'],
): SimklItem[] => {
	if (!ids.imdb) return [];

	const meta = {
		title,
		year,
		poster,
		ids: { simkl: ids.simkl_id, imdb: ids.imdb, tmdb: ids.tmdb },
	};

	return [type === 'movie' ? { movie: meta } : { show: meta, anime_type }];
};

const isMissingListError = (error: unknown) => {
	if (!axios.isAxiosError(error)) return false;

	const { status, data } = error.response ?? {};
	return (
		status === 404 ||
		(status === 403 && isRecord(data) && data.error === 'private_list')
	);
};

const downloadList = async (
	{ accountId, token }: Account,
	{ id, type }: CustomList,
) => {
	try {
		const items = await getAllPages(accountId, (page) =>
			getSimklV2CustomListItems(token, id, page),
		);

		return items && items.flatMap((item) => toSimklItem(item, type));
	} catch (error) {
		if (isMissingListError(error)) return null;

		throw error;
	}
};

export const getCustomCatalogs = async (
	account: Account,
): Promise<CustomCatalog[]> =>
	(await getIndex(account, setupMaxAge)).map(({ id, name, type }) => {
		const catalog = toCustomCatalogId(id);

		return { catalog, sort: defaultCatalogSort(catalog), name, type };
	});

export const getCustomListItems = async ({
	listId,
	...account
}: Account & { listId: number }): Promise<SimklItem[]> => {
	const list = (await getIndex(account, day)).find(({ id }) => id === listId);
	if (!list) return [];

	const { updatedAt, isAuto } = list;
	const key = listKey(account.accountId, listId);

	return shareRequest(`${key}:${updatedAt}`, async () => {
		const cached = await readCache<CachedList>(key);
		if (cached?.updatedAt === updatedAt) return cached.items;

		const items = await downloadList(account, list);
		if (!items) return [];

		await writeCache(key, { updatedAt, items }, isAuto ? day : listTTL);
		return items;
	});
};

export const deleteCustomLists = async (accountId: number) => {
	const index = await readCache<CachedIndex>(indexKey(accountId));

	await deleteCache([
		indexKey(accountId),
		...(index?.lists ?? []).map(({ id }) => listKey(accountId, id)),
	]);
};
