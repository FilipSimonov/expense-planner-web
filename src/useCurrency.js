import { useCallback, useEffect, useState } from 'react';
import { getCurrency, setCurrency as saveCurrency } from './db';
import { fetchRatesUSD, HOME_CURRENCY } from './currency';

export function useCurrency() {
  const [currency, setCurrencyState] = useState(HOME_CURRENCY);
  const [rates, setRates] = useState(null); // null = not loaded yet
  const [rateError, setRateError] = useState(false);
  const [staleSince, setStaleSince] = useState(null);
  const [isConverting, setIsConverting] = useState(false);

  useEffect(() => {
    getCurrency().then(setCurrencyState).catch((err) => console.error('Loading the currency failed:', err));
    fetchRatesUSD()
      .then((r) => { setRates(r.rates); setStaleSince(r.staleSince); })
      .catch(() => setRateError(true));
  }, []);

  const changeCurrency = useCallback(async (c) => {
    if (c === currency || isConverting) return;
    setIsConverting(true);

    try {
    await saveCurrency(c);
      setCurrencyState(c);
    } catch (err) {
      console.error('Currency change failed:', err);
      throw err;
    } finally {
      setIsConverting(false);
    }
  }, [currency, isConverting]);

  const convert = useCallback((amount, fromCurrency) => {
    if (!fromCurrency || fromCurrency === currency) {
      return amount;
    }
    // No rate: NaN, so a total never adds different currencies together. fmt shows it as "—".
    if (!rates?.[fromCurrency] || !rates?.[currency]) return NaN;

    const amountInUSD = amount / rates[fromCurrency];
    return amountInUSD * rates[currency];
  }, [currency, rates]);

  // Between any two currencies; null when rates aren't available.
  const convertBetween = useCallback((amount, from, to) => {
    if (from === to) return amount;
    if (!rates?.[from] || !rates?.[to]) return null;
    return (amount / rates[from]) * rates[to];
  }, [rates]);

  const fmt = useCallback((amount, fromCurrency = currency) => {
    if (fromCurrency !== currency) {
      return `${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${fromCurrency}`;
    }
    const convertedAmount = convert(amount == null ? 0 : Number(amount), fromCurrency);
    if (!Number.isFinite(convertedAmount)) return '—';
    return `${convertedAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
  }, [currency, convert]);

  return { currency, changeCurrency, fmt, convert, convertBetween, ratesLoaded: !!rates, rateError, staleSince, isConverting };
}

