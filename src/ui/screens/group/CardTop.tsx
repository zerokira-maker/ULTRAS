import { useTranslation } from 'react-i18next';
import { FocusButton } from '../../components/FocusButton';
import { backToList } from './useArrival';
import styles from '../screens.module.css';

/** The ways back from a card: to the message that led here, if any, and to the list above. */
export function CardTop({ memberId, onBack }: { memberId: string; onBack?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.actions}>
      {onBack && (
        <FocusButton focusKey="member-back" onPress={onBack}>
          {t('membersUi.backToMessage')}
        </FocusButton>
      )}
      <FocusButton focusKey="member-list" onPress={() => backToList(memberId)}>
        {t('membersUi.backToList')}
      </FocusButton>
    </div>
  );
}
