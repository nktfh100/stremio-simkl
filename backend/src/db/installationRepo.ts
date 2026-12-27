import { SimklTokens } from '@/auth/simklOAuth';
import { decryptString, encryptString } from '@/encryption';
import { isRecord, nowSeconds } from '@/utils';
import { SelectedCatalog } from '@shared/catalogs';
import { getDatabase } from '.';
import { Installation, InstallationRow, InstallationUpsert } from './types';

const parseCatalogs = (catalogsJson: string): SelectedCatalog[] => {
	const catalogs: unknown = JSON.parse(catalogsJson);

	if (!Array.isArray(catalogs)) {
		return [];
	}

	return catalogs as SelectedCatalog[];
};

const toEncryptedTokens = (tokens: SimklTokens): SimklTokens => ({
	accessToken: encryptString(tokens.accessToken),
	accessExpiresAt: tokens.accessExpiresAt,
	refreshToken: encryptString(tokens.refreshToken),
	refreshExpiresAt: tokens.refreshExpiresAt,
});

const toInstallation = (value: unknown): Installation | null => {
	if (!isRecord(value)) {
		return null;
	}

	const row = value as InstallationRow;

	return {
		addonKey: row.addon_key,
		simklAccountId: row.simkl_account_id,
		simklUsername: row.simkl_username,
		accessToken: decryptString(row.access_token),
		accessExpiresAt: row.access_expires_at,
		refreshToken: decryptString(row.refresh_token),
		refreshExpiresAt: row.refresh_expires_at,
		catalogs: parseCatalogs(row.catalogs_json),
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
};

export const installationRepo = {
	getByAddonKey: ({ addonKey }: { addonKey: string }) =>
		toInstallation(
			getDatabase()
				.prepare('SELECT * FROM installations WHERE addon_key = :addonKey')
				.get({ addonKey }),
		),

	getByAccountId: ({ simklAccountId }: { simklAccountId: number }) =>
		toInstallation(
			getDatabase()
				.prepare(
					'SELECT * FROM installations WHERE simkl_account_id = :simklAccountId',
				)
				.get({ simklAccountId }),
		),

	upsert: (installation: InstallationUpsert) =>
		toInstallation(
			getDatabase()
				.prepare(
					`INSERT INTO installations (
						addon_key, simkl_account_id, simkl_username,
						access_token, access_expires_at, refresh_token, refresh_expires_at,
						catalogs_json, created_at, updated_at
					) VALUES (
						:addonKey, :simklAccountId, :simklUsername,
						:accessToken, :accessExpiresAt, :refreshToken, :refreshExpiresAt,
						:catalogsJson, :now, :now
					)
					ON CONFLICT(simkl_account_id) DO UPDATE SET
						simkl_username = excluded.simkl_username,
						access_token = excluded.access_token,
						access_expires_at = excluded.access_expires_at,
						refresh_token = excluded.refresh_token,
						refresh_expires_at = excluded.refresh_expires_at,
						updated_at = excluded.updated_at
					RETURNING *`,
				)
				.get({
					addonKey: installation.addonKey,
					simklAccountId: installation.simklAccountId,
					simklUsername: installation.simklUsername,
					...toEncryptedTokens(installation),
					catalogsJson: JSON.stringify(installation.catalogs),
					now: nowSeconds(),
				}),
		) as Installation,

	updateCatalogs: ({
		addonKey,
		catalogs,
	}: {
		addonKey: string;
		catalogs: SelectedCatalog[];
	}) =>
		toInstallation(
			getDatabase()
				.prepare(
					`UPDATE installations
					SET catalogs_json = :catalogsJson, updated_at = :now
					WHERE addon_key = :addonKey
					RETURNING *`,
				)
				.get({
					addonKey,
					catalogsJson: JSON.stringify(catalogs),
					now: nowSeconds(),
				}),
		),

	updateTokens: ({
		simklAccountId,
		tokens,
	}: {
		simklAccountId: number;
		tokens: SimklTokens;
	}) =>
		toInstallation(
			getDatabase()
				.prepare(
					`UPDATE installations
					SET
						access_token = :accessToken,
						access_expires_at = :accessExpiresAt,
						refresh_token = :refreshToken,
						refresh_expires_at = :refreshExpiresAt,
						updated_at = :now
					WHERE simkl_account_id = :simklAccountId
					RETURNING *`,
				)
				.get({
					simklAccountId,
					...toEncryptedTokens(tokens),
					now: nowSeconds(),
				}),
		),

	delete: ({ addonKey }: { addonKey: string }) => {
		getDatabase()
			.prepare('DELETE FROM installations WHERE addon_key = :addonKey')
			.run({ addonKey });
	},
};
