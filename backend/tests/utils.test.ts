import { describe, expect, it } from 'vitest';

import {
	StremioMediaType,
	convertStremioMediaTypeToSimkl,
} from '@/lib/mediaTypes';
import { generateRPDBPosterUrl, mediaHasRPDBPoster } from '@/rpdb';
import {
	createReleaseInfo,
	generatePosterUrl,
	isRecord,
	parseSortOption,
	slugify,
	validateCatalogs,
} from '@/utils';
import { CatalogType, SortOption } from '@shared/catalogs';

import { tmdbMovie, tmdbShow } from './helpers/fixtures';

const { Movie, Series, Anime } = StremioMediaType;

describe('utils', () => {
	it.each([
		['', 'poster_no_pic.png'],
		['12/abc', 'posters/12/abc_m.webp'],
	])('builds the poster URL for "%s"', (poster, expected) => {
		expect(generatePosterUrl(poster)).toBe(
			`https://wsrv.nl/?url=https://simkl.in/${expected}`,
		);
	});

	it.each([
		[undefined, ''],
		['Demo  User!', 'demo_user'],
	])('slugifies %s', (value, expected) => {
		expect(slugify(value)).toBe(expected);
	});

	it.each([
		['no metadata', Movie, null, ''],
		['a movie', Movie, tmdbMovie, '2020'],
		['a movie without a date', Movie, { ...tmdbMovie, release_date: '' }, ''],
		['an ended show', Series, tmdbShow, '2018 - 2021'],
		[
			'a running show',
			Series,
			{ ...tmdbShow, in_production: true },
			'2018 - Present',
		],
		[
			'a one-year show',
			Series,
			{ ...tmdbShow, last_air_date: '2018-12-01' },
			'2018',
		],
		['an unaired show', Series, { ...tmdbShow, first_air_date: '' }, ''],
	])('creates release info for %s', (_name, type, meta, expected) => {
		expect(createReleaseInfo(type, meta)).toBe(expected);
	});

	it('removes unknown catalogs, repairs sorts, and merges duplicates', () => {
		expect(
			validateCatalogs([
				null,
				'unknown',
				CatalogType.SERIES_WATCHING,
				{ catalog: CatalogType.MOVIE_PLAN_TO_WATCH, sort: 'My Rating' },
				{ catalog: CatalogType.SERIES_WATCHING, sort: SortOption.TITLE },
			]),
		).toEqual([
			{ catalog: CatalogType.SERIES_WATCHING, sort: SortOption.TITLE },
			{ catalog: CatalogType.MOVIE_PLAN_TO_WATCH, sort: SortOption.YEAR },
		]);
	});

	it('parses sort options', () => {
		expect(parseSortOption('Title')).toBe(SortOption.TITLE);
		expect(parseSortOption('Unknown')).toBeNull();
	});

	it.each([
		[{}, true],
		[null, false],
		['text', false],
	])('checks whether %j is a record', (value, expected) => {
		expect(isRecord(value)).toBe(expected);
	});
});

describe('media types', () => {
	it.each([
		[Movie, 'movies'],
		[Series, 'shows'],
		[Anime, 'anime'],
		['channel', null],
	])('converts %s to %s', (type, expected) => {
		expect(convertStremioMediaTypeToSimkl(type)).toBe(expected);
	});
});

describe('RPDB posters', () => {
	it('builds the poster URL', () => {
		expect(generateRPDBPosterUrl('tt1')).toBe(
			'https://api.ratingposterdb.com/rpdb-key/imdb/poster-default/tt1.jpg',
		);
	});

	it.each([
		['anime', Anime, tmdbShow, false],
		['missing metadata', Movie, null, false],
		['a released movie', Movie, tmdbMovie, true],
		[
			'a movie in production',
			Movie,
			{ ...tmdbMovie, status: 'In Production' },
			false,
		],
		['a planned movie', Movie, { ...tmdbMovie, status: 'Planned' }, false],
		['an aired show', Series, tmdbShow, true],
		['an unaired show', Series, { ...tmdbShow, last_air_date: '' }, false],
	])('checks %s', (_name, type, meta, expected) => {
		expect(mediaHasRPDBPoster(type, meta)).toBe(expected);
	});
});
