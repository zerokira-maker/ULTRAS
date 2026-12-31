import { useTranslation } from 'react-i18next';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { formatList } from '../../format';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';

export interface GroupPower {
  id: string;
  name: string;
  hint?: string;
  /** Roles that can do it. */
  roles: readonly string[];
}

export const GROUP_CAN_KEY = 'group-can-0';

/** What is up to others in the group: read once, with the roles it takes, instead of buttons that are off. */
export function GroupCan({ powers }: { powers: readonly GroupPower[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  if (powers.length === 0) return null;
  return (
    <section className={styles.panel} aria-labelledby="group-can-title" data-testid="group-can">
      <h2 id="group-can-title"><FactWord topic="word.group.can" label={t('groupCan.title')} /></h2>
      <ul className={styles.list}>
        {powers.map((p, i) => {
          const who = p.roles.join();
          return (
            <FocusStop key={p.id} focusKey={`group-can-${i}`} className={cstyles.item} data-testid={`can-${p.id}`}>
              {/* The same people for the next ones too: said once. */}
              {who !== powers[i - 1]?.roles.join() && (
                <p className={styles.who}>
                  {t('groupCan.who', { roles: formatList(p.roles.map((r) => t(`role.${r}.name`)), language) })}
                </p>
              )}
              <strong className={cstyles.name}>{p.name}</strong>
              {p.hint && <span className={cstyles.sub}>{p.hint}</span>}
            </FocusStop>
          );
        })}
      </ul>
    </section>
  );
}
