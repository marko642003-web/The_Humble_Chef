import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Lazy initialization of the Gemini client to prevent crashes if key is initially absent
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });
  }
  return aiClient;
}

// Cache engine to store generated recipes to completely avoid hitting Gemini API rate limits on repeated requests.
interface CacheEntry {
  response: any;
  timestamp: number;
}
const recipeCache = new Map<string, CacheEntry>();

// Keep memory consumption safe
function cleanCache() {
  const ONE_HOUR = 3600 * 1000;
  const now = Date.now();
  for (const [key, entry] of recipeCache.entries()) {
    if (now - entry.timestamp > ONE_HOUR) {
      recipeCache.delete(key);
    }
  }
}

function getCacheKey(ingredients: string[], config: any): string {
  const sortedIngredients = [...ingredients]
    .map((i) => i.trim().toLowerCase())
    .sort();
  const diet = (config?.diet || "any").trim().toLowerCase();
  const mealType = (config?.mealType || "any").trim().toLowerCase();
  const maxTime = (config?.maxTime || "any").trim().toLowerCase();
  const cuisine = (config?.cuisine || "any").trim().toLowerCase();
  const recipeCount = config?.recipeCount || 3;
  return `${sortedIngredients.join(",")}|${diet}|${mealType}|${maxTime}|${cuisine}|${recipeCount}`;
}

