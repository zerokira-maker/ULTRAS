/**
 * Typed synchronous event bus. Handlers run immediately, in subscription order,
 * inside the current simulation step, so results stay deterministic.
 *
 * The bus is runtime-only (never saved): it notifies, it does not store state.
 * Any lasting effect must be written to the World by the handler.
 */

/** Map of event name -> payload type (an interface is fine). */
export type EventMap = object;
export type Handler<P> = (payload: P) => void;

export class EventBus<E extends EventMap> {
  private handlers: { [K in keyof E]?: Handler<E[K]>[] } = {};

  on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    const list = (this.handlers[type] ??= []);
    list.push(handler);
    return () => {
      const i = list.indexOf(handler);
      if (i >= 0) list.splice(i, 1);
    };
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const list = this.handlers[type];
    if (!list) return;
    // Copy: handlers may unsubscribe while iterating.
    for (const handler of list.slice()) handler(payload);
  }

  clear(): void {
    this.handlers = {};
  }
}
