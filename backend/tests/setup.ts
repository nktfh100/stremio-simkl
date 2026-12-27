import nock from 'nock';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

vi.mock('dotenv', () => ({ default: { config: () => ({}) } }));

beforeAll(() => {
	nock.disableNetConnect();
	nock.enableNetConnect('127.0.0.1');
});

afterEach(() => {
	nock.cleanAll();
});

afterAll(() => {
	nock.restore();
});
