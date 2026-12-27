import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { app, setupStorage } from './helpers/app';
import { addonKey } from './helpers/fixtures';

setupStorage();

describe('app', () => {
	it('redirects the root to the frontend', async () => {
		const response = await request(app).get('/').expect(302);

		expect(response.headers.location).toBe('http://frontend.test');
	});

	it('reports health', async () => {
		const response = await request(app).get('/health').expect(200);

		expect(response.text).toBe('OK');
	});

	it.each([
		`/v2/${addonKey}/manifest.json`,
		`/v2/${addonKey}/configure`,
		`/v2/${addonKey}/catalog/movie/simkl-completed-movie.json`,
		`/api/setup/${addonKey}`,
		'/auth/simkl/start',
		'/auth/simkl/callback',
	])('hides the referrer on %s', async (path) => {
		const response = await request(app).get(path);

		expect(response.headers['referrer-policy']).toBe('no-referrer');
	});

	it('does not change the referrer policy of V1 routes', async () => {
		const response = await request(app).get('/manifest.json');

		expect(response.headers).not.toHaveProperty('referrer-policy');
	});

	it('returns client errors with their own status', async () => {
		await request(app)
			.put(`/api/setup/${addonKey}`)
			.set('Content-Type', 'application/json')
			.send('{broken')
			.expect(400);
	});
});

describe('metrics', () => {
	it('rejects requests without credentials', async () => {
		const response = await request(app).get('/metrics').expect(401);

		expect(response.headers['www-authenticate']).toContain('Basic');
	});

	it('counts requests by route', async () => {
		await request(app).get('/health');
		await request(app).get('/not/a/known/route').expect(404);

		const response = await request(app)
			.get('/metrics')
			.auth('metrics-user', 'metrics-password')
			.expect(200);

		expect(response.text).toMatch(
			/http_requests_total\{method="GET",route="\/health",code="200"\} \d+/,
		);
		expect(response.text).not.toContain('/not/a/known/route');
	});
});
