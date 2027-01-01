import { describe, expect, it } from 'vitest';
import { followVersions, type UpdateStatus } from '@/ui/update';

class FakeWorker extends EventTarget {
  state = 'installing';
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}
class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  checks = 0;
  update() {
    this.checks += 1;
    return Promise.reject(new Error('offline'));
  }
  find() {
    this.installing = new FakeWorker();
    this.dispatchEvent(new Event('updatefound'));
    return this.installing;
  }
}
class FakeContainer extends EventTarget {
  registration = new FakeRegistration();
  constructor(readonly controller: object | null) {
    super();
  }
  register() {
    return Promise.resolve(this.registration);
  }
  takeOver() {
    this.dispatchEvent(new Event('controllerchange'));
  }
}

async function open(controller: object | null) {
  const container = new FakeContainer(controller);
  const seen: UpdateStatus[] = [];
  const check = await followVersions(container as unknown as ServiceWorkerContainer, 'sw.js', (s) => seen.push(s));
  return { container, seen, check };
}

describe('new versions of the game', () => {
  it('the first visit is not an update, the next version is', async () => {
    const { container, seen } = await open(null);
    container.registration.find();
    container.takeOver();
    expect(seen).toEqual([]);
    container.registration.find();
    container.takeOver();
    expect(seen).toEqual(['loading', 'ready']);
  });

  it('a download that fails leaves the game as it is', async () => {
    const { container, seen } = await open({});
    container.registration.find().become('redundant');
    expect(seen).toEqual(['loading', 'none']);
  });

  it('a version that is ready stays ready, and being offline is no error', async () => {
    const { container, seen, check } = await open({});
    const worker = container.registration.find();
    container.takeOver();
    worker.become('redundant');
    check();
    await Promise.resolve();
    expect(container.registration.checks).toBe(1);
    expect(seen).toEqual(['loading', 'ready']);
  });
});
