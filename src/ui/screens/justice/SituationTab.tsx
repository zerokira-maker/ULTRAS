import { useTranslation } from 'react-i18next';
import type { HomeStockView, JusticeView } from '@/sim/law/views';
import { FocusButton } from '../../components/FocusButton';
import { Figure } from '../../components/Figure';
import { FocusRegion } from '../../components/FocusRegion';
import { FocusStop } from '../../components/FocusStop';
import { NameText } from '../../components/NameLink';
import { LegalFund } from '../../components/Money';
import { formatCurrency, formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { uiStore } from '../../uiStore';
import { useLanguage } from '../shared';
import { whoCan } from '../../guide/rules';
import { GroupCan, type GroupPower } from '../group/GroupCan';
import { Treatment } from './Banned';
import { Measures } from './Measures';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import jstyles from './justice.module.css';

const card = `${styles.panel} ${jstyles.card}`;

function You({ view }: { view: JusticeView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { heat, daspo, personalMoney, treatment } = view.protagonist;
  return (
    <FocusStop focusKey="justice-you" className={card} data-testid="justice-protagonist">
      <h2>
        <FactWord topic="word.justice.you" label={t('justice.you.title')} stop={false} />
      </h2>
      <p>
        <Figure id="me:heat" value={Math.round(heat)} better="lower" count show={(n) => t('justice.heat', { heat: n })} />
      </p>
      {daspo ? (
        <p role="status" data-testid="justice-daspo">
          {t('justice.daspo.active', {
            until: formatDate(daspo.until, language, false),
            days: daspo.daysLeft,
          })}
          {daspo.reporting ? ` · ${t('justice.daspo.reporting')}` : ''}
        </p>
      ) : (
        <p className={cstyles.sub}>{t('justice.daspo.none')}</p>
      )}
      {treatment && (
        <p data-testid="justice-treatment">
          {t('bannedUi.you')}: <Treatment {...treatment} />
        </p>
      )}
      {view.lastConvocation && (
        <p className={cstyles.sub}>
          {t('justice.convocation', { date: formatDate(view.lastConvocation, language, false) })}
        </p>
      )}
      <p className={cstyles.sub}>
        {t('justice.money', { money: formatCurrency(personalMoney, language) })}
      </p>
    </FocusStop>
  );
}

function OurGroup({ view }: { view: JusticeView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { group, thresholds } = view;
  return (
    <FocusStop className={card} data-testid="justice-group">
      <h2>
        <FactWord topic="word.justice.group" label={t('justice.group.title')} stop={false} />
      </h2>
      {group ? (
        <>
          <p>
            <Figure
              id={`justice:${group.name}:heat`}
              value={Math.round(group.heat)}
              better="lower"
              count
              show={(n) => t('justice.group.heat', { name: group.name, heat: n })}
            />
          </p>
          <p>
            <LegalFund group={group.name} value={group.legalFund} text={(amount) => t('justice.group.legalFund', { amount })} />
          </p>
          <p className={cstyles.sub}>
            {t(group.strictChecks ? 'justice.group.strict' : 'justice.group.normal', {
              threshold: thresholds.strictChecks,
            })}
          </p>
          <p className={cstyles.sub}>
            {group.lastSearch
              ? t('justice.group.lastSearch', { date: formatDate(group.lastSearch, language, false) })
              : t('justice.group.noSearch', { threshold: thresholds.search })}
          </p>
        </>
      ) : (
        <p className={styles.dim}>{t('justice.group.none')}</p>
      )}
    </FocusStop>
  );
}

/** What a search at home would find, and the last one at his. */
function Home({ home }: { home: HomeStockView }) {
  const { t } = useTranslation();
  const { keeper, units, lastOwnSearch } = home;
  return (
    <FocusStop className={card} data-testid="justice-home">
      <h2>
        <FactWord topic="word.justice.home" label={t('justiceUi.home.title')} stop={false} />
      </h2>
      <p>
        {!keeper
          ? t('justiceUi.home.noKeeper')
          : keeper.own
            ? t('justiceUi.home.keeperYou')
            : t('justiceUi.home.keeper', { name: keeper.name })}
      </p>
      {keeper && <p>{units > 0 ? t('justiceUi.home.units', { units }) : t('justiceUi.home.clean')}</p>}
      <p className={cstyles.sub}>
        {lastOwnSearch
          ? t('justiceUi.home.lastSearch', { date: lastOwnSearch })
          : t('justiceUi.home.noSearch')}
      </p>
    </FocusStop>
  );
}

function Questore({ questore }: Pick<JusticeView, 'questore'>) {
  const { t } = useTranslation();
  const { severity, min, max, since } = questore;
  return (
    <FocusStop className={card} data-testid="justice-questore">
      <h2>
        <FactWord topic="word.justice.questore" label={t('justice.questore.title')} stop={false} />
      </h2>
      <p>{t('justice.questore.severity', { value: severity, min, max })}</p>
      <p className={cstyles.sub}>{t('justice.questore.since', { date: since })}</p>
    </FocusStop>
  );
}

/** Two or three to a line, so twelve of them stay on one screen. Each opens the profile. */
function Watched({ members }: Pick<JusticeView, 'members'>) {
  const { t } = useTranslation();
  return (
    <section className={styles.panel} aria-labelledby="justice-members-title">
      <h2 id="justice-members-title">
        <FactWord topic="word.justice.members" label={t('justice.members.title')} />
      </h2>
      {members.length === 0 ? (
        <p className={styles.dim}>{t('justice.members.empty')}</p>
      ) : (
        <ul className={jstyles.members} data-testid="justice-members">
          {members.map((m) => (
            <li key={m.id}>
              <FocusButton
                variant="nav"
                className={jstyles.member}
                onPress={() => uiStore.getState().openMember(m.id)}
              >
                <NameText>{m.name}</NameText>
                <span className={cstyles.small}>
                  {t('justice.members.heat')} {m.heat}
                  {m.daspoUntil &&
                    ` · ${t('justice.members.daspo')} ${t('justice.members.until', { date: m.daspoUntil })}`}
                </span>
              </FocusButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Where everybody stands with the questura today. */
export function SituationTab({ view }: { view: JusticeView }) {
  const { t } = useTranslation();
  const powers: GroupPower[] = !view.group
    ? []
    : [
        ...(view.security
          ? []
          : [
              { id: 'lawyers', name: t('groupCan.lawyers.name'), hint: t('groupCan.lawyers.hint'), roles: whoCan('trials') },
              { id: 'check', name: t('justiceUi.security.checkName'), hint: t('groupCan.check.hint'), roles: whoCan('trials') },
            ]),
        ...(view.fund
          ? []
          : [{ id: 'fund', name: t('justiceUi.fund.title'), hint: t('groupCan.fund.hint'), roles: whoCan('legalFund') }]),
        ...(view.banned?.mode === 'own'
          ? [{ id: 'banned', name: t('groupCan.banned.name'), hint: t('groupCan.banned.hint'), roles: whoCan('banned') }]
          : []),
      ];
  return (
    <FocusRegion
      focusKey="justice-situation"
      className={cstyles.column}
      preferredChildFocusKey="justice-you"
    >
      <ul className={jstyles.cards}>
        <You view={view} />
        <OurGroup view={view} />
        {view.home && <Home home={view.home} />}
        <Questore questore={view.questore} />
      </ul>
      <Measures politics={view.politics} />
      <Watched members={view.members} />
      <GroupCan powers={powers} />
    </FocusRegion>
  );
}