// Helper to pause execution
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function generateRecipesWithRetry(promptString: string, responseSchema: any, systemInstruction: string) {
  // Free-tier models have distinct daily quota pools. If one is exhausted, a fallback can keep the app operational.
  const modelQueue = [
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest"
  ];
  let lastError: any = null;

  for (let i = 0; i < modelQueue.length; i++) {
    const currentModel = modelQueue[i];
    const attempt = i + 1;
    try {
      console.log(`[Gemini API] Querying model ${currentModel} (Attempt ${attempt}/${modelQueue.length})...`);
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: currentModel,
        contents: promptString,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema,
        },
      });

      return response;
    } catch (error: any) {
      lastError = error;

      // Extract deep error message string to audit for rate limit identifiers
      let errorMessage = "";
      if (error && typeof error === "object") {
        if (error.message) {
          errorMessage = typeof error.message === "string" ? error.message : JSON.stringify(error.message);
        } else {
          errorMessage = JSON.stringify(error);
        }
      } else if (error) {
        errorMessage = String(error);
      }

      const isRateLimit = error?.status === 429 || 
                          error?.statusCode === 429 ||
                          errorMessage.includes("429") || 
                          errorMessage.toLowerCase().includes("rate limit") ||
                          errorMessage.toLowerCase().includes("quota") ||
                          errorMessage.toLowerCase().includes("exhausted") ||
                          errorMessage.toLowerCase().includes("resource_exhausted");

      console.error(`[Gemini API] Querying ${currentModel} on attempt ${attempt} failed:`, errorMessage);

      if (isRateLimit && i < modelQueue.length - 1) {
        const nextModel = modelQueue[i + 1];
        console.warn(`[Gemini API] Quota/Rate limit encountered on ${currentModel}. Immediately transitioning to next available model in queue: ${nextModel}...`);
        await delay(500); // Small pause to prevent rapid-fire requests
        continue;
      }

      // Proactively fail immediately on standard error classes like missing API key, schema errors, etc.
      if (!isRateLimit) {
        throw error;
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Log active state
  console.log("Setting up Server endpoints...");

  // API Route - Recipe Discovery Engine
  app.post("/api/recipes", async (req, res) => {
    try {
      const { ingredients, config } = req.body;

      if (!ingredients || !Array.isArray(ingredients) || ingredients.length === 0) {
        return res.status(400).json({ error: "Please provide a list of ingredients." });
      }

      // Check cache first to avoid hitting Gemini rate limits
      cleanCache();
      const cacheKey = getCacheKey(ingredients, config);
      if (recipeCache.has(cacheKey)) {
        console.log("[CACHE HIT] Serving cached recipe results for:", ingredients.join(", "));
        const cachedEntry = recipeCache.get(cacheKey);
        if (cachedEntry) {
          return res.json(cachedEntry.response);
        }
      }

      // Safeguard API Key access
      try {
        getGeminiClient();
      } catch (keyError: any) {
        console.error("Gemini initialization block:", keyError.message);
        return res.status(500).json({ 
          error: "Gemini API configuration is missing. Please enter your GEMINI_API_KEY inside Settings > Secrets." 
        });
      }

      const dietText = config?.diet && config.diet !== "any" ? `Strict Diet Category: ${config.diet}.` : "";
      const mealTypeText = config?.mealType && config.mealType !== "any" ? `Meal Category: ${config.mealType}.` : "";
      const maxTimeText = config?.maxTime && config.maxTime !== "any" ? `Total Prep+Cook time limit: ${config.maxTime}.` : "";
      const cuisineText = config?.cuisine && config.cuisine !== "any" ? `Cuisine Preference: ${config.cuisine}.` : "";

      const requestedCount = Number(config?.recipeCount) || 3;
      // Safeguard between 1 and 5 recipes to avoid context size inflation or rate limits
      const recipeCount = Math.max(1, Math.min(5, requestedCount));

      const promptString = `You are an expert, highly creative culinary chef.
I have the following ingredients: ${ingredients.join(", ")}.
${dietText}
${mealTypeText}
${maxTimeText}
${cuisineText}

Please generate exactly ${recipeCount} fantastic and realistic recipes that can be made using these ingredients. 
Endeavor to use as many of the provided ingredients as possible to prevent waste.
Clearly identify:
1. "usedIngredients": the ingredients from my list used in the recipe.
2. "missingIngredients": extra commonplace items normally required that I might not have specified, such as seasonings, oils, or binding items.
For each recipe, provide prep and cook times, difficulty, step-by-step instructions (at least 3 detailed steps), estimated nutrition facts, and 2-3 handy substitutions or cooking tips.

Return the result STRICTLY as a JSON object matching the defined responseSchema.`;

      const systemInstruction = "You are a professional world-class culinary planner that focuses on creating highly-feasible, appetizing recipes based on available household ingredients.";

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          recipes: {
            type: Type.ARRAY,
            description: `A list of exactly ${recipeCount} cooking recipes matching the parameters.`,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING, description: "A unique string ID for this recipe. E.g. 'recipe-abc-123'." },
                name: { type: Type.STRING, description: "Appetizing name of the dish." },
                description: { type: Type.STRING, description: "A narrative descriptions of the dish, highlighting its flavors." },
                cuisine: { type: Type.STRING, description: "Style or regional classification (e.g. Italian, Thai, American)." },
                prepTime: { type: Type.STRING, description: "Prep time label, e.g., '15 mins'." },
                cookTime: { type: Type.STRING, description: "Cooking time label, e.g., '25 mins'." },
                difficulty: { 
                  type: Type.STRING, 
                  description: "Cooking difficulty category.",
                  enum: ["Easy", "Medium", "Hard"]
                },
                usedIngredients: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "List of provided ingredients that are utilized."
                },
                missingIngredients: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "List of primary ingredients needed but missing from the stock."
                },
                allIngredients: {
                  type: Type.ARRAY,
                  description: "All ingredients used in the recipe accompanied by precise amounts.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      amount: { type: Type.STRING }
                    },
                    required: ["name", "amount"]
                  }
                },
                instructions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Sequential instructions of how to prepare and cook."
                },
                nutritionalEstimate: {
                  type: Type.OBJECT,
                  description: "Serving nutritional details.",
                  properties: {
                    calories: { type: Type.INTEGER },
                    protein: { type: Type.STRING },
                    carbs: { type: Type.STRING },
                    fat: { type: Type.STRING }
                  },
                  required: ["calories", "protein", "carbs", "fat"]
                },
                cookingTips: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Kitchen hacks, substitutions, and critical tips for quality."
                }
              },
              required: [
                "id", "name", "description", "cuisine", "prepTime", "cookTime", "difficulty",
                "usedIngredients", "missingIngredients", "allIngredients", "instructions",
                "nutritionalEstimate", "cookingTips"
              ]
            }
          }
        },
        required: ["recipes"]
      };

      const response = await generateRecipesWithRetry(promptString, responseSchema, systemInstruction);

      const responseText = response.text;
      if (!responseText) {
        throw new Error("Empty response received from the Gemini culinary model.");
      }

      const parsedData = JSON.parse(responseText);

      // Save to cache before returning
      recipeCache.set(cacheKey, {
        response: parsedData,
        timestamp: Date.now()
      });

      return res.json(parsedData);

    } catch (apiError: any) {
      console.error("Recipe service execution error:", apiError);
      
      const errorMessage = apiError?.message || "";
      const isRateLimit = apiError?.status === 429 || 
                          errorMessage.includes("429") || 
                          errorMessage.toLowerCase().includes("rate limit") ||
                          errorMessage.toLowerCase().includes("quota") ||
                          errorMessage.toLowerCase().includes("exhausted");

      if (isRateLimit) {
        return res.status(429).json({
          error: "The AI Recipe Generator has reached its rate limit (Error 429). The system is currently receiving too many requests. Please wait 30 seconds and try again."
        });
      }

      return res.status(500).json({ error: apiError?.message || "An expected error happened while crafting your recipes." });
    }
  });

  // Integrate Vite dynamically based on environments
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Ingredient Recipe Finder active on http://0.0.0.0:${PORT}`);
  });
}

startServer();
