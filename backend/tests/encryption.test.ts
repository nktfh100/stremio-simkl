import { beforeAll, describe, expect, it } from 'vitest';

import {
	decrypt,
	decryptConfig,
	decryptString,
	encryptString,
	initEncryption,
} from '@/encryption';
import {
	CatalogType,
	SortOption,
	allCatalogs,
	toSelectedCatalogs,
} from '@shared/catalogs';

import { createV1Config } from './helpers/v1Config';

beforeAll(() => {
	initEncryption();
});

describe('encryption', () => {
	it('encrypts strings with a new IV each time', () => {
		const first = encryptString('secret');

		expect(first).not.toContain('secret');
		expect(first).not.toBe(encryptString('secret'));
		expect(decryptString(first)).toBe('secret');
	});

	it('keeps catalog order and sort in V1 configs', () => {
		const selectedCatalogs = [
			{ catalog: CatalogType.SERIES_WATCHING, sort: SortOption.MY_RATING },
			{ catalog: CatalogType.MOVIE_PLAN_TO_WATCH, sort: SortOption.TITLE },
		];

		expect(decryptConfig(createV1Config('token', selectedCatalogs))).toEqual({
			simklToken: 'token',
			selectedCatalogs,
		});
	});

	it('reads V1 configs without sort options', () => {
		const config = encryptString(
			JSON.stringify({ simklToken: 'token', selectedCatalogs: '029' }),
		);

		expect(decryptConfig(config)).toEqual({
			simklToken: 'token',
			selectedCatalogs: toSelectedCatalogs([
				CatalogType.MOVIE_PLAN_TO_WATCH,
				CatalogType.SERIES_WATCHING,
			]),
		});
	});

	it('reads the oldest V1 configs, which hold only a token', () => {
		expect(decryptConfig(encryptString('plain-token'))).toEqual({
			simklToken: 'plain-token',
			selectedCatalogs: toSelectedCatalogs(allCatalogs),
		});
	});

	it('returns an empty config for unreadable data', () => {
		expect(decrypt('not-encrypted')).toEqual({
			simklToken: '',
			selectedCatalogs: '',
		});
	});
});
