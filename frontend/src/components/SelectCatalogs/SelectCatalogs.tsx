import { useState } from 'react';
import styles from './SelectCatalogs.module.scss';
import {
	CatalogType,
	SelectedCatalog,
	SortOption,
	allCatalogs,
	defaultCatalogSort,
} from '@shared/catalogs';
import { CatalogItem } from './CatalogItem';

import { DndProvider } from 'react-dnd-multi-backend';
import { HTML5toTouch } from 'rdndmb-html5-to-touch';

type CatalogSelection = {
	name: CatalogType;
	selected: boolean;
	sort: SortOption;
};

const toCatalogSelections = (selectedCatalogs: SelectedCatalog[]) => {
	const selectedCatalogsByName = new Map(
		selectedCatalogs.map(({ catalog, sort }) => [catalog, sort]),
	);
	const selected = selectedCatalogs.map(({ catalog, sort }) => ({
		name: catalog,
		selected: true,
		sort,
	}));
	const unselected = allCatalogs
		.filter((catalog) => !selectedCatalogsByName.has(catalog))
		.map((catalog) => ({
			name: catalog,
			selected: false,
			sort: defaultCatalogSort(catalog),
		}));

	return [...selected, ...unselected];
};

export const SelectCatalogs = ({
	selectedCatalogs,
	onChange,
}: {
	selectedCatalogs: SelectedCatalog[];
	onChange: (catalogs: SelectedCatalog[]) => void;
}) => {
	const [orderedCatalogs, setOrderedCatalogs] = useState<CatalogSelection[]>(
		() => toCatalogSelections(selectedCatalogs),
	);

	const updateCatalogs = (catalogs: CatalogSelection[]) => {
		setOrderedCatalogs(catalogs);
		onChange(
			catalogs
				.filter((c) => c.selected)
				.map(({ name, sort }) => ({ catalog: name, sort })),
		);
	};

	const toggleSelect = (catalog: CatalogType) => {
		updateCatalogs(
			orderedCatalogs.map((c) =>
				c.name === catalog ? { ...c, selected: !c.selected } : c,
			),
		);
	};

	const setSort = (catalog: CatalogType, sort: SortOption) => {
		updateCatalogs(
			orderedCatalogs.map((c) => (c.name === catalog ? { ...c, sort } : c)),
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
					{orderedCatalogs.map(({ name, selected, sort }, index) => (
						<CatalogItem
							key={name}
							catalog={name}
							index={index}
							moveCatalog={moveCatalog}
							toggleSelect={toggleSelect}
							setSort={setSort}
							isSelected={selected}
							sort={sort}
						/>
					))}
				</DndProvider>
			</div>
		</div>
	);
};
