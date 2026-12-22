import { formatDayMonth } from '../formatDate';

export default function RateNotice({ rateError, staleSince }) {
  if (rateError) {
    return <p className="rate-notice">Couldn't get exchange rates, so totals that mix currencies show “—”. Check your connection and reload.</p>;
  }
  if (staleSince) {
    return <p className="rate-notice">Couldn't update exchange rates. Using the ones from {formatDayMonth(new Date(staleSince).toISOString())}.</p>;
  }
  return null;
}
