export interface IngredientItem {
  id: string;
  name: string;
}

export interface SearchConfig {
  diet: string;
  mealType: string;
  maxTime: string;
  cuisine: string;
  recipeCount?: number;
}

export interface DetailedIngredient {
  name: string;
  amount: string;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  cuisine: string;
  prepTime: string;
  cookTime: string;
  difficulty: "Easy" | "Medium" | "Hard";
  usedIngredients: string[];
  missingIngredients: string[];
  allIngredients: DetailedIngredient[];
  instructions: string[];
  nutritionalEstimate: {
    calories: number;
    protein: string;
    carbs: string;
    fat: string;
  };
  cookingTips: string[];
}

export interface RecipeSearchResponse {
  recipes: Recipe[];
}
