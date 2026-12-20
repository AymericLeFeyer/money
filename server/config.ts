// Réglages, par variables d'environnement.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PORT = Number(process.env.PORT || 3310);
export const HOST = process.env.HOST || '127.0.0.1';
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
export const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'money.db');
/** Adresse publique : origine autorisée pour les écritures depuis l'interface. */
export const PUBLIC_URL = (process.env.PUBLIC_URL || 'https://money.lefeyer.fr').replace(/\/$/, '');
/** Un grand livre d'une année tient en quelques dizaines de Ko ; 5 Mo laissent de la marge pour plusieurs années. */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
/** Longueur minimale du jeton du QG. */
export const TOKEN_MIN = 24;

/** Jeton du QG (routes /api/agent/*), lu à chaque requête : absent ou trop court, ces routes répondent 503. */
export const moneyToken = (): string | null => {
  const t = process.env.MONEY_TOKEN?.trim() ?? '';
  return t.length >= TOKEN_MIN ? t : null;
};
/**
 * Jeton de lecture seule (Creator Studio) : accepté sur les GET /api/agent/*, refusé (403) sur toute écriture,
 * import compris. Absent ou trop court, il n'ouvre rien.
 */
export const moneyReadToken = (): string | null => {
  const t = process.env.MONEY_READ_TOKEN?.trim() ?? '';
  return t.length >= TOKEN_MIN ? t : null;
};

if (DB_FILE !== ':memory:') fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
