import { useTranslation } from 'react-i18next';
import { HIDDEN_KEYS, type AttributeKey, type HiddenKey } from '@/data/schemas/people';
import type { HiddenAttributeView } from '@/sim/members/knowledge';
import { ATTRIBUTE_GROUPS } from '../career/logic';
import { FactWord } from '../../guide/Words';
import { AttributeCell } from '../ProfileScreen';
import { hiddenText } from './logic';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';

/** Attribute grids of a member card, hidden ones as ranges ("?"). */
export function AttributeSections({
  attributes,
  hidden,
}: {
  attributes: Record<AttributeKey, number>;
  hidden: Record<HiddenKey, HiddenAttributeView>;
}) {
  const { t } = useTranslation();
  return (
    <>
      {(Object.keys(ATTRIBUTE_GROUPS) as Array<keyof typeof ATTRIBUTE_GROUPS>).map((g) => (
        <section key={g} aria-label={t(`profile.group.${g}`)}>
          <h3>
            <FactWord topic={`word.profile.${g}`} label={t(`profile.group.${g}`)} />
          </h3>
          <ul className={cstyles.attrGrid}>
            {ATTRIBUTE_GROUPS[g].map((k) => (
              <AttributeCell key={k} t={t} attribute={k} value={attributes[k]} />
            ))}
          </ul>
        </section>
      ))}
      <section aria-label={t('profile.group.hidden')}>
        <h3><FactWord topic="word.profile.hidden" label={t('profile.group.hidden')} /></h3>
        <p className={styles.dim}>{t('profile.hiddenHint')}</p>
        <ul className={cstyles.attrGrid} data-testid="hidden-attributes">
          {HIDDEN_KEYS.map((k) => {
            const h = hidden[k];
            return h.value !== null ? (
              <AttributeCell key={k} t={t} attribute={k} value={h.value} />
            ) : (
              <li key={k} className={cstyles.attr}>
                <FactWord row topic={`attribute.${k}`} label={t(`attribute.${k}`)} />
                <span className={`${cstyles.attrValue} ${cstyles.unknown}`} aria-label={t('profile.hiddenValue')}>
                  {hiddenText(h)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
