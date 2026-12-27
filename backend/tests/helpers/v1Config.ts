import { encryptString } from '@/encryption';
import { SelectedCatalog, allCatalogs, allSortOptions } from '@shared/catalogs';

export const createV1Config = (
	simklToken: string,
	selectedCatalogs: SelectedCatalog[],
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
