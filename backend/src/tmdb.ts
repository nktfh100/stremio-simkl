import axios from 'axios';
import PQueue from 'p-queue';

import { readCache, writeCache } from '@/lib/jsonCache';
import { CleanedTMDBMovie, CleanedTMDBShow } from '@/types';
import { cleanTMDBMovieMeta, cleanTMDBShowMeta } from '@/utils';
import { getConfig } from './lib/config';
import { getLogger } from './lib/requestContext';
import { StremioMediaType } from './lib/mediaTypes';

const TMDB_API = 'https://api.themoviedb.org/3';

const tmdbAxios = axios.create({
	baseURL: TMDB_API,
	timeout: 5000,
	headers: {
		Authorization: `Bearer ${getConfig().tmdbApiKey}`,
	},
});

// TMDB allows about 40 requests per second
const tmdbQueue = new PQueue({
	concurrency: 10,
	interval: 1000,
	intervalCap: 20,
	strict: true,
});

const cacheTTL = 60 * 60 * 24 * 30;
const missCacheTTL = 60 * 60 * 24;

export type CleanedTMDBMeta = CleanedTMDBMovie | CleanedTMDBShow;

const endpoints: Record<
	StremioMediaType,
	{
		path: string;
		cacheKey: (tmdbId: string) => string;
		clean: (data: any) => CleanedTMDBMeta;
	}
> = {
	[StremioMediaType.Movie]: {
		path: 'movie',
		cacheKey: (tmdbId) => `tmdb:movie:${tmdbId}`,
		clean: cleanTMDBMovieMeta,
	},
	[StremioMediaType.Series]: {
		path: 'tv',
		cacheKey: (tmdbId) => `tmdb:tv:${tmdbId}`,
		clean: cleanTMDBShowMeta,
	},
	[StremioMediaType.Anime]: {
		path: 'tv',
		cacheKey: (tmdbId) => `tmdb:tv:${tmdbId}`,
		clean: cleanTMDBShowMeta,
	},
};

export async function getTMDBMeta(
	tmdbId: string,
	type: StremioMediaType,
): Promise<CleanedTMDBMeta | null> {
	const endpoint = endpoints[type];
	if (!tmdbId || !endpoint) return null;

	const key = endpoint.cacheKey(tmdbId);

	// null = known to be missing on TMDB
	const cached = await readCache<CleanedTMDBMeta | null>(key);
	if (cached !== undefined) return cached;

	try {
		const result = await tmdbQueue.add(() =>
			tmdbAxios.get(`/${endpoint.path}/${tmdbId}`),
		);

		const cleanedMeta = endpoint.clean(result.data);

		await writeCache(key, cleanedMeta, cacheTTL);

		return cleanedMeta;
	} catch (error: any) {
		const details = {
			err: error,
			tmdbId,
			type,
			status: error.response?.status,
		};

		if (isMissing(error)) {
			getLogger('tmdb').debug(details, 'TMDB item not found');
			await writeCache(key, null, missCacheTTL);
		} else {
			getLogger('tmdb').error(details, 'TMDB API ERROR');
		}

		return null;
	}
}

const isMissing = (error: any) => error.response?.status === 404;
