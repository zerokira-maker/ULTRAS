import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { inboxRows, openInbox } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name: new RegExp('^' + name) }).click();

/**
 * A departure as the game leaves it (tests/formerMembers.test.ts covers how it gets there):
 * the protagonist is a card-holder, a groupmate gone, the drummer's seat free.
 * Waiting for a real one in the browser would take a whole season.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withDeparture(save: any): { name: string } {
  const world = save.world;
  const me = world.members[world.protagonistId];
  const group = Object.values<any>(world.groups).find(
    (g) => g.clubId === world.followedClubId && g.memberIds.length > 5,
  );
  me.groupId = group.id;
  me.career.affiliatedGroupId = group.id;
  me.roles = ['card-holder'];
  me.joinedOn = '2020-01-01';
  me.status.respect = 60;
  group.memberIds.push(me.id);
  for (const id of group.roles.drummer ?? [])
    world.members[id].roles = world.members[id].roles.filter((r: string) => r !== 'drummer');
  group.roles.drummer = [];

  const gone = world.members[group.memberIds[0]];
  const name = `${gone.firstName} ${gone.lastName}`;
  group.memberIds = group.memberIds.filter((id: string) => id !== gone.id);
  for (const role of Object.keys(group.roles))
    group.roles[role] = group.roles[role].filter((id: string) => id !== gone.id);
  gone.groupId = null;
  gone.roles = [];
  gone.leftOn = world.date;
  const hidden = Object.fromEntries(Object.keys(gone.hidden).map((k) => [k, { value: null, min: 5, max: 15 }]));
  world.formerMembers = [
    {
      memberId: gone.id,
      groupId: group.id,
      toGroupId: null,
      leftOn: world.date,
      reason: 'quit',
      name,
      gender: gone.gender,
      age: gone.age,
      roles: ['drummer'],
      historic: false,
      yearsInGroup: 4,
      respect: 41,
      relation: 0,
      morale: 33,
      attachment: 20,
      availability: 70,
      condition: 90,
      ideology: gone.ideology,
      attributes: gone.attributes,
      hidden,
    },
  ];
  world.inbox.push({
    id: 'msg-departure',
    date: world.date,
    kind: 'news',
    titleKey: 'groupMsg.memberLeft.title',
    bodyKey: 'groupMsg.memberLeft.bodyRole',
    params: { member: name, group: group.name, reason: 'quit', roleId: 'drummer' },
    people: [{ id: gone.id, name }],
    vacancies: ['drummer'],
    important: true,
    read: false,
  });
  return { name };
}

test('a departure names the role, opens the frozen card and offers the seat', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const save = JSON.parse(gunzipSync(readFileSync(await (await download).path())).toString('utf8'));
  const { name } = withDeparture(save);
  await page.getByTestId('import-file').setInputFiles({
    name: 'departure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();

  // Importing lands on Home: wait for it before moving on.
  const title = "Se n'è andato un membro";
  await expect(page.getByRole('main')).toContainText(title);
  await openInbox(page);
  await inboxRows(page).filter({ hasText: title }).click();
  const body = page.getByTestId('message-body');
  await expect(body).toContainText(`${name} ha deciso di lasciare il gruppo `);
  await expect(body).toContainText('Ruolo che aveva: Tamburino.');

  await body.getByRole('link', { name }).click();
  const card = page.getByTestId('former-profile');
  await expect(card.getByRole('heading', { level: 2 })).toHaveText(name);
  await expect(card.getByRole('heading', { level: 2 })).toBeInViewport();
  await expect(card).toContainText('Tamburino');
  await expect(card.getByTestId('former-exit')).toContainText('Ha lasciato');
  await expect(page.getByTestId('former-table')).toContainText(name);
  await page.screenshot({ path: test.info().outputPath('former-card.png') });
  await page.getByRole('button', { name: 'Torna al messaggio' }).click();

  const vacancy = page.getByTestId('vacancy-panel');
  await page.screenshot({ path: test.info().outputPath('vacancy.png') });
  await vacancy.getByRole('button', { name: 'Candidati: Tamburino' }).click();
  await expect(vacancy).toContainText('Candidatura presentata: Tamburino.');

  // The same list from the members screen, and back to who is still there.
  await goTo(page, 'Membri');
  await page.getByRole('radio', { name: 'Ex membri' }).click();
  await expect(page.getByTestId('former-table').locator('tbody tr')).toHaveCount(1);
  await page.getByRole('radio', { name: 'Attuali' }).click();
  await expect(page.getByTestId('members-table')).not.toContainText(name);
});
