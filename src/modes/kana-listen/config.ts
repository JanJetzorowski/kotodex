import type { ContrastGroup } from './plan';

export interface ListenConfig { level: number; groups: ContrastGroup[]; }
export const DEFAULT_CONFIG: ListenConfig = { level: 5, groups: ['vowels', 'tsu'] };
export const CONFIG_STORAGE_KEY = 'kanaListen.lastConfig';
export const GROUP_LABEL: Record<ContrastGroup, string> = { vowels: 'Lange Vokale', tsu: 'Kleines っ' };
