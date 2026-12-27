import { useRef, useState } from 'react';

import { backendUrl } from '@/lib/session';
import { SelectedCatalog } from '@shared/catalogs';

const saveTimeoutMs = 15000;

const putCatalogs = async (
	addonKey: string,
	selectedCatalogs: SelectedCatalog[],
) => {
	const response = await fetch(`${backendUrl}/api/setup/${addonKey}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ selectedCatalogs }),
		signal: AbortSignal.timeout(saveTimeoutMs),
	});

	if (!response.ok) {
		throw new Error('Could not save catalogs');
	}
};

export const useSaveCatalogs = (addonKey: string) => {
	const [isSaving, setIsSaving] = useState(false);
	const [saveFailed, setSaveFailed] = useState(false);
	const saveTimeout = useRef<number>();
	const latestSaveId = useRef(0);
	const saveQueue = useRef(Promise.resolve());

	const saveCatalogs = (catalogs: SelectedCatalog[], delayMs = 0) => {
		const saveId = ++latestSaveId.current;
		const isLatest = () => saveId === latestSaveId.current;

		const save = async () => {
			if (!isLatest()) {
				return;
			}

			const succeeded = await putCatalogs(addonKey, catalogs).then(
				() => true,
				() => false,
			);

			if (isLatest()) {
				setSaveFailed(!succeeded);
				setIsSaving(false);
			}
		};

		setIsSaving(true);
		setSaveFailed(false);
		window.clearTimeout(saveTimeout.current);
		saveTimeout.current = window.setTimeout(() => {
			saveQueue.current = saveQueue.current.then(save);
		}, delayMs);
	};

	return { isSaving, saveFailed, saveCatalogs };
};
