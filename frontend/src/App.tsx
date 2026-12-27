import Balancer from 'react-wrap-balancer';

import LinkBtn from '@/components/LinkBtn/LinkBtn';
import Setup from '@/components/Setup/Setup';
import { useSetup } from '@/hooks/useSetup';
import { authStartUrl, loginFailed } from '@/lib/session';
import styles from '@/App.module.scss';
import { ADDON_VERSION } from '@shared/version';

export default function App() {
	const { addonKey, setup, isLoading, loadFailed, retryLoad, clearSetup } =
		useSetup();

	return (
		<div className={styles['app']}>
			<div
				className={`${styles['content']} ${
					addonKey ? styles['content--expanded'] : ''
				}`}
			>
				<div className={styles['logos']}>
					<img src="/stremio-logo.svg" alt="Stremio Logo" />
					<p>+</p>
					<img src="/simkl-logo.webp" alt="Simkl Logo" />
				</div>
				<h1 className={styles['title']}>Stremio Simkl Watchlists</h1>
				<h2 className={styles['version']}>v{ADDON_VERSION}</h2>

				<h2 className={styles['description']}>
					<Balancer>
						Unofficial Stremio addon to display your Simkl Watchlists in Stremio
					</Balancer>
				</h2>

				{loginFailed && (
					<p className={styles['error']} role="alert">
						Could not connect to Simkl. Please try again.
					</p>
				)}

				{!addonKey && (
					<div className={styles['button-container']}>
						<LinkBtn href={authStartUrl}>Connect with Simkl</LinkBtn>
					</div>
				)}

				{isLoading && (
					<p className={styles['status']} aria-live="polite">
						Loading installation…
					</p>
				)}

				{loadFailed && (
					<>
						<p className={styles['error']} role="alert">
							Could not load your installation.
						</p>
						<LinkBtn onClick={retryLoad}>Try again</LinkBtn>
					</>
				)}

				{setup && (
					<Setup addonKey={addonKey} setup={setup} onDeleted={clearSetup} />
				)}

				<footer className={styles['credits']}>
					<a href="https://www.themoviedb.org">
						<img src="/tmdb-logo.svg" alt="TMDB" />
					</a>
					<p>
						This product uses the TMDB API but is not endorsed or certified by
						TMDB.
					</p>
				</footer>
			</div>
		</div>
	);
}
