export const schema = `
	PRAGMA journal_mode = WAL;
	PRAGMA synchronous = FULL;
	PRAGMA busy_timeout = 5000;

	CREATE TABLE IF NOT EXISTS installations (
		addon_key TEXT PRIMARY KEY,
		simkl_account_id INTEGER NOT NULL UNIQUE,
		simkl_username TEXT NOT NULL,
		access_token TEXT NOT NULL,
		access_expires_at INTEGER NOT NULL,
		refresh_token TEXT NOT NULL,
		refresh_expires_at INTEGER NOT NULL,
		catalogs_json TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	);
`;
