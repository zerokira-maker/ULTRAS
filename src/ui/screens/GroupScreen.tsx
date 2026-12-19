import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { QueryView } from './football/common';
import { ATTRIBUTE_GROUPS } from './career/logic';
import { AttributeCell } from './ProfileScreen';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';


function MemberDetail({ memberId }: { memberId: string }) {
  const { t } = useTranslation();
  const q = useSimQuery((c) => c.getMember(memberId), [memberId]);
  const m = q.data;
  return (
    <article className={styles.panel} aria-live="polite">
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={m !== null}>
        {m && (
          <>
            <h2>{m.name}</h2>
            <p className={styles.dim}>
              {t('profile.ageLine', { age: m.age })} · {m.roles.map((r) => t(`role.${r}.name`)).join(', ')}
            </p>
            <dl className={cstyles.stats}>
              <dt>{t('profile.respect')}</dt>
              <dd>{m.respect}</dd>
              <dt>{t('groupScreen.relation')}</dt>
              <dd>{m.relation}</dd>
              <dt>{t('profile.morale')}</dt>
              <dd>{m.morale}</dd>
              <dt>{t('profile.fitness')}</dt>
              <dd>{m.condition}</dd>
            </dl>
            {(Object.keys(ATTRIBUTE_GROUPS) as Array<keyof typeof ATTRIBUTE_GROUPS>).map((g) => (
              <section key={g} aria-label={t(`profile.group.${g}`)}>
                <h3>{t(`profile.group.${g}`)}</h3>
                <ul className={cstyles.attrGrid}>
                  {ATTRIBUTE_GROUPS[g].map((k) => (
                    <AttributeCell key={k} t={t} name={t(`attribute.${k}`)} value={m.attributes[k]} />
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </QueryView>
    </article>
  );
}

/** Read-only group overview and member list (M3 adds votes, factions, org chart). */
export function GroupScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getGroup(), [snapshot]);
  const [selected, setSelected] = useState<string | null>(null);
  const g = q.data;
  useEffect(() => {
    if (selected === null && g?.members[0]) setSelected(g.members[0].id);
  }, [g, selected]);

  return (
    <section className={styles.screen} aria-labelledby="group-title">
      <h1 id="group-title">{g ? g.name : t('groupScreen.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={g !== null}>
        {g && (
          <>
            <div className={styles.panel}>
              <dl className={cstyles.stats}>
                <dt>{t('groupScreen.founded')}</dt>
                <dd>{g.founded}</dd>
                <dt>{t('groupScreen.leader')}</dt>
                <dd>{g.leader ? g.leader.name : '—'}</dd>
                <dt>{t('groupScreen.membersCount')}</dt>
                <dd>{g.members.length}</dd>
                <dt>{t('groupScreen.respect')}</dt>
                <dd>{Math.round(g.stats.respect)}</dd>
                <dt>{t('groupScreen.cohesion')}</dt>
                <dd>{Math.round(g.stats.cohesion)}</dd>
                <dt>{t('groupScreen.hq')}</dt>
                <dd>{g.hq ? t('groupScreen.hqYes') : t('groupScreen.hqNo')}</dd>
              </dl>
            </div>
            <div className={styles.split}>
              <ul className={styles.list} data-testid="member-list">
                {g.members.map((m) => (
                  <li key={m.id}>
                    <FocusButton
                      variant="nav"
                      selected={m.id === selected}
                      className={styles.msgButton}
                      aria-current={m.id === selected ? 'true' : undefined}
                      onPress={() => setSelected(m.id)}
                    >
                      <span>{m.isProtagonist ? t('groupScreen.you', { name: m.name }) : m.name}</span>
                      <span className={styles.dim}>
                        {t(`role.${m.roles[0] ?? 'occasional-fan'}.name`)} · {t('profile.respect')} {m.respect}
                      </span>
                    </FocusButton>
                  </li>
                ))}
              </ul>
              {selected && <MemberDetail memberId={selected} />}
            </div>
          </>
        )}
      </QueryView>
    </section>
  );
}
