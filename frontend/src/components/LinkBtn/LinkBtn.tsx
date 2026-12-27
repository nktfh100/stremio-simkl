import styles from './LinkBtn.module.scss';

export default function LinkBtn({
	href,
	children,
	onClick,
	colorsReversed,
	disabled,
}: {
	href?: string;
	onClick?: () => void;
	children: React.ReactNode;
	colorsReversed?: boolean;
	disabled?: boolean;
}) {
	const className = `${styles['link-btn']} ${
		colorsReversed ? styles['link-btn--reversed'] : ''
	}`;
	if (href) {
		return (
			<a
				href={disabled ? undefined : href}
				onClick={onClick}
				aria-disabled={disabled}
				className={className}
			>
				{children}
			</a>
		);
	}

	return (
		<button
			type="button"
			onClick={onClick}
			className={className}
			disabled={disabled}
		>
			{children}
		</button>
	);
}
