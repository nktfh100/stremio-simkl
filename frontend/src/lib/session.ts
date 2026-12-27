export const backendUrl = import.meta.env.VITE_BACKEND_URL;
export const authStartUrl = `${backendUrl}/auth/simkl/start`;

const reconnectKeyName = 'reconnectAddonKey';

export const initialAddonKey =
	window.location.hash.slice(1) ||
	sessionStorage.getItem(reconnectKeyName) ||
	'';

export const loginFailed =
	new URLSearchParams(window.location.search).get('error') === 'login_failed';

export const showAddonKeyInUrl = (addonKey: string) =>
	window.history.replaceState(
		{},
		'',
		window.location.pathname + (addonKey && `#${addonKey}`),
	);

export const rememberAddonKey = (addonKey: string) =>
	sessionStorage.setItem(reconnectKeyName, addonKey);

sessionStorage.removeItem(reconnectKeyName);
showAddonKeyInUrl(initialAddonKey);
