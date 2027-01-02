import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatList, formatMonth } from '../format';
import { useLanguage } from '../screens/shared';
import { NUMBERS, opens, roleOf, usesOf, workOf, isAttribute, type Topic } from './rules';
import styles from './guide.module.css';

export const roleNames = (t: TFunction, ids: readonly string[]): string =>
  ids.map((r) => t(`role.${r}.name`)).join(', ');

/** What the role does itself, directs and can only propose: the same three degrees everywhere. */
export function RoleWorkList({ roleId }: { roleId: string }) {
  const { t } = useTranslation();
  const { level } = roleOf(roleId);
  const { deeds, directs, asks } = workOf(roleId);
  const rows = [
    ['inPerson', deeds.map((d) => t(`matchday.panel.deed.${d}`))],
    ['directs', directs.map((k) => t(k))],
    ['asks', asks.map((k) => t(k))],
  ] as const;
  return (
    <dl className={styles.work}>
      {rows.map(
        ([key, what]) =>
          what.length > 0 && (
            <div key={key}>
              <dt>{t(`guide.${key}`)}</dt>
              <dd>{what.join(', ')}</dd>
            </div>
          ),
      )}
      <div>
        <dt>{t('careerScreen.levelLabel', { level })}</dt>
        <dd>{t(`guide.level.${level}`)}</dd>
      </div>
    </dl>
  );
}

/** What the role asks for, one line each. */
export function useRequirements(
  roleId: string,
): Array<{ key: 'role' | 'respect' | 'days' | 'fee' | 'months' | 'vacancy' | 'ladder'; text: string }> {
  const { t } = useTranslation();
  const language = useLanguage();
  const def = roleOf(roleId);
  if (def.auto) return [{ key: 'ladder', text: t(`guide.ladder.${roleId}`, NUMBERS) }];
  const { anyRole, minRespect, minDaysInGroup } = def.requires;
  return [
    ...(anyRole.length > 0
      ? [
          {
            key: 'role' as const,
            text: t(`guide.needs.${anyRole.length > 1 ? 'anyRole' : 'oneRole'}${def.scope === 'curva' ? 'Now' : ''}`, {
              roles: roleNames(t, anyRole),
            }),
          },
        ]
      : []),
    ...(minRespect > 0
      ? [{ key: 'respect' as const, text: t('guide.needs.respect', { respect: minRespect }) }]
      : []),
    ...(minDaysInGroup > 0
      ? [{ key: 'days' as const, text: t('guide.needs.days', { days: minDaysInGroup }) }]
      : []),
    ...(def.fee > 0
      ? [{ key: 'fee' as const, text: t('guide.needs.fee', { fee: formatCurrency(def.fee, language) }) }]
      : []),
    ...(def.applicationMonths.length > 0
      ? [
          {
            key: 'months' as const,
            text: t('guide.needs.months', {
              months: formatList(
                def.applicationMonths.map((m) => formatMonth(m, language)),
                language,
              ),
            }),
          },
        ]
      : []),
    ...(def.capacity ? [{ key: 'vacancy' as const, text: t('guide.needs.vacancy') }] : []),
  ];
}

/** The attributes looked at when the office is given. */
export const roleSkills = (t: TFunction, roleId: string): string =>
  roleOf(roleId)
    .keyAttributes.map((k) => t(`attribute.${k}`))
    .join(', ');

/** What a role is, what it does, how one gets there and where it leads (box of any role name). */
export function RoleBox({ roleId }: { roleId: string }) {
  const { t } = useTranslation();
  const needs = useRequirements(roleId);
  const next = opens(roleId);
  return (
    <>
      <strong>{t(`role.${roleId}.name`)}</strong>
      <p>{t(`role.${roleId}.description`)}</p>
      <RoleWorkList roleId={roleId} />
      {needs.length > 0 && (
        <p>
          <b>{t('guide.needsTitle')}</b> {needs.map((n) => n.text).join(' · ')}
        </p>
      )}
      <p>
        <b>{t('guide.skills')}</b> {roleSkills(t, roleId)}
      </p>
      {next.length > 0 && (
        <p>
          <b>{t('guide.opens')}</b> {roleNames(t, next)}
        </p>
      )}
    </>
  );
}

/** An attribute or a statistic: what it is and where it counts. The value of a hidden one is never said here. */
export function FactBox({ topic, name }: { topic: Topic; name: string }) {
  const { t } = useTranslation();
  const key = topic.split('.').at(-1)!;
  const uses = topic.startsWith('attribute.') && isAttribute(key) ? usesOf(key) : null;
  return (
    <>
      <strong>{name}</strong>
      <p>{t(`guide.${topic}`, NUMBERS)}</p>
      {uses && uses.deeds.length > 0 && (
        <p>
          <b>{t('guide.usedBy')}</b> {uses.deeds.map((d) => t(`matchday.panel.deed.${d}`)).join(', ')}
        </p>
      )}
      {uses && uses.roles.length > 0 && (
        <p>
          <b>{t('guide.askedBy')}</b> {roleNames(t, uses.roles)}
        </p>
      )}
    </>
  );
}
