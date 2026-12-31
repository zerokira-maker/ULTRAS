/** Words of the game with their box: roles, attributes, statistics. The texts are i18n guide.*. */
import { useTranslation } from 'react-i18next';
import { Explain } from '../components/Explain';
import { FactBox, RoleBox } from './RoleSheet';

export function RoleWord({ roleId }: { roleId: string }) {
  const { t } = useTranslation();
  return <Explain box={() => <RoleBox roleId={roleId} />}>{t(`role.${roleId}.name`)}</Explain>;
}

/** `topic`: attribute.<key> or stat.<key> (guide.<topic>). `label`: the word as the screen writes it. */
export function FactWord({
  topic,
  label,
  row = false,
}: {
  topic: `attribute.${string}` | `stat.${string}`;
  label: string;
  row?: boolean;
}) {
  return (
    <Explain row={row} box={() => <FactBox topic={topic} name={label} />}>
      {label}
    </Explain>
  );
}
