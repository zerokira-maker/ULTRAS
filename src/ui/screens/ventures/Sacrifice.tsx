import { useTranslation } from 'react-i18next';
import type { ActiveVentureView, StakeView } from '@/sim/ventures/views';
import { FocusButton } from '../../components/FocusButton';
import { formatList } from '../../format';
import { useLanguage } from '../shared';
import { useSay, type Play } from './Parts';
import styles from '../screens.module.css';
import vstyles from './ventures.module.css';

/** Before the finale: one of two, and each has its price. */
export function Sacrifice({ sacrifice, play }: { sacrifice: NonNullable<ActiveVentureView['sacrifice']>; play: Play }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  // A card that does not change hands is still named, and why: the text speaks of it all the same.
  const names = (list: readonly StakeView[]) =>
    list.length > 0
      ? formatList(list.map((s) => (s.idle ? `${say(s.name)} (${t(`ventureUi.sacrifice.idle.${s.idle}`)})` : say(s.name))), language)
      : t('ventureUi.sacrifice.nothing');
  return (
    <section className={styles.panel} aria-labelledby="venture-sacrifice">
      <h2 id="venture-sacrifice">{t('ventureUi.sacrifice.title')}</h2>
      <p className={vstyles.scene}>{say(sacrifice.text)}</p>
      <p className={styles.dim}>{t('ventureUi.sacrifice.once')}</p>
      <ul className={vstyles.options}>
        {sacrifice.options.map((o) => (
          <li key={o.id}>
            <FocusButton
              focusKey={`venture-sacrifice-${o.id}`}
              className={vstyles.move}
              data-testid="venture-sacrifice"
              onPress={() => play({ type: 'ventureSacrifice', optionId: o.id })}
            >
              <strong>{say(o.title)}</strong>
              <span>{say(o.text)}</span>
              <span className={vstyles.better}>
                {t('ventureUi.sacrifice.gives')}: {names(o.gives)}
              </span>
              <span className={vstyles.worse}>
                {t('ventureUi.sacrifice.loses')}: {names(o.loses)}
              </span>
            </FocusButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
