import crypto from 'crypto';
import {
	SelectedCatalog,
	allCatalogs,
	allSortOptions,
	resolveSort,
	toSelectedCatalogs,
} from '@shared/catalogs';
import { getConfig } from './lib/config';
import { getLogger } from './lib/requestContext';
import { isRecord } from './utils';

const algorithm = 'aes-192-cbc';
let key: Buffer;

type ConfigData = {
	simklToken: string;
	selectedCatalogs: SelectedCatalog[];
};

type EncryptedConfig = {
	simklToken: string;
	selectedCatalogs: string;
	// Missing on configs generated before sorting was configurable
	sortOptions?: string;
};

export function initEncryption() {
	const { key: envKey, salt: envSalt } = getConfig().encryption;
	key = crypto.scryptSync(envKey, envSalt, 24);
}

export function encryptString(data: string): string {
	const iv = crypto.randomBytes(16);
	const cipher = crypto.createCipheriv(algorithm, key, iv);
	const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
	return `${iv.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptString(data: string): string {
	const [iv, encrypted] = data.split(':');
	const decipher = crypto.createDecipheriv(
		algorithm,
		key,
		Buffer.from(iv, 'hex'),
	);
	const decrypted = Buffer.concat([
		decipher.update(Buffer.from(encrypted, 'hex')),
		decipher.final(),
	]);

	return decrypted.toString();
}

const parseJson = (data: string): unknown => {
	try {
		return JSON.parse(data);
	} catch {
		return null;
	}
};

export function decrypt(data: string): EncryptedConfig | string {
	let decrypted: string;
	try {
		decrypted = decryptString(data);
	} catch (error) {
		getLogger('encryption').warn({ err: error }, 'Error decrypting data');
		return { simklToken: '', selectedCatalogs: '' };
	}

	// For backwards compatibility
	const parsed = parseJson(decrypted);

	return isRecord(parsed) &&
		'simklToken' in parsed &&
		'selectedCatalogs' in parsed
		? (parsed as EncryptedConfig)
		: decrypted;
}

const decodeCatalog = (
	catalogDigit: string,
	sortDigit: string | undefined,
): SelectedCatalog | null => {
	const catalog = allCatalogs[Number(catalogDigit)];
	if (!catalog) return null;

	return {
		catalog,
		sort: resolveSort(catalog, allSortOptions[Number(sortDigit)]),
	};
};

export function decryptConfig(encryptedData: string): ConfigData {
	const data = decrypt(encryptedData);

	if (typeof data === 'string') {
		return {
			simklToken: data,
			selectedCatalogs: toSelectedCatalogs(allCatalogs),
		};
	}

	const selectedCatalogs = data.selectedCatalogs
		.split('')
		.map((digit, index) => decodeCatalog(digit, data.sortOptions?.[index]))
		.filter((entry) => entry !== null);

	return {
		simklToken: data.simklToken,
		selectedCatalogs,
	};
}

// function generateEncKey() {
// 	return generateKeySync("aes", { length: 256 }).export().toString("hex");
// }
