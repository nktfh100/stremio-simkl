import nock from 'nock';
import type { LoggerOptions } from 'pino';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';

import { app } from './helpers/app';
import { SIMKL_API, addonKey } from './helpers/fixtures';

const { lines } = vi.hoisted(() => ({ lines: [] as string[] }));

vi.mock('pino', async (importOriginal) => {
	const original = await importOriginal<typeof import('pino')>();
	const pino = ({ transport: _transport, ...options }: LoggerOptions) =>
		original.pino(
			{ ...options, level: 'debug' },
			{ write: (line: string) => lines.push(line) },
		);

	return { ...original, pino: Object.assign(pino, original.pino) };
});

const getOutput = () => lines.join('');

beforeEach(() => {
	lines.length = 0;
});

describe('logging', () => {
	it.each([
		'simklToken',
		'accessToken',
		'refreshToken',
		'codeVerifier',
		'addonKey',
		'installLink',
		'token',
	])('hides %s', (name) => {
		logger.info({ [name]: 'secret-value', nested: { [name]: 'secret-value' } });

		expect(getOutput()).toContain('[Redacted]');
		expect(getOutput()).not.toContain('secret-value');
	});

	it('does not log request details of errors', () => {
		const error = Object.assign(new Error('failed'), {
			config: { headers: { Authorization: 'secret-value' } },
		});
		logger.error({ err: error }, 'Request failed');

		expect(getOutput()).toContain('failed');
		expect(getOutput()).not.toContain('secret-value');
	});

	it('does not log secrets when a Simkl login fails', async () => {
		nock(SIMKL_API).post('/oauth2/token').query(true).reply(503);
		const start = await request(app).get('/auth/simkl/start');
		const state = new URL(start.headers.location).searchParams.get('state');

		await request(app)
			.get('/auth/simkl/callback')
			.set('Cookie', `simkl_oauth_state=${state}`)
			.query({ state, code: 'secret-code' });

		expect(getOutput()).toContain('Simkl V2 authorization failed');
		expect(getOutput()).toContain('status code 503');
		['v2-secret', 'secret-code', 'code_verifier', String(state)].forEach(
			(secret) => expect(getOutput()).not.toContain(secret),
		);
	});

	it.each([
		[`/v2/${addonKey}/configure`, addonKey, '/v2/[addon-key]/configure'],
		[`/api/setup/${addonKey}`, addonKey, '/api/setup/[addon-key]'],
		[`/${'c'.repeat(64)}/configure`, 'c'.repeat(64), '/[config]/configure'],
		[
			'/auth/simkl/callback?code=secret-value&state=secret-value',
			'secret-value',
			'code=[redacted]&state=[redacted]',
		],
	])('hides secrets in the URL %s', async (path, secret, expected) => {
		await request(app).get(path);

		expect(getOutput()).toContain(expected);
		expect(getOutput()).not.toContain(secret);
	});

	it('does not log health checks', async () => {
		await request(app).get('/health');

		expect(getOutput()).toBe('');
	});

	it.each([
		['/manifest.json', 'info'],
		['/v2/short/manifest.json', 'warn'],
		[`/v2/${addonKey}/manifest.json`, 'error'],
	])('logs %s with level %s', async (path, level) => {
		await request(app).get(path);

		expect(JSON.parse(lines[lines.length - 1]).level).toBe(level);
	});
});
