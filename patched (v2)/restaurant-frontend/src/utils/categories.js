// The six menu categories. `value` is what the backend uses, `label` is what people read.
export const CATEGORIES = [
  { value: "main_dish", label: "Main Dishes", icon: "🍽️", text: "Pizza, burgers, pasta and more" },
  { value: "side_dish", label: "Side Dishes", icon: "🍟", text: "Starters and little extras" },
  { value: "dessert", label: "Desserts", icon: "🍰", text: "Something sweet to finish" },
  { value: "soft_drink", label: "Soft Drinks", icon: "🥤", text: "Cola, sparkling water and more" },
  { value: "hot_drink", label: "Hot Drinks", icon: "☕", text: "Coffee and hot chocolate" },
  { value: "cold_drink", label: "Cold Drinks", icon: "🧊", text: "Iced coffee, juice and lemonade" },
];

export function isCategory(value) {
  return CATEGORIES.some((c) => c.value === value);
}

// "hot_drink" -> "Hot Drinks" (unknown values are shown as they are)
export function categoryLabel(value) {
  return CATEGORIES.find((c) => c.value === value)?.label ?? value;
}
