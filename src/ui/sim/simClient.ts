/**
 * Access to the simulation worker. One worker per app, created lazily.
 * The UI never imports src/core or src/sim at runtime: only types, plus this client.
 */
import * as Comlink from 'comlink';
import type { SimWorkerApi } from '@/worker/simService';

let client: SimWorkerApi | null = null;

export function getSimClient(): SimWorkerApi {
  if (!client) {
    const worker = new Worker(new URL('../../worker/sim.worker.ts', import.meta.url), { type: 'module' });
    // All SimWorkerApi methods are async, so the Comlink remote matches the interface.
    client = Comlink.wrap<SimWorkerApi>(worker) as unknown as SimWorkerApi;
  }
  return client;
}
