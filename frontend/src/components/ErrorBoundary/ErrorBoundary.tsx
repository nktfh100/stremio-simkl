import { Component, ReactNode } from 'react';

import LinkBtn from '@/components/LinkBtn/LinkBtn';

import styles from './ErrorBoundary.module.scss';

export default class ErrorBoundary extends Component<
	{ children: ReactNode },
	{ hasError: boolean }
> {
	state = { hasError: false };

	static getDerivedStateFromError() {
		return { hasError: true };
	}

	render() {
		if (this.state.hasError) {
			return (
				<main className={styles['error-boundary']} role="alert">
					<h1>Something went wrong</h1>
					<p>Please refresh the page and try again.</p>
					<LinkBtn onClick={() => window.location.reload()}>
						Refresh page
					</LinkBtn>
				</main>
			);
		}

		return this.props.children;
	}
}
