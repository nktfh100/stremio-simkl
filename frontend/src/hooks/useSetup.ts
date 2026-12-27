import { useEffect, useState } from 'react';

import { backendUrl, initialAddonKey, showAddonKeyInUrl } from '@/lib/session';
import { SelectedCatalog } from '@shared/catalogs';

export type SetupData = {
	username: string;
	selectedCatalogs: SelectedCatalog[];
	installLink: string;
};

export const useSetup = () => {
	const [addonKey, setAddonKey] = useState(initialAddonKey);
	const [setup, setSetup] = useState<SetupData>();
	const [loadFailed, setLoadFailed] = useState(false);
	const [loadAttempt, setLoadAttempt] = useState(0);

	const clearSetup = () => {
		showAddonKeyInUrl('');
		setAddonKey('');
		setSetup(undefined);
	};

	useEffect(() => {
		if (!addonKey) {
			return;
		}

		const controller = new AbortController();

		const loadSetup = async () => {
			try {
				const response = await fetch(`${backendUrl}/api/setup/${addonKey}`, {
					signal: controller.signal,
				});

				if (response.status === 404) {
					clearSetup();
					return;
				}

				if (!response.ok) {
					throw new Error('Could not load installation');
				}

				setSetup(await response.json());
			} catch {
				if (!controller.signal.aborted) {
					setLoadFailed(true);
				}
			}
		};

		loadSetup();

		return () => {
			controller.abort();
		};
	}, [addonKey, loadAttempt]);

	const retryLoad = () => {
		setLoadFailed(false);
		setLoadAttempt((attempt) => attempt + 1);
	};

	return {
		addonKey,
		setup,
		isLoading: Boolean(addonKey) && !setup && !loadFailed,
		loadFailed,
		retryLoad,
		clearSetup,
	};
};
