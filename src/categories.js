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
