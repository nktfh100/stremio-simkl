# Stremio Simkl Watchlists Addon
Stremio addon to display your Simkl Watchlists.

## Install addon

[Install addon](https://stremio-simkl.malachi.io)


## Features

- Choose which Simkl catalogs to show + reorder support
- Show your Simkl custom lists, and lists that you follow or share (Simkl PRO or VIP only). Sort them by list order, year or title.
- Sort each Simkl catalog by recently added, last watched, rating, year or title. Series and anime can also be sorted by total episodes, your progress or next episode date.
- Optional RPDB posters.


## Development

Node.js 26 or newer is required.

1. Create `.env` files inside the `backend` and `frontend` folders based on the `.env.example` files.

2. You will need a TMDB API key, an RPDB API key (optional), Simkl V2 app, and an encryption key and salt.

   - To create a Simkl app, visit: [Simkl Developer Settings](https://simkl.com/settings/developer/).
   - Generate `ENCRYPTION_KEY` and `ENCRYPTION_SALT` with `openssl rand -hex 32`.
   - Changing encryption key/salt invalidates existing install links.
   - Register the V2 app as a Simkl **Server apps & services** app. Its redirect URI must exactly match `SIMKL_V2_REDIRECT_URI`.
   - Set `SQLITE_PATH` to a persistent local path. In Docker, mount `/data` and use `/data/stremio-simkl.sqlite`.
   - When `ENABLE_METRICS=true`, set both `METRICS_USER` and `METRICS_PASSWORD`.

3. Install dependencies for both the frontend and backend:

   ```sh
   npm run install
   ```

4. Start the development environment, which includes the Redis server, frontend, and backend:

   ```sh
   npm run dev
   ```

This will run the following commands concurrently:
- `start:redis`: Starts the Redis server using Docker Compose.
- `dev:frontend`: Starts the frontend development server.
- `dev:backend`: Starts the backend development server.



To run the backend tests with a coverage report:

```bash
cd backend && npm test
```

A Husky pre-commit hook runs the lint, formatting, build, and test checks for both apps before each commit. To run them yourself, use `npm run check`.

## Tech Stack

The backend uses SQLite for V2 installations and Redis to cache Simkl lists and TMDB API responses.

The user configuration for the addon (Simkl user token) is encrypted using aes-192-cbc.



### Backend

- Typescript
- Node.js
- Express
- Redis (for caching)
- Prometheus (for metrics)
- Pino (structured logging)

### Frontend

- Typescript
- React
- Vite
- Sass
- React DnD (drag and drop)


## Contributing

Contributions are welcome!
if you have any suggestions or issues please open an issue or a pull request.
