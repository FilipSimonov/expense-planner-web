// The name is what gets saved in the database, so don't rename existing ones.
export const INCOME_ICONS = {
  Salary: '💼', Freelance: '💻', 'Mini job': '🧰', Bonus: '🏆', Investments: '📈',
  'Rental income': '🏘️', Scholarship: '🎓', Gift: '🎁', Refund: '↩️', Other: '✨',
};

export const EXPENSE_ICONS = {
  Rent: '🏠', Groceries: '🛒', Utilities: '💡', Transport: '🚌', Health: '💊', Entertainment: '🎬',
  'Dining out': '🍽️', Shopping: '🛍️', Subscriptions: '🔁', Education: '📚', Travel: '✈️',
  Pets: '🐾', Gifts: '🎁', Debt: '💳', Other: '📦',
};

export const INCOME_CATEGORIES = Object.keys(INCOME_ICONS);
export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_ICONS);

// Categories typed by hand in the past keep their name and get the "Other" icon.
export const incomeLabel = (name) => `${INCOME_ICONS[name] || INCOME_ICONS.Other} ${name}`;
export const expenseLabel = (name) => `${EXPENSE_ICONS[name] || EXPENSE_ICONS.Other} ${name}`;

// Account icons are saved at the start of the account's name ("💵 Wallet").
export const ACCOUNT_ICONS = {
  '🏦': 'Bank', '💵': 'Cash', '💳': 'Card', '🐷': 'Savings', '📈': 'Investments',
  '🪙': 'Crypto', '🛟': 'Emergency fund', '✈️': 'Travel', '🏠': 'Home', '🚗': 'Car',
};
export const DEFAULT_ACCOUNT_ICON = '🏦';

export function splitAccountLabel(label = '') {
  const icon = Object.keys(ACCOUNT_ICONS).find((i) => label.startsWith(`${i} `));
  return icon ? { icon, name: label.slice(icon.length + 1) } : { icon: DEFAULT_ACCOUNT_ICON, name: label };
}

export const accountLabel = (label) => {
  const { icon, name } = splitAccountLabel(label);
  return `${icon} ${name}`;
};

export const ROLLOVER_LABEL = '♻️ Rolled-over savings';
export const MONTH_LABEL = "📅 This month's income";

export function transferLabel(kind, label) {
  if (kind === 'month') return MONTH_LABEL;
  if (kind === 'rollover') return ROLLOVER_LABEL;
  return accountLabel(label);
}
