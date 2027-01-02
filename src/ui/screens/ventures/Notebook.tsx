import { useTranslation } from 'react-i18next';
import { CARD_KINDS } from '@/data/schemas/ventures';
import type { ActiveVentureView } from '@/sim/ventures/views';
import { FocusStop } from '../../components/FocusStop';
import { formatShortDate } from '../../format';
import { useLanguage } from '../shared';
import { useSay } from './Parts';
import styles from '../screens.module.css';
import vstyles from './ventures.module.css';

/** What he has found out: the three theories, the cards, and how it has gone so far. */
export function Notebook({ v }: { v: ActiveVentureView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  return (
    <>
      <section className={styles.panel} aria-labelledby="venture-theories">
        <h2 id="venture-theories">{t('ventureUi.notebook.theories')}</h2>
        <p className={styles.dim}>{t('ventureUi.notebook.theoriesHint')}</p>
        <ul className={vstyles.theories}>
          {v.theories.map((x) => (
            <FocusStop key={x.text.key} focusKey={`venture-theory-${x.text.key}`} className={vstyles.theory} data-testid="venture-theory">
              <p>
                <strong>{say(x.text)}</strong>
              </p>
              {x.clues.length === 0 ? (
                <p className={vstyles.small}>{t('ventureUi.notebook.noClues')}</p>
              ) : (
                <>
                  <p className={vstyles.small}>{t('ventureUi.notebook.clues', { count: x.clues.length })}</p>
                  <ul>
                    {x.clues.map((c) => (
                      <li key={c.key}>{say(c)}</li>
                    ))}
                  </ul>
                </>
              )}
            </FocusStop>
          ))}
        </ul>
      </section>
      <div className={vstyles.columns}>
        <section className={`${styles.panel} ${vstyles.wide}`} aria-labelledby="venture-cards">
          <h2 id="venture-cards">{t('ventureUi.notebook.cards')}</h2>
          {v.cards.length === 0 && <p className={styles.dim}>{t('ventureUi.notebook.noCards')}</p>}
          {CARD_KINDS.map((kind) => {
            const cards = v.cards.filter((c) => c.kind === kind);
            if (cards.length === 0) return null;
            return (
              <div key={kind}>
                <h3>{t(`ventureUi.kind.${kind}`)}</h3>
                <ul className={vstyles.plain}>
                  {cards.map((c) => (
                    <FocusStop key={c.id} focusKey={`venture-card-${c.id}`} className={vstyles.card} data-testid="venture-card" data-lost={c.lost || undefined}>
                      <strong>{say(c.name)}</strong>
                      {c.lost && <span className={vstyles.worse}> ({t('ventureUi.notebook.lost')})</span>}
                      <p>{say(c.text)}</p>
                    </FocusStop>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
        <section className={`${styles.panel} ${vstyles.side}`} aria-labelledby="venture-log">
          <h2 id="venture-log">{t('ventureUi.notebook.log')}</h2>
          {v.log.length === 0 && <p className={styles.dim}>{t('ventureUi.notebook.noLog')}</p>}
          <ul className={vstyles.plain} data-testid="venture-log">
            {v.log.map((l, i) => (
              // Counted from the oldest: a new line on top does not rename the others.
              <FocusStop key={v.log.length - i} focusKey={`venture-log-${v.log.length - i}`} className={vstyles.entry} data-kind={l.kind}>
                <span className={vstyles.small}>
                  {formatShortDate(l.on, language)}
                  {l.kind !== 'move' && ` · ${t(`ventureUi.told.${l.kind}`)}`}
                </span>
                {l.title && (
                  <p>
                    <strong>{say(l.title)}</strong>
                  </p>
                )}
                <p>{say(l.text)}</p>
              </FocusStop>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
