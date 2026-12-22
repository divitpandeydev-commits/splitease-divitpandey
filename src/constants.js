// Shared UI constants: expense categories with their chart colours,
// and the CodGen brief's test example.
export const CATEGORIES = [
  { id: "food", label: "Food", icon: "🍔", color: "#f59e0b" },
  { id: "travel", label: "Travel", icon: "✈️", color: "#06b6d4" },
  { id: "rent", label: "Rent", icon: "🏠", color: "#8b5cf6" },
  { id: "bills", label: "Bills", icon: "🧾", color: "#ec4899" },
  { id: "shopping", label: "Shopping", icon: "🛍️", color: "#22c55e" },
  { id: "other", label: "Other", icon: "📦", color: "#94a3b8" },
];
export const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];

export const TEST_EXAMPLE = {
  groupName: "Flat Rent (test example)",
  members: ["Aman", "Riya", "Karan"],
  expenses: [
    { description: "Dinner", amount: 900, paidBy: "Aman", category: "food", sharedBy: ["Aman", "Riya", "Karan"] },
    { description: "Snacks", amount: 300, paidBy: "Riya", category: "food", sharedBy: ["Aman", "Riya", "Karan"] },
  ],
};

