import { useState } from 'react';
import styles from './SelectCatalogs.module.scss';
import {
	CatalogId,
	CustomCatalog,
	SelectedCatalog,
	SortOption,
	allCatalogs,
	getCatalogLabel,
	isCustomCatalog,
	toSelectedCatalogs,
} from '@shared/catalogs';
import { CatalogItem } from './CatalogItem';

import { DndProvider } from 'react-dnd-multi-backend';
import { HTML5toTouch } from 'rdndmb-html5-to-touch';

type CatalogSelection = SelectedCatalog & { selected: boolean };

const toCatalogSelections = (
	selectedCatalogs: SelectedCatalog[],
): CatalogSelection[] => {
	const selectedIds = new Set(selectedCatalogs.map(({ catalog }) => catalog));
	const unselected = toSelectedCatalogs(allCatalogs).filter(
		({ catalog }) => !selectedIds.has(catalog),
	);

	return [
		...selectedCatalogs.map((entry) => ({ ...entry, selected: true })),
		...unselected.map((entry) => ({ ...entry, selected: false })),
	];
};

const addCustomCatalogs = (
	catalogs: CatalogSelection[],
	customCatalogs: CustomCatalog[],
): CatalogSelection[] => {
	const customCatalogsById = new Map(
		customCatalogs.map((entry) => [entry.catalog, entry]),
	);
	const knownIds = new Set(catalogs.map(({ catalog }) => catalog));

	return [
		...catalogs.map((entry) =>
			isCustomCatalog(entry)
				? {
						...entry,
						name: customCatalogsById.get(entry.catalog)?.name ?? entry.name,
					}
				: entry,
		),
		...customCatalogs
			.filter(({ catalog }) => !knownIds.has(catalog))
			.map((entry) => ({ ...entry, selected: false })),
	];
};

export const SelectCatalogs = ({
	selectedCatalogs,
	customCatalogs,
	onChange,
}: {
	selectedCatalogs: SelectedCatalog[];
	customCatalogs: CustomCatalog[];
	onChange: (catalogs: SelectedCatalog[]) => void;
}) => {
	const [catalogSelections, setCatalogSelections] = useState(() =>
		toCatalogSelections(selectedCatalogs),
	);
	const orderedCatalogs = addCustomCatalogs(catalogSelections, customCatalogs);

	const updateCatalogs = (catalogs: CatalogSelection[]) => {
		setCatalogSelections(catalogs);
		onChange(catalogs.filter(({ selected }) => selected));
	};

	const toggleSelect = (catalog: CatalogId) => {
		updateCatalogs(
			orderedCatalogs.map((c) =>
				c.catalog === catalog ? { ...c, selected: !c.selected } : c,
			),
		);
	};

	const setSort = (catalog: CatalogId, sort: SortOption) => {
		updateCatalogs(
			orderedCatalogs.map((c) => (c.catalog === catalog ? { ...c, sort } : c)),
		);
	};

	const moveCatalog = (fromIndex: number, toIndex: number) => {
		const updatedCatalogs = [...orderedCatalogs];
		const [movedItem] = updatedCatalogs.splice(fromIndex, 1);
		updatedCatalogs.splice(toIndex, 0, movedItem);

		updateCatalogs(updatedCatalogs);
	};

	return (
		<div className={styles['catalog-container']}>
			<h2>Catalogs:</h2>

			<div className={styles['catalog-list']}>
				<DndProvider options={HTML5toTouch}>
					{orderedCatalogs.map((entry, index) => (
						<CatalogItem
							key={entry.catalog}
							catalog={entry.catalog}
							label={getCatalogLabel(entry)}
							index={index}
							moveCatalog={moveCatalog}
							toggleSelect={toggleSelect}
							setSort={setSort}
							isSelected={entry.selected}
							sort={entry.sort}
						/>
					))}
				</DndProvider>
			</div>
		</div>
	);
};
