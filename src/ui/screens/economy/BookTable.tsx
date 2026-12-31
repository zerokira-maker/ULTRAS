import { useTranslation } from 'react-i18next';
import type { BookView } from '@/sim/economy/views';
import { TableBox } from '../../components/Table';
import { formatNumber, formatSigned } from '../../format';
import type { Topic } from '../../guide/rules';
import { FactWord } from '../../guide/Words';
import { FocusRow } from '../justice/Parts';
import { useLanguage } from '../shared';
import gstyles from '../group/group.module.css';
import estyles from './economy.module.css';

/** One column a period, one row a kind of movement, then what came in, what went out and what is left. */
export function BookTable({
  book,
  label,
  heading,
  kindLabel,
  kindTopic,
  total = false,
  inAndOut = true,
  closingLabel,
  testId,
}: {
  book: BookView;
  /** Of the table. */
  label: string;
  /** Of the column of a period. */
  heading: (period: string) => string;
  kindLabel: (kind: string) => string;
  kindTopic: (kind: string) => Topic;
  /** Last column with the sum of the periods. */
  total?: boolean;
  /** Rows with everything that came in and went out. */
  inAndOut?: boolean;
  /** Of the last row; default: what is in the cash. */
  closingLabel?: string;
  testId: string;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const signed = (n: number) => formatSigned(n, language);
  // The row takes the focus, and its word is explained from there.
  const row = (name: string, cells: number[], last: number, className = '', show = signed, topic?: Topic) => (
    <FocusRow key={name}>
      <th scope="row" className={`${gstyles.left} ${estyles.kind} ${className}`}>
        {topic ? <FactWord topic={topic} label={name} stop={false} /> : name}
      </th>
      {[...cells, ...(total ? [last] : [])].map((n, i) => (
        <td key={i} className={`${className} ${i === cells.length ? estyles.total : ''} ${n === 0 ? estyles.zero : ''}`}>
          {show(n)}
        </td>
      ))}
    </FocusRow>
  );
  return (
    <TableBox>
      <table className={`${gstyles.dense} ${estyles.book}`} aria-label={label} data-testid={testId}>
        <thead>
          <tr>
            <th scope="col" className={gstyles.left}>
              {t('economyUi.unit')}
            </th>
            {book.periods.map((p) => (
              <th key={p} scope="col">
                {heading(p)}
              </th>
            ))}
            {total && (
              <th scope="col" className={estyles.total}>
                {t('economyUi.total')}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {book.rows.map((r) => row(kindLabel(r.kind), r.cells, r.total, '', signed, kindTopic(r.kind)))}
          {inAndOut && row(t('economyUi.income'), book.income, sum(book.income), estyles.first)}
          {inAndOut && row(t('economyUi.expenses'), book.expenses, sum(book.expenses))}
          {row(t('groupUi.finance.net'), book.net, sum(book.net), inAndOut ? estyles.strong : `${estyles.strong} ${estyles.first}`)}
          {row(closingLabel ?? t('economyUi.closing'), book.closing, book.closing.at(-1) ?? book.opening, estyles.strong, (n) =>
            formatNumber(n, language),
          )}
        </tbody>
      </table>
    </TableBox>
  );
}
