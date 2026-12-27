import { useEffect, useState } from 'react';

import { backendUrl } from '@/lib/session';
import { CustomCatalog } from '@shared/catalogs';

export const useCustomCatalogs = (addonKey: string) => {
	const [customCatalogs, setCustomCatalogs] = useState<CustomCatalog[]>([]);

	useEffect(() => {
		const controller = new AbortController();

		const loadCustomCatalogs = async () => {
			try {
				const response = await fetch(
					`${backendUrl}/api/setup/${addonKey}/lists`,
					{ signal: controller.signal },
				);

				if (!response.ok) {
					throw new Error('Could not load custom lists');
				}

				setCustomCatalogs((await response.json()).customCatalogs);
			} catch {
				if (!controller.signal.aborted) {
					setCustomCatalogs([]);
				}
			}
		};

		loadCustomCatalogs();

		return () => {
			controller.abort();
		};
	}, [addonKey]);

	return customCatalogs;
};
