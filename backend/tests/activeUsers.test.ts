import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import getClient from '@/cache';
import { countActiveUsers, hashToken, markUserActive } from '@/lib/activeUsers';

import { app } from './helpers/app';

vi.mock('@/cache', () => ({ default: vi.fn() }));

const redis = { zAdd: vi.fn(), zCount: vi.fn() };

const getMetrics = async () =>
	(
		await request(app)
			.get('/metrics')
			.auth('metrics-user', 'metrics-password')
			.expect(200)
	).text;

beforeEach(() => {
	vi.mocked(getClient).mockReturnValue(redis as never);
	redis.zAdd.mockResolvedValue(1);
	redis.zCount.mockResolvedValue(7);
});

describe('active users', () => {
	it('hashes tokens to a short stable id', () => {
		expect(hashToken('secret')).toMatch(/^[0-9a-f]{12}$/);
		expect(hashToken('secret')).toBe(hashToken('secret'));
		expect(hashToken('secret')).not.toBe(hashToken('other'));
	});

	it('stores the time a user was seen', () => {
		markUserActive('user');

		expect(redis.zAdd).toHaveBeenCalledWith('users:active', {
			score: expect.any(Number),
			value: 'user',
		});
	});

	it('ignores Redis write errors', async () => {
		redis.zAdd.mockRejectedValue(new Error('redis down'));

		expect(() => markUserActive('user')).not.toThrow();
	});

	it('does nothing without Redis', () => {
		vi.mocked(getClient).mockReturnValue(undefined);

		expect(() => markUserActive('user')).not.toThrow();
		expect(countActiveUsers(60)).toBeUndefined();
	});

	it('publishes the count as a metric', async () => {
		expect(await getMetrics()).toContain('active_users 7');
	});

	it('removes the metric without Redis', async () => {
		vi.mocked(getClient).mockReturnValue(undefined);

		expect(await getMetrics()).not.toMatch(/^active_users \d/m);
	});

	it('keeps metrics available when Redis fails', async () => {
		redis.zCount.mockRejectedValue(new Error('redis down'));

		expect(await getMetrics()).toContain('http_requests_total');
	});
});
