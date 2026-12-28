/** How a match is staged on the pitch (sez. 16.5): numbers and tables, validated once. Presentation only. */
import { audioSchema, formationsSchema, phrasesSchema, qualitySchema, stageSchema, standsSchema, type Presentation } from '../schemas/presentation';
import audio from './audio.json';
import formations from './formations.json';
import phrases from './phrases.json';
import quality from './quality.json';
import stage from './stage.json';
import stands from './stands.json';

export const PRESENTATION: Presentation = {
  formations: formationsSchema.parse(formations),
  phrases: phrasesSchema.parse(phrases),
  stage: stageSchema.parse(stage),
  stands: standsSchema.parse(stands),
  quality: qualitySchema.parse(quality),
  audio: audioSchema.parse(audio),
};

export type { Presentation };
