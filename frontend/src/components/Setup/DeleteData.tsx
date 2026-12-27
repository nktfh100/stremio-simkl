import { useState } from 'react';

import LinkBtn from '@/components/LinkBtn/LinkBtn';
import { backendUrl } from '@/lib/session';
import styles from '@/App.module.scss';

const confirmMessage =
	'Delete your data? Your addon will stop working. Remove it from Stremio too.';

export default function DeleteData({
	addonKey,
	disabled,
	onDeleted,
}: {
	addonKey: string;
	disabled: boolean;
	onDeleted: () => void;
}) {
	const [isDeleting, setIsDeleting] = useState(false);
	const [deleteFailed, setDeleteFailed] = useState(false);

	const deleteData = async () => {
		if (!window.confirm(confirmMessage)) {
			return;
		}

		setIsDeleting(true);
		setDeleteFailed(false);

		try {
			const response = await fetch(`${backendUrl}/api/setup/${addonKey}`, {
				method: 'DELETE',
			});

			if (!response.ok && response.status !== 404) {
				throw new Error('Could not delete data');
			}

			onDeleted();
		} catch {
			setDeleteFailed(true);
			setIsDeleting(false);
		}
	};

	return (
		<>
			{deleteFailed && (
				<p className={styles['error']} role="alert">
					Could not delete your data. Please try again.
				</p>
			)}

			<div className={styles['button-container']}>
				<LinkBtn onClick={deleteData} disabled={disabled || isDeleting}>
					{isDeleting ? 'Deleting…' : 'Delete my data'}
				</LinkBtn>
			</div>
		</>
	);
}
