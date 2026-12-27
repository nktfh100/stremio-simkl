import { installationRepo } from '@/db/installationRepo';
import { InstallationUpsert } from '@/db/types';
import { SimklMovie, SimklShow } from '@/types';
import { nowSeconds } from '@/utils';
import { defaultSelectedCatalogs } from '@shared/catalogs';

export const SIMKL_API = 'https://api.simkl.com';
export const TMDB_API = 'https://api.themoviedb.org';

export const day = 24 * 60 * 60;
export const addonKey = 'k'.repeat(43);

export const createInstallation = (
	overrides: Partial<InstallationUpsert> = {},
) =>
	installationRepo.upsert({
		addonKey,
		simklAccountId: 1,
		simklUsername: 'Demo User',
		accessToken: 'access-1',
		accessExpiresAt: nowSeconds() + 7 * day,
		refreshToken: 'refresh-1',
		refreshExpiresAt: nowSeconds() + 180 * day,
		catalogs: defaultSelectedCatalogs,
		...overrides,
	});

export const tokenResponse = (overrides: Record<string, unknown> = {}) => ({
	access_token: 'access-2',
	refresh_token: 'refresh-2',
	expires_in: 7 * day,
	token_type: 'Bearer',
	scope: 'media:read',
	...overrides,
});

const createMeta = (title: string, year: number, ids: object) => ({
	title,
	year,
	poster: `poster-${title}`,
	ids: { simkl: 10, imdb: `tt-${title}`, ...ids },
});

const listFields = {
	added_to_watchlist_at: null,
	last_watched_at: null,
	status: 'watching',
	user_rating: null,
	watched_episodes_count: 0,
	total_episodes_count: 10,
	not_aired_episodes_count: 0,
};

type ItemOptions<T> = Partial<T> & { year?: number; ids?: object };

export const createMovie = (
	title: string,
	{ year = 2020, ids = {}, ...fields }: ItemOptions<SimklMovie> = {},
) =>
	({
		...listFields,
		...fields,
		movie: createMeta(title, year, ids),
	}) as SimklMovie;

export const createShow = (
	title: string,
	{ year = 2020, ids = {}, ...fields }: ItemOptions<SimklShow> = {},
) =>
	({
		...listFields,
		last_watched: '',
		next_to_watch: 'S01E01',
		...fields,
		show: createMeta(title, year, ids),
	}) as SimklShow;

export const tmdbMovie = {
	id: 5,
	release_date: '2020-04-01',
	genres: [{ id: 1, name: 'Drama' }],
	overview: 'A movie.',
	status: 'Released',
};

export const tmdbShow = {
	id: 6,
	first_air_date: '2018-01-01',
	last_air_date: '2021-01-01',
	genres: [{ id: 2, name: 'Comedy' }],
	in_production: false,
	overview: 'A show.',
	status: 'Ended',
};
