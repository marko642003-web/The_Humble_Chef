export interface StapleIngredient {
  name: string;
  category: "Produce" | "Protein" | "Grains & Pantry" | "Dairy" | "Seasoning";
}

export const POPULAR_STAPLES: StapleIngredient[] = [
  // Produce
  { name: "Tomato", category: "Produce" },
  { name: "Garlic", category: "Produce" },
  { name: "Onion", category: "Produce" },
  { name: "Potato", category: "Produce" },
  { name: "Lemon", category: "Produce" },
  { name: "Spinach", category: "Produce" },
  { name: "Mushroom", category: "Produce" },
  { name: "Bell Pepper", category: "Produce" },
  { name: "Green Beans", category: "Produce" },
  { name: "Lettuce", category: "Produce" },
  { name: "Broccoli", category: "Produce" },
  { name: "Carrots", category: "Produce" },
  { name: "Celery", category: "Produce" },
  { name: "Cucumbers", category: "Produce" },
  { name: "Cauliflower", category: "Produce" },

  // Protein
  { name: "Chicken", category: "Protein" },
  { name: "Beef", category: "Protein" },
  { name: "Eggs", category: "Protein" },
  { name: "Tofu", category: "Protein" },
  { name: "Salmon", category: "Protein" },

  // Grains & Pantry
  { name: "Rice", category: "Grains & Pantry" },
  { name: "Pasta", category: "Grains & Pantry" },
  { name: "Flour", category: "Grains & Pantry" },
  { name: "Bread", category: "Grains & Pantry" },
  { name: "Olive Oil", category: "Grains & Pantry" },
  { name: "Lard", category: "Grains & Pantry" },
  { name: "Tallow", category: "Grains & Pantry" },
  { name: "Oatmeal", category: "Grains & Pantry" },
  { name: "Tomato Sauce", category: "Grains & Pantry" },
  { name: "Tomato Paste", category: "Grains & Pantry" },
  { name: "Bread Crumbs", category: "Grains & Pantry" },
  { name: "Quinoa", category: "Grains & Pantry" },
  { name: "Water", category: "Grains & Pantry" },
  { name: "Peanut Butter", category: "Grains & Pantry" },

  // Dairy
  { name: "Milk", category: "Dairy" },
  { name: "Cheese", category: "Dairy" },
  { name: "Butter", category: "Dairy" },
  { name: "Yogurt", category: "Dairy" },
  { name: "Sour Cream", category: "Dairy" },
  { name: "Cottage Cheese", category: "Dairy" },
  { name: "Buttermilk", category: "Dairy" },

  // Seasonings
  { name: "Salt", category: "Seasoning" },
  { name: "Black Pepper", category: "Seasoning" },
  { name: "Soy Sauce", category: "Seasoning" },
  { name: "Cumin", category: "Seasoning" },
  { name: "Oregano", category: "Seasoning" },
  { name: "Worcester Sauce", category: "Seasoning" },
  { name: "Garlic Powder", category: "Seasoning" },
  { name: "Onion Powder", category: "Seasoning" },
  { name: "Cajun Seasoning", category: "Seasoning" },
  { name: "Creole Seasoning", category: "Seasoning" },
  { name: "Cayenne Powder", category: "Seasoning" },
  { name: "Paprika", category: "Seasoning" },
  { name: "Italian Seasoning", category: "Seasoning" },
  { name: "Lemon Pepper", category: "Seasoning" },
  { name: "Thyme", category: "Seasoning" },
];

export const INITIAL_INGREDIENTS = [
  "Chicken",
  "Garlic",
  "Onion",
  "Potato",
  "Olive Oil",
];
