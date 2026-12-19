/** Worker entrypoint: a thin shell exposing the simulation service via Comlink. */
import * as Comlink from 'comlink';
import { getGameData } from '@/data';
import { SaveStore } from '@/save/saveStore';
import { createSimService } from './simService';

Comlink.expose(createSimService({ loadData: getGameData, store: new SaveStore() }));
