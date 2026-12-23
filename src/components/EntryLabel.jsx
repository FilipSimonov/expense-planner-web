import { formatDayMonth } from '../formatDate';

// The left side of a list row: date, then the name with an optional note under it.
export default function EntryLabel({ date, repeats, title, note }) {
  return (
    <span className="entry-label">
      {date && <span className="entry-date">{formatDayMonth(date)}</span>}
      <span className="entry-text">
        <span className="entry-title">{repeats && <span className="recurring-mark" title="Repeats every month">↻</span>}{title}</span>
        {note && <span className="entry-note">{note}</span>}
      </span>
    </span>
  );
}
