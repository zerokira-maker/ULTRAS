/** An injury that is over must not reach the profile screens (sez. 9.3). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { getProtagonistView } from '@/sim/career/views';
import { getMemberProfile } from '@/sim/group/views';
import { getProtagonist } from '@/sim/members/people';
import { realData, testContext } from './helpers';

const data = realData();

/** What the two profile views report for an injury ending `offset` days from today. */
function shown(offset: number) {
  const { world } = testContext(data, 3);
  const p = getProtagonist(world);
  const other = Object.values(world.members).find((m) => m.id !== p.id)!;
  const until = addDays(world.date, offset);
  p.status.injuryUntil = until;
  other.status.injuryUntil = until;
  return {
    until,
    protagonist: getProtagonistView(world, data).status.injuryUntil,
    member: getMemberProfile(world, data, other.id).injuredUntil,
  };
}

describe('injury end date in the profile views', () => {
  it('is dropped once the day has passed', () => {
    const v = shown(-1);
    expect(v.protagonist).toBeNull();
    expect(v.member).toBeNull();
  });

  it.each([0, 10])('is kept while the injury lasts (%i days left)', (offset) => {
    const v = shown(offset);
    expect(v.protagonist).toBe(v.until);
    expect(v.member).toBe(v.until);
  });
});
