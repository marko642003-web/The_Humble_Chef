import React, { useState } from "react";
import { Recipe } from "../types";
import { 
  X, 
  Clock, 
  Activity, 
  Bookmark, 
  BookmarkCheck, 
  Check, 
  Lightbulb, 
  Plus, 
  CheckSquare, 
  Square,
  ShoppingCart,
  Share2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

// Helper to round numbers beautifully for kitchen use
function roundToKitchen(val: number): number {
  if (val >= 100) {
    return Math.round(val / 5) * 5;
  }
  if (val >= 10) {
    return Math.round(val);
  }
  const rounded = Math.round(val * 4) / 4; // nearest 0.25 if below 10
  if (rounded === 0) return Math.round(val * 10) / 10 || val;
  return rounded;
}

// Helper to extract numerical value from strings like "25g", "8.5", "12 g fat"
function parseNutrientGrams(str: string): number {
  if (!str) return 0;
  const match = str.match(/[\d.]+/);
  return match ? parseFloat(match[0]) : 0;
}

// Convert decimal to nice cooking fractions if it's a cup or fractional amount
function decimalToFraction(val: number): string {
  const tolerance = 0.05;
  const whole = Math.floor(val);
  const frac = val - whole;
  if (frac < tolerance) return whole > 0 ? `${whole}` : "0";
  if (Math.abs(frac - 0.25) < tolerance) return whole > 0 ? `${whole} 1/4` : "1/4";
  if (Math.abs(frac - 0.33) < tolerance || Math.abs(frac - 0.3) < tolerance) return whole > 0 ? `${whole} 1/3` : "1/3";
  if (Math.abs(frac - 0.5) < tolerance) return whole > 0 ? `${whole} 1/2` : "1/2";
  if (Math.abs(frac - 0.66) < tolerance || Math.abs(frac - 0.7) < tolerance) return whole > 0 ? `${whole} 2/3` : "2/3";
  if (Math.abs(frac - 0.75) < tolerance) return whole > 0 ? `${whole} 3/4` : "3/4";
  return val.toFixed(1).replace(/\.0$/, "");
}

function parseFraction(str: string): number {
  const parts = str.trim().split(/\s+/);
  if (parts.length === 2) {
    const whole = parseFloat(parts[0]);
    if (isNaN(whole)) return parseFloat(str);
    const fracParts = parts[1].split('/');
    if (fracParts.length === 2) {
      return whole + (parseFloat(fracParts[0]) / parseFloat(fracParts[1]));
    }
  } else if (parts[0].includes('/')) {
    const fracParts = parts[0].split('/');
    if (fracParts.length === 2) {
      return parseFloat(fracParts[0]) / parseFloat(fracParts[1]);
    }
  }
  return parseFloat(str);
}

function convertAmount(amountStr: string, system: "metric" | "imperial"): string {
  if (!amountStr) return "";
  
  const cleanStr = amountStr.trim();
  const regex = /^((?:\d+\s+)?\d+\/\d+|\d+\.\d+|\d+)?\s*(.*)$/i;
  const matches = cleanStr.match(regex);
  if (!matches) return amountStr;
  
  const numStr = matches[1];
  const unitStr = (matches[2] || "").trim().toLowerCase();
  
  if (!numStr) return amountStr;
  
  const value = parseFraction(numStr);
  if (isNaN(value)) return amountStr;
  
  if (system === "imperial") {
    if (unitStr === "g" || unitStr === "gram" || unitStr === "grams") {
      const ozValue = value * 0.035274;
      if (ozValue >= 16) {
        const lbValue = ozValue / 16;
        return `${decimalToFraction(lbValue)} lb`;
      }
      return `${roundToKitchen(ozValue)} oz`;
    }
    
    if (unitStr === "kg" || unitStr === "kilogram" || unitStr === "kilograms") {
      const lbValue = value * 2.20462;
      return `${decimalToFraction(lbValue)} lb`;
    }
    
    if (unitStr === "ml" || unitStr === "milliliter" || unitStr === "milliliters") {
      if (value >= 60) {
        const cupsValue = value / 240;
        return `${decimalToFraction(cupsValue)} cup${cupsValue > 1 ? "s" : ""}`;
      } else {
        const flOzValue = value / 29.57;
        return `${roundToKitchen(flOzValue)} fl oz`;
      }
    }
    
    if (unitStr === "l" || unitStr === "liter" || unitStr === "liters") {
      const cupsValue = value * 4.226;
      return `${decimalToFraction(cupsValue)} cups`;
    }
  } else {
    if (unitStr === "oz" || unitStr === "ounce" || unitStr === "ounces") {
      const gValue = value * 28.3495;
      return `${roundToKitchen(gValue)} g`;
    }
    
    if (unitStr === "lb" || unitStr === "lbs" || unitStr === "pound" || unitStr === "pounds") {
      const gValue = value * 453.592;
      if (gValue >= 1000) {
        return `${roundToKitchen(gValue / 1000)} kg`;
      }
      return `${roundToKitchen(gValue)} g`;
    }
    
    if (unitStr === "cup" || unitStr === "cups") {
      const mlValue = value * 240;
      if (mlValue >= 1000) {
        return `${decimalToFraction(mlValue / 1000)} L`;
      }
      return `${roundToKitchen(mlValue)} ml`;
    }
    
    if (unitStr === "fl oz" || unitStr === "fl. oz" || unitStr === "fluid oz" || unitStr === "fluid ounce" || unitStr === "fluid ounces") {
      const mlValue = value * 29.57;
      return `${roundToKitchen(mlValue)} ml`;
    }
  }
  
  return amountStr;
}

interface RecipeDetailProps {
  recipe: Recipe;
  onClose: () => void;
  isSaved: boolean;
  onToggleSave: () => void;
  onAddMissingToShopping: (items: string[]) => void;
  usersIngredients: string[];
}

export default function RecipeDetail({
  recipe,
  onClose,
  isSaved,
  onToggleSave,
  onAddMissingToShopping,
  usersIngredients,
}: RecipeDetailProps) {
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [completedIngredients, setCompletedIngredients] = useState<string[]>([]);
  const [showAddedToast, setShowAddedToast] = useState(false);
  const [showShareToast, setShowShareToast] = useState(false);
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");

  // --- INSTACART DIRECT ORDERING STATES & HANDLERS ---
  const [instacartSelected, setInstacartSelected] = useState<string[]>(() => recipe.missingIngredients);
  const [showInstacartModal, setShowInstacartModal] = useState(false);
  const [showInstacartCopyToast, setShowInstacartCopyToast] = useState(false);

  const handleToggleInstacartItem = (name: string) => {
    if (instacartSelected.includes(name)) {
      setInstacartSelected(instacartSelected.filter((i) => i !== name));
    } else {
      setInstacartSelected([...instacartSelected, name]);
    }
  };

  const handleSelectAllInstacart = () => {
    setInstacartSelected(recipe.missingIngredients);
  };

  const handleSelectNoneInstacart = () => {
    setInstacartSelected([]);
  };

  const handleSendToInstacart = () => {
    if (instacartSelected.length === 0) {
      return;
    }
    setShowInstacartModal(true);
  };

  const proteinGrams = parseNutrientGrams(recipe.nutritionalEstimate.protein);
  const carbsGrams = parseNutrientGrams(recipe.nutritionalEstimate.carbs);
  const fatGrams = parseNutrientGrams(recipe.nutritionalEstimate.fat);
  const caloriesAmt = recipe.nutritionalEstimate.calories || 0;

  const DV_LIMITS = {
    calories: 2000,
    protein: 50, // grams standard
    carbs: 275,  // grams standard
    fat: 78      // grams standard
  };

  const caloriesPct = Math.min(100, Math.round((caloriesAmt / DV_LIMITS.calories) * 100));
  const proteinPct = Math.min(100, Math.round((proteinGrams / DV_LIMITS.protein) * 100));
  const carbsPct = Math.min(100, Math.round((carbsGrams / DV_LIMITS.carbs) * 100));
  const fatPct = Math.min(100, Math.round((fatGrams / DV_LIMITS.fat) * 100));

  const handleShareRecipe = () => {
    // Generate a share text
    const ingredientsText = recipe.allIngredients
      .map((ing) => `- ${ing.name}: ${convertAmount(ing.amount, unitSystem)}`)
      .join("\n");
      
    const instructionsText = recipe.instructions
      .map((step, idx) => `${idx + 1}. ${step}`)
      .join("\n");
      
    const shareText = `🍳 Recipe: ${recipe.name} (${recipe.cuisine} Cuisine)
⏱️ Prep: ${recipe.prepTime} | Cook: ${recipe.cookTime}
Calories: ${recipe.nutritionalEstimate.calories} kcal

🥕 Ingredients:
${ingredientsText}

📋 Instructions:
${instructionsText}

Shared via Pantry Ingredient Finder App!`;

    // Attempt sharing via Web Share API first
    if (navigator.share) {
      navigator.share({
        title: recipe.name,
        text: `Check out this delicious recipe: ${recipe.name}!`,
        url: window.location.href,
      }).catch((err) => {
        // Fallback to Clipboard if failed/cancelled
        copyToClipboard(shareText);
      });
    } else {
      copyToClipboard(shareText);
    }
  };

  const copyToClipboard = (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          setShowShareToast(true);
          setTimeout(() => setShowShareToast(false), 2500);
        });
      } else {
        // Fallback
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.top = "0";
        textArea.style.left = "0";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
        
        setShowShareToast(true);
        setTimeout(() => setShowShareToast(false), 2500);
      }
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };

  const toggleStep = (index: number) => {
    if (completedSteps.includes(index)) {
      setCompletedSteps(completedSteps.filter((s) => s !== index));
    } else {
      setCompletedSteps([...completedSteps, index]);
    }
  };

  const toggleIngredientLocal = (name: string) => {
    if (completedIngredients.includes(name)) {
      setCompletedIngredients(completedIngredients.filter((i) => i !== name));
    } else {
      setCompletedIngredients([...completedIngredients, name]);
    }
  };

  const handleAddShopping = () => {
    // Determine which missing ingredients are not checked off.
    const activeMissing = recipe.missingIngredients.filter((missingName) => {
      const matchedAll = recipe.allIngredients.find(
        (i) => i.name.toLowerCase().includes(missingName.toLowerCase()) || 
               missingName.toLowerCase().includes(i.name.toLowerCase())
      );
      if (matchedAll) {
        return !completedIngredients.includes(matchedAll.name);
      }
      return !completedIngredients.includes(missingName);
    });

    // Format each active missing ingredient with its actual amount!
    const itemsWithAmounts = activeMissing.map((missingName) => {
      const matchedAll = recipe.allIngredients.find(
        (i) => i.name.toLowerCase().includes(missingName.toLowerCase()) || 
               missingName.toLowerCase().includes(i.name.toLowerCase())
      );
      if (matchedAll && matchedAll.amount) {
        const convertedAmount = convertAmount(matchedAll.amount, unitSystem);
        return `${matchedAll.name} (${convertedAmount})`;
      }
      return missingName.charAt(0).toUpperCase() + missingName.slice(1);
    });

    // Fallback: if everything is checked off, add all but with formatted amounts
    const itemsToSave = itemsWithAmounts.length > 0
      ? itemsWithAmounts
      : recipe.missingIngredients.map((missingName) => {
          const matchedAll = recipe.allIngredients.find(
            (i) => i.name.toLowerCase().includes(missingName.toLowerCase()) || 
                   missingName.toLowerCase().includes(i.name.toLowerCase())
          );
          if (matchedAll && matchedAll.amount) {
            const convertedAmount = convertAmount(matchedAll.amount, unitSystem);
            return `${matchedAll.name} (${convertedAmount})`;
          }
          return missingName.charAt(0).toUpperCase() + missingName.slice(1);
        });

    if (itemsToSave.length > 0) {
      onAddMissingToShopping(itemsToSave);
      setShowAddedToast(true);
      setTimeout(() => setShowAddedToast(false), 2500);
    }
  };

  const difficultyColors = {
    Easy: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Medium: "bg-amber-50 text-amber-700 border-amber-200",
    Hard: "bg-rose-50 text-rose-700 border-rose-200",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
      />

      {/* Modal Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-5xl h-[95vh] md:max-h-[90vh] bg-white rounded-2xl shadow-xl overflow-hidden flex flex-col border border-stone-200"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between px-4 py-3 md:px-6 md:py-4 border-b border-stone-100 bg-stone-50 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="text-[10px] md:text-xs font-semibold tracking-wider uppercase text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/50">
                {recipe.cuisine} Cuisine
              </span>
              <span className={`text-[10px] md:text-xs font-medium px-2 py-0.5 rounded border ${difficultyColors[recipe.difficulty]}`}>
                {recipe.difficulty}
              </span>
            </div>
            <h2 className="text-lg md:text-2xl font-bold text-stone-800 leading-tight truncate">
              {recipe.name}
            </h2>
            <p className="text-xs md:text-sm text-stone-500 mt-0.5 max-w-xl truncate">
              {recipe.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5 ml-4 shrink-0">
            {/* Share Button */}
            <button
              onClick={handleShareRecipe}
              className="p-2 rounded-full border bg-white border-stone-300 text-stone-600 hover:bg-stone-50 transition-all"
              title="Share Recipe"
            >
              <Share2 className="w-4 h-4 md:w-5 md:h-5 text-amber-600" />
            </button>
            {/* Save Button */}
            <button
              onClick={onToggleSave}
              className={`p-2 rounded-full border transition-all ${
                isSaved
                  ? "bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100"
                  : "bg-white border-stone-300 text-stone-600 hover:bg-stone-50"
              }`}
              title={isSaved ? "Remove from Recipe Box" : "Save to Recipe Box"}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4 md:w-5 md:h-5" /> : <Bookmark className="w-4 h-4 md:w-5 md:h-5" />}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-full bg-white border border-stone-300 text-stone-600 hover:bg-stone-50 transition-colors"
            >
              <X className="w-4 h-4 md:w-5 md:h-5" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          {/* Top Quick Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4 p-3 md:p-4 bg-stone-50 rounded-xl border border-stone-200/60 font-medium text-stone-700">
            <div className="text-center md:border-r border-stone-200/60 pb-1 md:pb-0">
              <span className="block text-[10px] uppercase tracking-wider text-stone-400 font-bold">Prep Time</span>
              <span className="text-xs md:text-base text-stone-850 flex items-center justify-center gap-1 mt-0.5 font-bold">
                <Clock className="w-3.5 h-3.5 text-stone-500" /> {recipe.prepTime}
              </span>
            </div>
            <div className="text-center md:border-r border-stone-200/60 pb-1 md:pb-0">
              <span className="block text-[10px] uppercase tracking-wider text-stone-400 font-bold">Cook Time</span>
              <span className="text-xs md:text-base text-stone-850 flex items-center justify-center gap-1 mt-0.5 font-bold">
                <Clock className="w-3.5 h-3.5 text-stone-500" /> {recipe.cookTime}
              </span>
            </div>
            <div className="text-center md:border-r border-stone-200/60">
              <span className="block text-[10px] uppercase tracking-wider text-stone-400 font-bold">Est. Energy</span>
              <span className="text-xs md:text-base text-stone-855 flex items-center justify-center gap-1 mt-0.5 font-bold">
                <Activity className="w-3.5 h-3.5 text-emerald-500" /> {recipe.nutritionalEstimate.calories} kcal
              </span>
            </div>
            <div className="text-center flex flex-col justify-center items-center">
              <span className="block text-[10px] uppercase tracking-wider text-stone-400 font-bold">Macros / Serv</span>
              <span className="text-[10px] md:text-xs text-stone-600 space-x-1 inline-block mt-0.5 bg-white px-1.5 py-0.5 rounded border border-stone-200">
                <span>P: <strong>{recipe.nutritionalEstimate.protein}</strong></span>
                <span className="text-stone-300">|</span>
                <span>C: <strong>{recipe.nutritionalEstimate.carbs}</strong></span>
                <span className="text-stone-300">|</span>
                <span>F: <strong>{recipe.nutritionalEstimate.fat}</strong></span>
              </span>
            </div>
          </div>

          {/* Nutritional Spotlight Panel: Bar Chart Comparison to Recommended Daily Values (DV) */}
          <div className="bg-stone-50/50 rounded-2xl border border-stone-200/80 p-4 md:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <h4 className="text-sm font-bold text-stone-800 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-amber-600 animate-pulse" />
                  Nutritional Breakdown & Daily reference Value (DV) Contribution
                </h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Visualizing how a single serving of this recipe compares against recommended daily reference intake amounts.
                </p>
              </div>
              <div className="text-[10px] md:text-xs font-semibold text-stone-500 bg-white border border-stone-200 px-2.5 py-1 rounded-lg shrink-0 w-fit shadow-2xs">
                Reference intake: <span className="font-bold text-stone-700">2,000 kcal diet</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {/* Energy (Calories) */}
              <div className="bg-white p-3.5 rounded-xl border border-stone-100 shadow-3xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-stone-700">Calories</span>
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-sm">{caloriesPct}% <span className="text-[9px] text-emerald-500/80 font-semibold uppercase">DV</span></span>
                </div>
                <div className="space-y-2">
                  <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500" 
                      style={{ width: `${caloriesPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-stone-500 font-medium">
                    <span>{caloriesAmt} kcal</span>
                    <span>of 2000 kcal</span>
                  </div>
                </div>
              </div>

              {/* Protein */}
              <div className="bg-white p-3.5 rounded-xl border border-stone-100 shadow-3xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-stone-700">Protein</span>
                  <span className="text-xs font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-sm">{proteinPct}% <span className="text-[9px] text-amber-500/80 font-semibold uppercase">DV</span></span>
                </div>
                <div className="space-y-2">
                  <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-amber-500 rounded-full transition-all duration-500" 
                      style={{ width: `${proteinPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-stone-500 font-medium">
                    <span>{recipe.nutritionalEstimate.protein}</span>
                    <span>of 50g</span>
                  </div>
                </div>
              </div>

              {/* Carbohydrates */}
              <div className="bg-white p-3.5 rounded-xl border border-stone-100 shadow-3xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-stone-700">Carbs</span>
                  <span className="text-xs font-bold text-sky-600 bg-sky-50 px-1.5 py-0.5 rounded-sm">{carbsPct}% <span className="text-[9px] text-sky-500/80 font-semibold uppercase">DV</span></span>
                </div>
                <div className="space-y-2">
                  <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-sky-500 rounded-full transition-all duration-500" 
                      style={{ width: `${carbsPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-stone-500 font-medium">
                    <span>{recipe.nutritionalEstimate.carbs}</span>
                    <span>of 275g</span>
                  </div>
                </div>
              </div>

              {/* Fat */}
              <div className="bg-white p-3.5 rounded-xl border border-stone-100 shadow-3xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-stone-700">Fat</span>
                  <span className="text-xs font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-sm">{fatPct}% <span className="text-[9px] text-rose-500/80 font-semibold uppercase">DV</span></span>
                </div>
                <div className="space-y-2">
                  <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-rose-500 rounded-full transition-all duration-500" 
                      style={{ width: `${fatPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-stone-500 font-medium">
                    <span>{recipe.nutritionalEstimate.fat}</span>
                    <span>of 78g</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
            {/* Ingredients Segment - 2 Cols */}
            <div className="md:col-span-2 space-y-5">
              <div>
                <div className="flex items-center justify-between border-b border-stone-100 pb-1 mb-2">
                  <h3 className="text-base md:text-lg font-bold text-stone-800 flex items-center gap-1.5">
                    Ingredients Checkoff
                  </h3>
                  <div className="flex bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                    <button
                      onClick={() => setUnitSystem("metric")}
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                        unitSystem === "metric"
                          ? "bg-white text-stone-800 shadow-xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      Metric
                    </button>
                    <button
                      onClick={() => setUnitSystem("imperial")}
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                        unitSystem === "imperial"
                          ? "bg-white text-stone-800 shadow-xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      Imperial
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-stone-500 mb-3 bg-amber-50/50 p-2 rounded-lg border border-amber-200/40">
                  Tap items to check off as you gather them from your kitchen.
                </p>

                {/* Sub-lists: Stock vs Missing */}
                <div className="space-y-4">
                  {/* Owned Ingredients */}
                  {recipe.usedIngredients.length > 0 && (
                    <div>
                      <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                        Available In Stock ({recipe.usedIngredients.length})
                      </h4>
                      <ul className="space-y-1">
                        {recipe.allIngredients
                          .filter((i) => recipe.usedIngredients.some((u) => i.name.toLowerCase().includes(u.toLowerCase()) || u.toLowerCase().includes(i.name.toLowerCase())))
                          .map((ing, idx) => {
                            const isChecked = completedIngredients.includes(ing.name);
                            return (
                              <li
                                key={`used-${idx}`}
                                onClick={() => toggleIngredientLocal(ing.name)}
                                className={`flex items-start gap-2 text-xs p-1.5 rounded-lg border cursor-pointer select-none transition-all ${
                                  isChecked
                                    ? "bg-stone-50 text-stone-400 border-stone-200 line-through"
                                    : "bg-emerald-50/40 hover:bg-emerald-50 text-stone-800 border-emerald-100/50"
                                }`}
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-stone-400 mt-0.5 shrink-0" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                                )}
                                <span className="flex-1">
                                  {ing.name} <span className="text-[11px] text-stone-500">({convertAmount(ing.amount, unitSystem)})</span>
                                </span>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  )}

                  {/* Missing Ingredients */}
                  {recipe.missingIngredients.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block" />
                          Missing Items ({recipe.missingIngredients.length})
                        </h4>
                        
                        <button
                          onClick={handleAddShopping}
                          className="text-[10px] font-semibold text-amber-700 hover:text-amber-800 flex items-center gap-1 hover:underline cursor-pointer bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200"
                        >
                          <ShoppingCart className="w-2.5 h-2.5" /> Add All
                        </button>
                      </div>

                      <ul className="space-y-1">
                        {recipe.allIngredients
                          .filter((i) => recipe.missingIngredients.some((m) => i.name.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(i.name.toLowerCase())))
                          .map((ing, idx) => {
                            const isChecked = completedIngredients.includes(ing.name);
                            return (
                              <li
                                key={`missing-${idx}`}
                                onClick={() => toggleIngredientLocal(ing.name)}
                                className={`flex items-start gap-2 text-xs p-1.5 rounded-lg border cursor-pointer select-none transition-all ${
                                  isChecked
                                    ? "bg-stone-50 text-stone-400 border-stone-200 line-through"
                                    : "bg-rose-50/40 hover:bg-rose-50 text-stone-800 border-rose-100/50"
                                }`}
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-stone-400 mt-0.5 shrink-0" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 text-rose-600 mt-0.5 shrink-0" />
                                )}
                                <span className="flex-1">
                                  {ing.name} <span className="text-[11px] text-stone-500">({convertAmount(ing.amount, unitSystem)})</span>
                                </span>
                              </li>
                            );
                          })}
                      </ul>

                      {/* --- INSTACART SELECTION BOX OR INDIVIDUAL TO SEND --- */}
                      <div className="mt-4 bg-emerald-50/70 border border-emerald-200/80 p-3.5 rounded-xl space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-850 flex items-center gap-1.5">
                            <span className="text-lg">🥕</span> Select for Instacart
                          </span>
                          
                          <div className="flex gap-2 text-[10px] font-bold text-emerald-600">
                            <button
                              onClick={handleSelectAllInstacart}
                              className="hover:text-emerald-850 hover:underline cursor-pointer transition-colors"
                            >
                              Select All
                            </button>
                            <span className="text-emerald-300">|</span>
                            <button
                              onClick={handleSelectNoneInstacart}
                              className="hover:text-emerald-850 hover:underline cursor-pointer transition-colors"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        {/* List of checkboxes for selecting individually */}
                        <div className="grid grid-cols-1 gap-1.5">
                          {recipe.allIngredients
                            .filter((i) => recipe.missingIngredients.some((m) => i.name.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(i.name.toLowerCase())))
                            .map((ing, idx) => {
                              const isSelected = instacartSelected.includes(ing.name);
                              return (
                                <div
                                  key={`insta-check-${idx}`}
                                  onClick={() => handleToggleInstacartItem(ing.name)}
                                  className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer select-none transition-all ${
                                    isSelected
                                      ? "bg-white border-emerald-300 text-stone-800 shadow-3xs"
                                      : "bg-stone-50/50 border-stone-200 text-stone-500"
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <div className="shrink-0">
                                      {isSelected ? (
                                        <CheckSquare className="w-4 h-4 text-emerald-600 mt-0.5" />
                                      ) : (
                                        <Square className="w-4 h-4 text-stone-300 mt-0.5" />
                                      )}
                                    </div>
                                    <span className={`font-semibold ${isSelected ? "text-stone-800" : "text-stone-400"}`}>
                                      {ing.name}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-stone-400 font-bold self-center bg-stone-100 px-1.5 py-0.5 rounded-sm">
                                    {convertAmount(ing.amount, unitSystem)}
                                  </span>
                                </div>
                              );
                            })}
                        </div>

                        <button
                          onClick={handleSendToInstacart}
                          disabled={instacartSelected.length === 0}
                          className={`w-full py-2.5 font-extrabold text-[11px] tracking-wide rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 ${
                            instacartSelected.length === 0
                              ? "bg-stone-200 text-stone-400 cursor-not-allowed"
                              : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer hover:shadow-2xs"
                          }`}
                        >
                          Send {instacartSelected.length} {instacartSelected.length === 1 ? 'Item' : 'Items'} to Instacart 🥕
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Toast response for shopping list / shared */}
              <div className="flex flex-col gap-2">
                <AnimatePresence>
                  {showAddedToast && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="p-2 bg-stone-900 text-white rounded-lg text-[11px] flex items-center gap-1.5 shadow-lg"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Missing ingredients added to Shopping List!</span>
                    </motion.div>
                  )}
                </AnimatePresence>
                
                <AnimatePresence>
                  {showShareToast && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="p-2 bg-stone-900 text-white rounded-lg text-[11px] flex items-center gap-1.5 shadow-lg"
                    >
                      <Check className="w-3.5 h-3.5 text-amber-400" />
                      <span>Recipe copied to clipboard! Ready to share.</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Preparation Instructions - 3 Cols */}
            <div className="md:col-span-3 space-y-5">
              <div>
                <h3 className="text-base md:text-lg font-bold text-stone-800 flex items-center gap-1.5 mb-2 border-b border-stone-100 pb-1">
                  Preparation Steps
                </h3>
                <p className="text-[11px] text-stone-500 mb-3">
                  Check off the steps as you move through each preparation action to track your current status.
                </p>

                <ol className="relative border-l border-stone-200 ml-3 space-y-3.5">
                  {recipe.instructions.map((step, idx) => {
                    const isDone = completedSteps.includes(idx);
                    return (
                      <li key={idx} className="relative pl-6 group">
                        {/* Dot indicator */}
                        <button
                          onClick={() => toggleStep(idx)}
                          className={`absolute left-0 top-0.5 transform -translate-x-1/2 w-5.5 h-5.5 rounded-full flex items-center justify-center font-bold text-[10px] border cursor-pointer select-none transition-all ${
                            isDone 
                              ? "bg-emerald-600 border-emerald-600 text-white shadow"
                              : "bg-white border-stone-300 text-stone-700 hover:border-amber-500"
                          }`}
                        >
                          {isDone ? <Check className="w-3 h-3" /> : idx + 1}
                        </button>

                        <div 
                          onClick={() => toggleStep(idx)}
                          className={`p-2.5 rounded-xl border cursor-pointer select-none transition-all ${
                            isDone 
                              ? "bg-stone-50 text-stone-400 border-stone-200" 
                              : "bg-stone-50/40 hover:bg-stone-50 border-stone-200/60 text-stone-800"
                          }`}
                        >
                          <p className={`text-xs md:text-sm leading-relaxed ${isDone ? "line-through" : ""}`}>
                            {step}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* Pro Chef Cooking Tips */}
              {recipe.cookingTips.length > 0 && (
                <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200/50 space-y-1.5">
                  <h4 className="text-xs md:text-sm font-bold text-amber-800 flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    Kitchen Cooking Tips
                  </h4>
                  <ul className="text-[11px] text-stone-700 space-y-1.5 list-disc pl-3.5 leading-relaxed">
                    {recipe.cookingTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-3 bg-stone-50 border-t border-stone-100 flex justify-end gap-3 rounded-b-2xl shrink-0">
          <button
            onClick={handleAddShopping}
            className="px-3.5 py-1.5 md:px-4 md:py-2 text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 rounded-xl font-medium text-xs md:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-amber-600" /> Save Missing to Shopping List
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 md:px-5 md:py-2 bg-stone-800 text-white hover:bg-stone-900 rounded-xl font-semibold text-xs md:text-sm cursor-pointer transition-colors"
          >
            Done Cooking
          </button>
        </div>
      </motion.div>

      {/* Instacart Dispatch Assistant Modal Overlay */}
      <AnimatePresence>
        {showInstacartModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Dark blur backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowInstacartModal(false)}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-xs"
            />
            
            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden flex flex-col z-10"
            >
              <div className="bg-emerald-600 px-6 py-3 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🥕</span>
                  <div>
                    <h3 className="font-extrabold text-sm tracking-wide">INSTACART DIRECT SHOPPING</h3>
                    <p className="text-[10px] text-emerald-100 font-semibold uppercase">Pantry Delivery Assistant</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowInstacartModal(false)}
                  className="p-1 rounded-full hover:bg-emerald-700/30 transition-colors text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto max-h-[65vh]">
                {/* Informational Guidance Box */}
                <div className="bg-amber-50/70 border border-amber-200/80 p-3 pb-3.5 rounded-xl text-stone-700 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-850">
                    <span className="text-base">💡</span> Why aren't items added instantly?
                  </div>
                  <p className="text-[11px] leading-relaxed text-stone-600 font-medium">
                    Due to security and privacy limits, third-party apps cannot modify your personal Instacart account cart automatically. 
                    Instead, use these two easy methods:
                  </p>
                  <ul className="text-[10px] space-y-1 text-stone-600 list-disc list-inside">
                    <li><span className="font-bold text-stone-700">Method 1 (Fastest):</span> Copy your list below and paste it into Instacart's Search or List options!</li>
                    <li><span className="font-bold text-stone-700">Method 2:</span> Click <span className="font-bold text-emerald-700">Shop 🥕</span> next to any item to instantly search and add it on Instacart in one-click.</li>
                  </ul>
                </div>

                <p className="text-xs text-stone-600 leading-relaxed font-semibold flex items-center justify-between">
                  <span>Selected Ingredients to shop ({instacartSelected.length}):</span>
                </p>

                {/* List of items deep links */}
                <div className="space-y-2">
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {instacartSelected.map((itemName, idx) => {
                      const matchedAll = recipe.allIngredients.find(
                        (i) => i.name.toLowerCase().includes(itemName.toLowerCase()) || 
                               itemName.toLowerCase().includes(i.name.toLowerCase())
                      );
                      const displayQty = matchedAll && matchedAll.amount 
                        ? convertAmount(matchedAll.amount, unitSystem) 
                        : "";
                      
                      const searchQuery = matchedAll ? matchedAll.name : itemName;
                      const instacartSearchUrl = `https://www.instacart.com/store/search/${encodeURIComponent(searchQuery)}`;

                      return (
                        <a
                          key={`insta-item-deep-${idx}`}
                          href={instacartSearchUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="flex items-center justify-between p-2.5 bg-stone-50 hover:bg-emerald-50/50 border border-stone-200 hover:border-emerald-200 rounded-xl transition-all group cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-xs font-bold text-stone-800 truncate block group-hover:text-emerald-700">
                              {searchQuery}
                            </span>
                            {displayQty && (
                              <span className="text-[10px] text-stone-500 font-medium">
                                Needs: {displayQty}
                              </span>
                            )}
                          </div>
                          
                          <span className="text-[10px] font-bold text-emerald-600 group-hover:text-emerald-700 flex items-center gap-1 shrink-0 bg-white border border-stone-100 px-2.5 py-1 rounded-lg shadow-3xs">
                            Shop 🥕
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </div>

                {/* Formatted Copy Area */}
                <div className="bg-stone-50 p-3.5 rounded-xl border border-stone-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                      Quick-Cart Copy List
                    </span>
                    <button
                      onClick={() => {
                        const copyText = instacartSelected.map((itemName) => {
                          const matchedAll = recipe.allIngredients.find(
                            (i) => i.name.toLowerCase().includes(itemName.toLowerCase()) || 
                                   itemName.toLowerCase().includes(i.name.toLowerCase())
                          );
                          const displayQty = matchedAll && matchedAll.amount ? ` (${convertAmount(matchedAll.amount, unitSystem)})` : "";
                          return `${matchedAll ? matchedAll.name : itemName}${displayQty}`;
                        }).join("\n");
                        navigator.clipboard.writeText(copyText);
                        setShowInstacartCopyToast(true);
                        setTimeout(() => setShowInstacartCopyToast(false), 3000);
                      }}
                      className="text-[10px] font-extrabold text-emerald-600 hover:text-emerald-750 flex items-center gap-1 hover:underline cursor-pointer bg-white px-2 py-1 rounded border border-stone-200 shadow-3xs"
                    >
                      Copy Entire List
                    </button>
                  </div>
                  
                  {showInstacartCopyToast && (
                    <motion.div
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-1 px-2.5 bg-emerald-500 text-white rounded text-[10px] font-bold flex items-center gap-1 shadow-3xs"
                    >
                      <Check className="w-3 h-3 text-emerald-100 shrink-0" />
                      <span>Ingredients list copied! Paste it anywhere on Instacart.</span>
                    </motion.div>
                  )}

                  <pre className="text-[11px] font-semibold font-mono text-stone-700 bg-white p-2.5 rounded border border-stone-200/60 max-h-24 overflow-y-auto whitespace-pre-wrap leading-tight">
                    {instacartSelected.map((itemName) => {
                      const matchedAll = recipe.allIngredients.find(
                        (i) => i.name.toLowerCase().includes(itemName.toLowerCase()) || 
                               itemName.toLowerCase().includes(i.name.toLowerCase())
                      );
                      const displayQty = matchedAll && matchedAll.amount ? ` (${convertAmount(matchedAll.amount, unitSystem)})` : "";
                      return `${matchedAll ? matchedAll.name : itemName}${displayQty}`;
                    }).join("\n")}
                  </pre>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-stone-50 border-t border-stone-200 flex flex-col gap-2">
                <a
                  href="https://www.instacart.com"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-750 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-center"
                >
                  🌐 Visit Instacart Main Site
                </a>
                <button
                  onClick={() => setShowInstacartModal(false)}
                  className="w-full py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Done, back to Recipe
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
