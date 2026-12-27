import { encryptString } from '@/encryption';
import { BuiltInCatalog, allCatalogs, allSortOptions } from '@shared/catalogs';

export const createV1Config = (
	simklToken: string,
	selectedCatalogs: BuiltInCatalog[],
) =>
	encryptString(
		JSON.stringify({
			simklToken,
			selectedCatalogs: selectedCatalogs
				.map(({ catalog }) => allCatalogs.indexOf(catalog))
				.join(''),
			sortOptions: selectedCatalogs
				.map(({ sort }) => allSortOptions.indexOf(sort))
				.join(''),
		}),
	);
