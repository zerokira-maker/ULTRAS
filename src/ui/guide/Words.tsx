/** Words of the game with their box: roles, attributes, statistics. The texts are i18n guide.*. */
import { useTranslation } from 'react-i18next';
import type { Screen } from '../uiStore';
import { Explain } from '../components/Explain';
import { FactBox, RoleBox } from './RoleSheet';
import type { Topic } from './rules';

export function RoleWord({ roleId }: { roleId: string }) {
  const { t } = useTranslation();
  return <Explain box={() => <RoleBox roleId={roleId} />}>{t(`role.${roleId}.name`)}</Explain>;
}

/** `topic`: its text is guide.<topic>. `label`: the word as the screen writes it. `stop`: see Explain. */
export function FactWord({
  topic,
  label,
  name = label,
  row = false,
  stop = true,
}: {
  topic: Topic;
  label: string;
  /** Title of the box, where the label is an abbreviation. */
  name?: string;
  row?: boolean;
  stop?: boolean;
}) {
  return (
    <Explain row={row} stop={stop} box={() => <FactBox topic={topic} name={name} />}>
      {label}
    </Explain>
  );
}

/** Title of a screen: the box says what the screen is for, as its button in the menu does. */
export function ScreenWord({ screen, label }: { screen: Screen; label: string }) {
  return <FactWord topic={`screen.${screen}`} label={label} stop={false} />;
}
