import { SimklTokens } from '@/auth/simklOAuth';
import { SelectedCatalog } from '@shared/catalogs';

export type Installation = SimklTokens & {
	addonKey: string;
	simklAccountId: number;
	simklUsername: string;
	catalogs: SelectedCatalog[];
	createdAt: number;
	updatedAt: number;
};

export type InstallationUpsert = Omit<Installation, 'createdAt' | 'updatedAt'>;

export type InstallationRow = {
	addon_key: string;
	simkl_account_id: number;
	simkl_username: string;
	access_token: string;
	access_expires_at: number;
	refresh_token: string;
	refresh_expires_at: number;
	catalogs_json: string;
	created_at: number;
	updated_at: number;
};
