import { Icon, type IconName } from '../../art/icons';
import { roleIcon } from '../../art/iconMap';
import type { TreeState } from './logic';
import tstyles from './tree.module.css';

/** The mark in the corner: the state is never said by the colour alone. */
const BADGE: Partial<Record<TreeState, IconName>> = { past: 'check', below: 'skip', open: 'arrow', applied: 'clock', locked: 'lock' };

/** The ring of the requirements he already meets, out of all of them. */
function Ring({ met, total }: { met: number; total: number }) {
  return (
    <svg className={tstyles.ring} viewBox="0 0 56 56" aria-hidden="true">
      <rect x="3" y="3" width="50" height="50" rx="14" />
      <path
        d="M28 3h11a14 14 0 0 1 14 14v22a14 14 0 0 1-14 14H17A14 14 0 0 1 3 39V17A14 14 0 0 1 17 3Z"
        pathLength={total}
        strokeDasharray={`${met} ${total}`}
      />
    </svg>
  );
}

/** A role as a tile, with its state. Inside an element with the colours of treeColors. */
export function RoleTile({ roleId, state, met = 0, total = 0, inTree = false }: { roleId: string; state: TreeState; met?: number; total?: number; /** The lines of the tree end on it. */ inTree?: boolean }) {
  const badge = BADGE[state];
  return (
    <span className={`${tstyles.tile} ${tstyles[state]}`} data-tile={inTree ? roleId : undefined} aria-hidden="true">
      {state === 'near' && <Ring met={met} total={total} />}
      <Icon name={roleIcon(roleId)} size={26} />
      {badge && (
        <i className={tstyles.mark}>
          <Icon name={badge} size={12} />
        </i>
      )}
    </span>
  );
}
