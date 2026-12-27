import { useState } from 'react';

import LinkBtn from '@/components/LinkBtn/LinkBtn';
import { SelectCatalogs } from '@/components/SelectCatalogs/SelectCatalogs';
import DeleteData from '@/components/Setup/DeleteData';
import { useCustomCatalogs } from '@/hooks/useCustomCatalogs';
import { useSaveCatalogs } from '@/hooks/useSaveCatalogs';
import { SetupData } from '@/hooks/useSetup';
import { authStartUrl, rememberAddonKey } from '@/lib/session';
import styles from '@/App.module.scss';
import { SelectedCatalog } from '@shared/catalogs';

const autoSaveDelayMs = 500;

export default function Setup({
	addonKey,
	setup,
	onDeleted,
}: {
	addonKey: string;
	setup: SetupData;
	onDeleted: () => void;
}) {
	const [selectedCatalogs, setSelectedCatalogs] = useState(
		setup.selectedCatalogs,
	);
	const customCatalogs = useCustomCatalogs(addonKey);
	const { isSaving, saveFailed, saveCatalogs } = useSaveCatalogs(addonKey);

	const handleCatalogChange = (catalogs: SelectedCatalog[]) => {
		setSelectedCatalogs(catalogs);
		saveCatalogs(catalogs, autoSaveDelayMs);
	};

	return (
		<>
			<h2 className={styles['welcome']}>Connected as {setup.username}</h2>
			<SelectCatalogs
				selectedCatalogs={selectedCatalogs}
				customCatalogs={customCatalogs}
				onChange={handleCatalogChange}
			/>

			<div className={styles['button-container']}>
				<LinkBtn
					href={authStartUrl}
					onClick={() => rememberAddonKey(addonKey)}
					colorsReversed={true}
				>
					Reconnect Simkl
				</LinkBtn>
			</div>

			{saveFailed && (
				<>
					<p className={styles['error']} role="alert">
						Could not save your catalog choices.
					</p>
					<LinkBtn onClick={() => saveCatalogs(selectedCatalogs)}>
						Try again
					</LinkBtn>
				</>
			)}

			<div className={styles['installation']}>
				<LinkBtn
					href={setup.installLink}
					colorsReversed={true}
					disabled={isSaving || saveFailed}
				>
					{isSaving ? 'Saving…' : 'Install'}
				</LinkBtn>
			</div>

			<DeleteData
				addonKey={addonKey}
				disabled={isSaving}
				onDeleted={onDeleted}
			/>
		</>
	);
}
