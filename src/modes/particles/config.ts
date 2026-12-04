import { PARTICLES, type Particle } from './plan';

export interface ParticlesConfig {
  /** JLPT level of the sentences. */
  level: number;
  particles: Particle[];
  /** Furigana over the sentence (switchable during the round). */
  furigana: boolean;
  /** Read the sentence aloud after each answer. */
  speak: boolean;
}

export const DEFAULT_CONFIG: ParticlesConfig = { level: 5, particles: [...PARTICLES], furigana: true, speak: false };
export const CONFIG_STORAGE_KEY = 'particles.lastConfig';
/** "Passt auch" reports (Tatoeba id, offset, given particle) – for Claude to review; part of the backup. */
export const REPORTS_KEY = 'particles.reports';
export interface ParticleReport { id: number; offset: number; expected: string; given: string; at: number; }
