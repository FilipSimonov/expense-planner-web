// dd.mm in the user's own time zone.
export function formatDayMonth(timestamp) {
  const d = new Date(timestamp);
  if (!timestamp || isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}
