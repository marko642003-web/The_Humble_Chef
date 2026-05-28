/**
 * Food safety utility for checking whether an entered item is safe, edible, and appropriate for cooking.
 */

// Comprehensive list of dangerous, toxic, or non-edible categories.
const UNSAFE_KEYWORDS = [
  // Chemicals / Cleaning
  "bleach", "detergent", "soap", "shampoo", "conditioner", "lotion", "cosmetics", "makeup",
  "cyanide", "arsenic", "poison", "toxic", "acid", "acetone", "ammonia", "pesticide",
  "herbicide", "fertilizer", "gasoline", "diesel", "fuel", "motor oil", "kerosene",
  "battery", "batteries", "paint", "glue", "solvent", "varnish", "cleaning", "polishing",

  // Raw Materials / Construction / Debris
  "plastic", "glass", "wood", "stone", "rock", "dirt", "mud", "sand", "clay", "soil",
  "cement", "asphalt", "concrete", "brick", "metal", "iron", "steel", "copper", "lead",
  "mercury", "aluminum", "zinc", "gold", "silver", "bronze", "brass", "coin", "cardboard",
  "paper", "foam", "rubber", "leather", "fabric", "cloth", "wool", "thread", "wire", "cable",
  "rope", "string", "nail", "screw", "bolt", "hardware", "shingle", "drywall", "insulation",
  "charcoal", "coal", "silica", "silica gel",

  // Household & Electronics
  "phone", "computer", "keyboard", "mouse", "laptop", "screen", "monitor", "cable", "plug",
  "charger", "television", "remote", "toy", "pen", "pencil", "ink", "marker", "eraser",
  "book", "notebook", "stapler", "scissors", "key", "hardware", "shoe", "sock", "shirt",
  "pants", "underwear", "clothing", "hat", "cap", "bag", "backpack", "wallet", "purse",
  "spoon", "fork", "knife", "plate", "bowl", "cup", "mug", "napkin", "tissue", "toilet paper",

  // Waste & Unclean entities
  "trash", "garbage", "waste", "rubbish", "sewage", "feces", "poop", "dung", "manure", "urine",
  "pee", "vomit", "saliva", "spit", "dust", "combustion", "ash", "soot", "slime", "scum",

  // Hazard / Biological
  "uranium", "plutonium", "radiation", "nuclear", "radioactive", "pathogen", "virus", "bacteria",
  "germ", "moldy", "rotten", "spoiled", "decomposed", "maggot", "parasite",

  // Poisonous Plants / Fungi
  "hemlock", "belladonna", "nightshade", "poison ivy", "poison oak", "poison sumac",
  "death cap", "destroying angel"
];

export function validateIngredient(name: string): { isValid: boolean; error?: string } {
  const trimmed = name.trim().toLowerCase();
  
  if (!trimmed) {
    return { isValid: false, error: "Ingredient cannot be empty." };
  }

  // Check if it is numeric only
  if (/^\d+$/.test(trimmed)) {
    return { isValid: false, error: "Ingredients must contain letters, not just numbers." };
  }

  // Check against our comprehensive blocklist of unsafe/non-edible items
  for (const keyword of UNSAFE_KEYWORDS) {
    const regex = new RegExp(`\\b${keyword}\\b`, "i");
    if (regex.test(trimmed)) {
      return { 
        isValid: false, 
        error: `"${name}" is identified as non-edible or unsafe and cannot be added to your pantry.` 
      };
    }
  }

  // Check if it has suspicious length (e.g., keyboard mashing)
  if (trimmed.length > 40) {
    return { isValid: false, error: "Ingredient name is too long to be a valid food ingredient." };
  }

  // Standard safe food characters check (allow letters, numbers, spaces, common food punctuation characters)
  if (/[^a-zA-Z0-9\s\-',&()]/g.test(trimmed)) {
    return { isValid: false, error: "Ingredient contains unrecognized or unsafe symbols." };
  }

  return { isValid: true };
}
