/**
 * Inbox messages for the followed club, driven by bus events of the football
 * system (subscribed in footballSystem.init). Texts live in i18n
 * (inbox.football.*); params are proper nouns or numbers only.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { clubDef, leagueDef } from './defs';

export function registerFootballMessages(ctx: SimContext): void {
  ctx.bus.on('football:seasonClosed', ({ season }) => {
    const { world, data } = ctx;
    const archive = world.football.history.find((h) => h.season === season);
    if (!archive) return;
    const clubId = world.followedClubId;
    const club = clubDef(data, clubId).name;
    const seasonLabel = `${season}/${String((season + 1) % 100).padStart(2, '0')}`;

    for (const table of archive.tables) {
      const i = table.rows.findIndex((r) => r.clubId === clubId);
      if (i < 0) continue;
      const row = table.rows[i];
      const league = leagueDef(data, table.leagueId).name;
      pushMessage(ctx, {
        kind: 'news',
        titleKey: 'inbox.football.seasonEnd.title',
        bodyKey: 'inbox.football.seasonEnd.body',
        params: { club, season: seasonLabel, league, pos: i + 1, points: row?.points ?? 0 },
      });
      if (i === 0) {
        pushMessage(ctx, {
          kind: 'news',
          titleKey: 'inbox.football.title.title',
          bodyKey: 'inbox.football.title.body',
          params: { club, season: seasonLabel, league },
          important: true,
        });
      }
    }

    const promotion = archive.promoted.find((m) => m.clubId === clubId);
    if (promotion) {
      pushMessage(ctx, {
        kind: 'news',
        titleKey: 'inbox.football.promoted.title',
        bodyKey: `inbox.football.promoted.body.${promotion.via}`,
        params: { club, season: seasonLabel, league: leagueDef(data, promotion.to).name },
        important: true,
      });
    }
    const relegation = archive.relegated.find((m) => m.clubId === clubId);
    if (relegation) {
      pushMessage(ctx, {
        kind: 'news',
        titleKey: 'inbox.football.relegated.title',
        bodyKey: 'inbox.football.relegated.body',
        params: { club, season: seasonLabel, league: leagueDef(data, relegation.to).name },
        important: true,
      });
    }
    if (archive.cupWinnerId === clubId) {
      pushMessage(ctx, {
        kind: 'news',
        titleKey: 'inbox.football.cupWon.title',
        bodyKey: 'inbox.football.cupWon.body',
        params: { club, season: seasonLabel, cup: data.world.leagues.cup.name },
        important: true,
      });
    }
  });
}
