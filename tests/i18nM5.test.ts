import { describe, expect, it } from 'vitest';
import en from '@/i18n/en.json';
import it_ from '@/i18n/it.json';
import { rawGameData } from '@/data';
import { loadGameData } from '@/data/loader';
import {
  CLASH_GROUP_CHOICES,
  CLASH_OUTCOMES,
  CLASH_PLACES,
  CLASH_RESOLUTIONS,
  CLASH_STANCES,
} from '@/data/schemas/clashesBalance';
import { ITEM_STORAGES } from '@/data/schemas/itemsBalance';
import { RIVALRY_EVENT_KINDS } from '@/data/schemas/rivalsBalance';
import { LEGAL_CASE_KINDS } from '@/sim/members/types';
import { RIVALRY_TYPES } from '@/sim/rivals/types';

type Tree = { [k: string]: string | Tree };

function has(tree: Tree, key: string): boolean {
  let cur: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (typeof cur !== 'object' || cur === null) return false;
    cur = cur[part];
  }
  return cur !== undefined && (typeof cur === 'string' ? cur.trim() !== '' : Object.keys(cur).length > 0);
}

/** Dynamic keys of M5 (clashes, law, rivals, items): built from templates in the simulation code. */
function m5Keys(): string[] {
  const data = loadGameData(rawGameData);
  const keys: string[] = [];
  const titleBody = (base: string) => keys.push(`${base}.title`, `${base}.body`);
  for (const stage of ['group', 'opportunity', 'stance', 'loot']) titleBody(`inbox.clash.decision.${stage}`);
  for (const r of CLASH_RESOLUTIONS) titleBody(`inbox.clash.result.${r}`);
  for (const r of CLASH_RESOLUTIONS) titleBody(`news.clash.${r}`);
  for (const k of ['pezzaLost', 'pezzaTaken']) {
    titleBody(`inbox.clash.${k}`);
    titleBody(`news.clash.${k}`);
  }
  for (const p of CLASH_PLACES) keys.push(`clash.place.${p}`);
  for (const c of CLASH_GROUP_CHOICES) keys.push(`clash.choice.${c}`);
  for (const s of CLASH_STANCES) keys.push(`clash.stance.${s}`);
  for (const l of ['keep', 'discard']) keys.push(`clash.loot.${l}`);
  for (const r of CLASH_RESOLUTIONS) keys.push(`clash.resolution.${r}`);
  for (const k of ['stop', 'arrest', 'daspo', 'daspoExpired', 'convocation', 'search.found', 'search.clean'])
    titleBody(`inbox.law.${k}`);
  keys.push('error.clash.noGroup', 'error.clash.unknownOpponent', 'error.matchday.panel.noPyro');
  keys.push('error.matchday.carried.unknownItem', 'error.matchday.carried.tooMany');
  for (const t of Object.keys(data.balance.items.types)) keys.push(`item.type.${t}`);
  for (const s of ITEM_STORAGES) keys.push(`item.storage.${s}`);
  for (const t of RIVALRY_TYPES) keys.push(`rivalry.type.${t}`);
  for (const k of RIVALRY_EVENT_KINDS) keys.push(`rivalry.event.${k}`);
  for (const k of LEGAL_CASE_KINDS) keys.push(`law.case.${k}`);
  return keys;
}

describe('M5 dynamic i18n keys', () => {
  const keys = m5Keys();

  it('covers every clash resolution and outcome', () => {
    expect(CLASH_OUTCOMES.every((o) => CLASH_RESOLUTIONS.includes(o))).toBe(true);
    expect(keys.length).toBeGreaterThan(100);
  });

  it('exist in it.json', () => {
    expect(keys.filter((k) => !has(it_ as Tree, k))).toEqual([]);
  });

  it('exist in en.json', () => {
    expect(keys.filter((k) => !has(en as Tree, k))).toEqual([]);
  });
});
