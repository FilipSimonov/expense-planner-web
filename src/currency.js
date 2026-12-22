export const CURRENCY_CODES = { 'USD': '$', 'EUR': '€', 'MKD': 'ден', 'GBP': '£' };
export const HOME_CURRENCY = 'USD';

// "€ (EUR)". Accounts can also be in JPY, which the Ledger doesn't offer.
export const currencyLabel = (code) => {
  const sign = CURRENCY_CODES[code] ?? (code === 'JPY' ? '¥' : null);
  return sign ? `${sign} (${code})` : code;
};

const CACHE_KEY = 'fx_rates_usd';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
// If the rate service can't be reached, older rates are used for up to this long.
const STALE_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 8000;

function readCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY));
    return parsed?.rates && parsed.ts ? parsed : null;
  } catch {
    return null; // corrupt or unavailable storage
  }
}

// Resolves to { rates, staleSince }. staleSince is null for current rates, or the
// time the rates were fetched when an older copy had to be used.
export async function fetchRatesUSD() {
  const cached = readCache();
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return { rates: cached.rates, staleSince: null };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: controller.signal });
    const data = await res.json();
    if (data.result !== 'success') throw new Error('Exchange rate lookup failed');
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), rates: data.rates }));
    } catch {
      // storage full/unavailable — fine, we still have the fetched rates in memory
    }
    return { rates: data.rates, staleSince: null };
  } catch (err) {
    if (cached && Date.now() - cached.ts < STALE_LIMIT_MS) return { rates: cached.rates, staleSince: cached.ts };
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
