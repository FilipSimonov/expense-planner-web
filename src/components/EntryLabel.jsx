import { formatDayMonth } from '../formatDate';

// The left side of a list row. An entry with a note shows the note on top and
// its name (category) under it; without a note, just the name. `detail` is
// extra text that always stays under the name.
export default function EntryLabel({ date, repeats, title, note, detail }) {
  const below = note ? title : detail;
  return (
    <span className="entry-label">
      {date && <span className="entry-date">{formatDayMonth(date)}</span>}
      <span className="entry-text">
        <span className="entry-title">{repeats && <span className="recurring-mark" title="Repeats every month">↻</span>}{note || title}</span>
        {below && <span className="entry-note">{below}</span>}
      </span>
    </span>
  );
}
