import { z } from 'zod';
import { isValidDate } from '@/core/date';

/** 'YYYY-MM-DD' game date. */
export const gameDateSchema = z.string().refine(isValidDate, { message: 'Expected a valid YYYY-MM-DD date' });

/** Content id: lowercase, digits, dashes. Stable across versions (saves reference it). */
export const idSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Expected a kebab-case id');

/** 1–20 attribute scale (sez. 10). */
export const attrSchema = z.number().int().min(1).max(20);

export const percentSchema = z.number().min(0).max(100);
