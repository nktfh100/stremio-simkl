import { Express } from 'express';

import { withInstallationAccessToken } from '@/auth/tokenManager';
import {
	CatalogRequest,
	buildCatalog,
	buildCustomCatalog,
	getSimklListType,
	parseCatalogExtra,
} from '@/catalog';
import { getCustomListItems } from '@/customLists';
import { Installation } from '@/db/types';
import { findInstallationOrSend404 } from '@/installation';
import { hashToken, markUserActive } from '@/lib/activeUsers';
import {
	SimklMediaType,
	StremioMediaType,
	convertStremioMediaTypeToSimkl,
} from '@/lib/mediaTypes';
import { sendSimklError } from '@/lib/simklError';
import { getWatchList } from '@/watchList';
import { getCustomListId, isCustomCatalogId } from '@shared/catalogs';

const getCatalogItems = async (
	installation: Installation,
	simklMediaType: SimklMediaType,
	catalogRequest: CatalogRequest,
) => {
	const { catalogName } = catalogRequest;
	const accountId = installation.simklAccountId;

	if (isCustomCatalogId(catalogName)) {
		const listItems = await withInstallationAccessToken(installation, (token) =>
			getCustomListItems({
				accountId,
				token,
				listId: getCustomListId(catalogName),
			}),
		);

		return buildCustomCatalog({ ...catalogRequest, catalogName }, listItems);
	}

	const userHistory = await withInstallationAccessToken(installation, (token) =>
		getWatchList({
			accountId,
			token,
			type: simklMediaType,
			status: getSimklListType(catalogName),
		}),
	);

	return buildCatalog(catalogRequest, userHistory);
};

export default function registerV2CatalogRoute(app: Express) {
	app.get(
		'/v2/:addonKey/catalog/:type/:list/:extra?.json',
		async (req, res, next) => {
			try {
				const installation = findInstallationOrSend404(req, res);
				if (!installation) return;

				const simklMediaType = convertStremioMediaTypeToSimkl(req.params.type);
				if (!simklMediaType) {
					res.status(400).send({ error: 'Invalid list type' });
					return;
				}

				const items = await getCatalogItems(installation, simklMediaType, {
					mediaType: req.params.type as StremioMediaType,
					catalogName: req.params.list,
					...parseCatalogExtra(req.params.extra),
					selectedCatalogs: installation.catalogs,
				});

				markUserActive(hashToken(installation.addonKey));
				res.set('Cache-Control', 'no-cache').send({ metas: items });
			} catch (error) {
				sendSimklError(error, req, res, next);
			}
		},
	);
}
