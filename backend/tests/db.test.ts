import { describe, expect, it } from 'vitest';

import { closeDatabase, getDatabase, initDatabase } from '@/db';
import { installationRepo } from '@/db/installationRepo';
import { getConfig } from '@/lib/config';
import { CatalogType, SortOption } from '@shared/catalogs';

import { setupStorage } from './helpers/app';
import { addonKey, createInstallation } from './helpers/fixtures';

setupStorage();

const catalogs = [
	{ catalog: CatalogType.ANIME_WATCHING, sort: SortOption.TITLE },
];

describe('database', () => {
	it('opens only once', () => {
		const database = getDatabase();
		initDatabase();

		expect(getDatabase()).toBe(database);
	});

	it('throws when it is not open', () => {
		closeDatabase();

		expect(() => getDatabase()).toThrow('Database has not been initialized');
	});

	it('fails to start when the file cannot be opened', () => {
		const { sqlite } = getConfig();
		const { path } = sqlite;
		closeDatabase();
		sqlite.path = '/missing-folder/test.sqlite';

		try {
			expect(() => initDatabase()).toThrow();
		} finally {
			sqlite.path = path;
		}
	});
});

describe('installationRepo', () => {
	it('finds an installation by key and by account', () => {
		const installation = createInstallation();

		expect(installationRepo.getByAddonKey({ addonKey })).toEqual(installation);
		expect(installationRepo.getByAccountId({ simklAccountId: 1 })).toEqual(
			installation,
		);
		expect(installationRepo.getByAccountId({ simklAccountId: 2 })).toBeNull();
	});

	it('does not store plaintext tokens', () => {
		createInstallation();

		const row = JSON.stringify(
			getDatabase().prepare('SELECT * FROM installations').get(),
		);

		expect(row).not.toContain('access-1');
		expect(row).not.toContain('refresh-1');
	});

	it('keeps the key and catalogs when an account connects again', () => {
		createInstallation({ catalogs });

		expect(
			createInstallation({
				addonKey: 'n'.repeat(43),
				simklUsername: 'New Name',
				accessToken: 'access-2',
			}),
		).toMatchObject({
			addonKey,
			catalogs,
			simklUsername: 'New Name',
			accessToken: 'access-2',
		});
		expect(
			getDatabase()
				.prepare('SELECT count(*) AS count FROM installations')
				.get(),
		).toMatchObject({ count: 1 });
	});

	it('updates catalogs', () => {
		createInstallation();

		expect(
			installationRepo.updateCatalogs({ addonKey, catalogs })?.catalogs,
		).toEqual(catalogs);
	});

	it('returns null when it updates an unknown installation', () => {
		expect(installationRepo.updateCatalogs({ addonKey, catalogs })).toBeNull();
		expect(
			installationRepo.updateTokens({
				simklAccountId: 9,
				tokens: {
					accessToken: 'a',
					accessExpiresAt: 1,
					refreshToken: 'r',
					refreshExpiresAt: 1,
				},
			}),
		).toBeNull();
	});

	it('uses an empty list when the stored catalogs are not a list', () => {
		createInstallation();
		getDatabase().exec("UPDATE installations SET catalogs_json = '{}'");

		expect(installationRepo.getByAddonKey({ addonKey })?.catalogs).toEqual([]);
	});
});
