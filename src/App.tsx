import React, { useState, useEffect } from "react";
import { 
  Plus, 
  Trash2, 
  RotateCcw, 
  Sparkles, 
  ChefHat, 
  Filter, 
  Bookmark, 
  ShoppingCart, 
  ArrowRight, 
  Search,
  Check,
  ChevronRight,
  Clock,
  Activity,
  Heart,
  X,
  PlusCircle,
  HelpCircle,
  History,
  Cloud,
  Loader2,
  RefreshCw
} from "lucide-react";
import { POPULAR_STAPLES, INITIAL_INGREDIENTS, StapleIngredient } from "./data";
import { Recipe, SearchConfig } from "./types";
import RecipeDetail from "./components/RecipeDetail";
import ShoppingListPanel from "./components/ShoppingListPanel";
import { motion, AnimatePresence } from "motion/react";
import { validateIngredient } from "./foodSafety";

// Firebase Imports
import { auth, db, handleFirestoreError, OperationType } from "./firebase";
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, getDocFromServer } from "firebase/firestore";


interface ShoppingItem {
  id: string;
  name: string;
  isCompleted: boolean;
  recipeName?: string;
}

export default function App() {
  // --- PANTRY STATE (Saved in localStorage) ---
  const [pantry, setPantry] = useState<string[]>(() => {
    const saved = localStorage.getItem("ingredient-finder-pantry");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return INITIAL_INGREDIENTS;
      }
    }
    return INITIAL_INGREDIENTS;
  });

  // --- SAVED RECIPES (Saved in localStorage) ---
  const [savedRecipes, setSavedRecipes] = useState<Recipe[]>(() => {
    const saved = localStorage.getItem("ingredient-finder-favorites");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  // --- SHOPPING LIST (Saved in localStorage) ---
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(() => {
    const saved = localStorage.getItem("ingredient-finder-shopping");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  // --- FILTERS & PREFERENCES ---
  const [config, setConfig] = useState<SearchConfig>({
    diet: "any",
    mealType: "any",
    maxTime: "any",
    cuisine: "any",
    recipeCount: 3,
  });

  // --- GENERIC UI STATES ---
  const [customInput, setCustomInput] = useState("");
  const [searchQuery, setSearchQuery] = useState(""); // search popular staples
  const [activeTab, setActiveTab] = useState<"recipes" | "saved">("recipes");
  
  const [recipes, setRecipes] = useState<Recipe[]>(() => {
    const cached = localStorage.getItem("ingredient-finder-last-recipes");
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {}
    }
    return [];
  });

  // --- RECENT SEARCHES (last 3 pantry configurations) ---
  const [recentSearches, setRecentSearches] = useState<string[][]>(() => {
    const saved = localStorage.getItem("ingredient-finder-recent-searches");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [activeDetailRecipe, setActiveDetailRecipe] = useState<Recipe | null>(null);

  // --- CLOUD SYNC STATES ---
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [showSyncMergeModal, setShowSyncMergeModal] = useState(false);
  const [pendingCloudData, setPendingCloudData] = useState<{
    pantry: string[];
    savedRecipes: Recipe[];
    shoppingItems: ShoppingItem[];
  } | null>(null);

  // Loading quotes pool
  const LOADING_QUOTES = [
    "Chopping fresh ingredients...",
    "Simmering virtual spices to perfection...",
    "Consulting the AI culinary mastermind...",
    "Arranging the table settings...",
    "Checking the pantry for matches...",
    "Whipping up delightful combinations...",
    "Sizzling the pans..."
  ];
  const [quoteIndex, setQuoteIndex] = useState(0);

  // Test Firestore connection on boot (Pillar Validation Constraint)
  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, "test", "connection"));
      } catch (error) {
        if (error instanceof Error && error.message.includes("the client is offline")) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();
  }, []);

  // Helper to push all active state to Firebase Core Sync doc
  const syncStateToCloud = async (
    currentPantry: string[],
    currentSavedRecipes: Recipe[],
    currentShoppingItems: ShoppingItem[]
  ) => {
    if (!auth.currentUser || showSyncMergeModal || authLoading) return;
    setSyncing(true);
    try {
      const syncDocRef = doc(db, "users", auth.currentUser.uid, "private", "sync");
      await setDoc(syncDocRef, {
        pantry: currentPantry,
        savedRecipes: currentSavedRecipes,
        shoppingItems: currentShoppingItems,
        updatedAt: serverTimestamp()
      });
      setLastSynced(new Date());
    } catch (err) {
      console.error("Failed to sync to cloud:", err);
    } finally {
      setSyncing(false);
    }
  };

  // Auth state listener to check and handle Cloud syncing
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setAuthLoading(true);
      setUser(currentUser);
      
      if (currentUser) {
        try {
          const syncDocRef = doc(db, "users", currentUser.uid, "private", "sync");
          const syncDocSnap = await getDoc(syncDocRef);
          
          if (syncDocSnap.exists()) {
            const data = syncDocSnap.data();
            const cloudPantry = data.pantry || [];
            const cloudRecipes = data.savedRecipes || [];
            const cloudItems = data.shoppingItems || [];
            
            // Auto-merge if local is currently default empty
            const localIsEmpty = pantry.length === 0 || JSON.stringify(pantry) === JSON.stringify(INITIAL_INGREDIENTS);
            const localHasNoSaved = savedRecipes.length === 0;
            const localHasNoShopping = shoppingItems.length === 0;
            
            if (localIsEmpty && localHasNoSaved && localHasNoShopping) {
              setPantry(cloudPantry);
              setSavedRecipes(cloudRecipes);
              setShoppingItems(cloudItems);
              setLastSynced(new Date());
            } else {
              setPendingCloudData({
                pantry: cloudPantry,
                savedRecipes: cloudRecipes,
                shoppingItems: cloudItems
              });
              setShowSyncMergeModal(true);
            }
          } else {
            // Document doesn't exist, create it with local state
            setSyncing(true);
            try {
              await setDoc(syncDocRef, {
                pantry,
                savedRecipes,
                shoppingItems,
                updatedAt: serverTimestamp()
              });
              setLastSynced(new Date());
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, `users/${currentUser.uid}/private/sync`);
            } finally {
              setSyncing(false);
            }
          }
        } catch (error) {
          console.error("Cloud sync initialization error:", error);
        } finally {
          setAuthLoading(false);
        }
      } else {
        setAuthLoading(false);
        setLastSynced(null);
      }
    });

    return () => unsubscribe();
  }, []);

  // Sync state to local storage and auto-push to Cloud if logged in
  useEffect(() => {
    localStorage.setItem("ingredient-finder-pantry", JSON.stringify(pantry));
    if (auth.currentUser && !showSyncMergeModal && !authLoading) {
      syncStateToCloud(pantry, savedRecipes, shoppingItems);
    }
  }, [pantry, user, showSyncMergeModal, authLoading]);

  useEffect(() => {
    localStorage.setItem("ingredient-finder-recent-searches", JSON.stringify(recentSearches));
  }, [recentSearches]);

  useEffect(() => {
    localStorage.setItem("ingredient-finder-favorites", JSON.stringify(savedRecipes));
    if (auth.currentUser && !showSyncMergeModal && !authLoading) {
      syncStateToCloud(pantry, savedRecipes, shoppingItems);
    }
  }, [savedRecipes, user, showSyncMergeModal, authLoading]);

  useEffect(() => {
    localStorage.setItem("ingredient-finder-shopping", JSON.stringify(shoppingItems));
    if (auth.currentUser && !showSyncMergeModal && !authLoading) {
      syncStateToCloud(pantry, savedRecipes, shoppingItems);
    }
  }, [shoppingItems, user, showSyncMergeModal, authLoading]);

  useEffect(() => {
    localStorage.setItem("ingredient-finder-last-recipes", JSON.stringify(recipes));
  }, [recipes]);

  // Loading quotes cycle timer
  useEffect(() => {
    let interval: any;
    if (loading) {
      interval = setInterval(() => {
        setQuoteIndex((prev) => (prev + 1) % LOADING_QUOTES.length);
      }, 2500);
    }
    return () => clearInterval(interval);
  }, [loading]);

  // --- CLOUD SYNC ACTIONS ---
  const handleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error("Sign-in error:", err);
      setError(err?.message || "Cloud sign-in failed. Please try again.");
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err: any) {
      console.error("Sign-out error:", err);
    }
  };

  const handleMergeData = async (choice: "merge" | "cloud" | "local") => {
    if (!auth.currentUser || !pendingCloudData) return;
    
    let finalPantry = [...pantry];
    let finalSavedRecipes = [...savedRecipes];
    let finalShoppingItems = [...shoppingItems];
    
    if (choice === "merge") {
      // 1. Merge pantry ingredients uniquely (case-insensitively)
      const pantrySet = new Set(pantry.map(i => i.toLowerCase()));
      pendingCloudData.pantry.forEach(item => {
        if (!pantrySet.has(item.toLowerCase())) {
          finalPantry.push(item);
        }
      });
      
      // 2. Merge recipes by ID
      const savedRecipeIds = new Set(savedRecipes.map(r => r.id));
      pendingCloudData.savedRecipes.forEach(recipe => {
        if (!savedRecipeIds.has(recipe.id)) {
          finalSavedRecipes.push(recipe);
        }
      });
      
      // 3. Merge shopping items by name
      const existingItemNames = new Set(shoppingItems.map(item => item.name.toLowerCase()));
      pendingCloudData.shoppingItems.forEach(item => {
        if (!existingItemNames.has(item.name.toLowerCase())) {
          finalShoppingItems.push(item);
        }
      });
    } else if (choice === "cloud") {
      finalPantry = pendingCloudData.pantry;
      finalSavedRecipes = pendingCloudData.savedRecipes;
      finalShoppingItems = pendingCloudData.shoppingItems;
    }
    
    setPantry(finalPantry);
    setSavedRecipes(finalSavedRecipes);
    setShoppingItems(finalShoppingItems);
    
    setShowSyncMergeModal(false);
    setPendingCloudData(null);
    
    // Commit to cloud database
    setSyncing(true);
    try {
      const syncDocRef = doc(db, "users", auth.currentUser.uid, "private", "sync");
      await setDoc(syncDocRef, {
        pantry: finalPantry,
        savedRecipes: finalSavedRecipes,
        shoppingItems: finalShoppingItems,
        updatedAt: serverTimestamp()
      });
      setLastSynced(new Date());
    } catch (err) {
      console.error("Failed to save post-merge database state:", err);
    } finally {
      setSyncing(false);
    }
  };

  // --- PANTRY ACTIONS ---
  const handleAddIngredient = (name: string) => {
    setInputError(null);
    const trimmed = name.trim();
    if (!trimmed) return;

    if (pantry.length >= 25) {
      setInputError("Maximum limit of 25 ingredients reached. Please remove some before adding more.");
      return;
    }

    // Safety check for non-edible ingredients
    const safetyCheck = validateIngredient(trimmed);
    if (!safetyCheck.isValid) {
      setInputError(safetyCheck.error || "Unsafe ingredient blocked.");
      return;
    }
    
    // De-duplicate case-insensitively
    const exists = pantry.some((i) => i.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setInputError(`"${trimmed}" is already in your pantry.`);
      return;
    }

    setPantry((prev) => [...prev, trimmed]);
    setCustomInput("");
  };

  const handleRemoveIngredient = (indexToRemove: number) => {
    setInputError(null);
    setPantry((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleClearPantry = () => {
    setInputError(null);
    setPantry([]);
  };

  const handleResetToStaples = () => {
    setInputError(null);
    setPantry(INITIAL_INGREDIENTS);
  };

  // --- DISCOVER RECIPES ---
  const handleDiscoverRecipes = async () => {
    setInputError(null);
    let activePantry = [...pantry];

    // Automatically append any typed text in customInput to pantry if user forgot to click "+ Add"
    const trimmedInput = customInput.trim();
    if (trimmedInput) {
      const items = trimmedInput.split(",").map(i => i.trim()).filter(Boolean);
      const validItems: string[] = [];
      let foundUnsafe = false;
      let unsafeMsg = "";

      for (const item of items) {
        const safetyCheck = validateIngredient(item);
        if (!safetyCheck.isValid) {
          foundUnsafe = true;
          unsafeMsg = safetyCheck.error || `Unsafe item "${item}" was blocked.`;
          continue;
        }

        const exists = activePantry.some((p) => p.toLowerCase() === item.toLowerCase());
        if (!exists) {
          validItems.push(item);
        }
      }

      if (foundUnsafe) {
        setInputError(unsafeMsg);
        return;
      }

      if (validItems.length > 0) {
        if (activePantry.length + validItems.length > 25) {
          setInputError("Adding these would exceed the maximum limit of 25 ingredients.");
          return;
        }
        activePantry = [...activePantry, ...validItems];
        setPantry(activePantry);
      }
      setCustomInput("");
    }

    if (activePantry.length === 0) {
      setError("Your Pantry is currently empty. Please add at least 1 ingredient first.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // High-compatibility URL resolver:
      // Always use relative endpoints ("") in standard web browsers for maximum stability and zero domain/CORS issues.
      // Use the VITE_API_URL only when running in local mobile views (Capacitor native wrappers).
      const isCapacitor = !!(window as any).Capacitor || 
                          window.location.protocol.startsWith("capacitor") || 
                          window.location.protocol.startsWith("file") ||
                          // Local asset web views on mobile typically run on localhost, excluding dev servers at ports 3000/5173
                          window.location.hostname === "localhost" && !(window.location.port === "3000" || window.location.port === "5173");
      
      const apiBase = isCapacitor ? ((import.meta as any).env?.VITE_API_URL || "") : "";
      
      const response = await fetch(`${apiBase}/api/recipes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredients: activePantry,
          config,
        }),
      });

      let data: any = {};
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const textError = await response.text();
        if (!response.ok) {
          if (response.status === 429) {
            throw new Error("API Limit Reached (Error 429): The AI recipe generator is receiving too many questions or is out of temporary quota. Please wait about 30 seconds and click 'Discover' again.");
          }
          if (response.status === 503) {
            throw new Error("Service Temporarily Busy (Error 503): The server is congested or spinning up. Please wait 10 seconds and try again!");
          }
          throw new Error(textError.slice(0, 150) || `Server returned error status ${response.status}`);
        }
      }

      if (!response.ok) {
        throw new Error(data.error || `Server returned status ${response.status}`);
      }

      if (data.recipes && data.recipes.length > 0) {
        setRecipes(data.recipes);
        setActiveTab("recipes");

        // Save activePantry to recent searches
        setRecentSearches((prev) => {
          const filtered = prev.filter((searched) => {
            if (searched.length !== activePantry.length) return true;
            const sortedSearched = [...searched].sort();
            const sortedActive = [...activePantry].sort();
            return !sortedSearched.every((val, index) => val.toLowerCase() === sortedActive[index].toLowerCase());
          });
          return [activePantry, ...filtered].slice(0, 3);
        });
      } else {
        throw new Error("No recipes were returned. Try adding a broader set of ingredients!");
      }
    } catch (e: any) {
      console.error(e);
      setError(e.message || "Failed to craft recipe list from Gemini API.");
    } finally {
      setLoading(false);
    }
  };

  // --- FAVORITE / WORKBOOKS SAVED RECIPES ---
  const handleToggleSaveRecipe = (recipe: Recipe) => {
    const isSaved = savedRecipes.some((r) => r.id === recipe.id);
    if (isSaved) {
      setSavedRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    } else {
      setSavedRecipes((prev) => [...prev, recipe]);
    }
  };

  // --- SHOPPING LIST OPERATIONS ---
  const handleAddMissingItemsToShopping = (itemsList: string[], sourceRecipeName?: string) => {
    const newItems = itemsList.map((item) => ({
      id: Math.random().toString(36).substring(2, 9),
      name: item,
      isCompleted: false,
      recipeName: sourceRecipeName
    }));
    
    setShoppingItems((prev) => {
      // Avoid duplicate names only for ACTIVE (uncompleted) items.
      // If an item was previously marked as completed, the user is starting a new recipe and needs it again!
      const activeUncompletedNames = new Set(
        prev.filter((i) => !i.isCompleted).map((i) => i.name.toLowerCase())
      );
      const uniqueNewItems = newItems.filter((item) => !activeUncompletedNames.has(item.name.toLowerCase()));
      return [...prev, ...uniqueNewItems];
    });
  };

  const toggleShoppingItem = (id: string) => {
    setShoppingItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isCompleted: !item.isCompleted } : item
      )
    );
  };

  const removeShoppingItem = (id: string) => {
    setShoppingItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearShoppingList = () => {
    setShoppingItems([]);
  };

  const addManualShoppingItem = (name: string) => {
    const newItem: ShoppingItem = {
      id: Math.random().toString(36).substring(2, 9),
      name,
      isCompleted: false,
    };
    setShoppingItems((prev) => [...prev, newItem]);
  };

  // Filter staples for quick add
  const filteredStaples = POPULAR_STAPLES.filter((staple) => {
    const matchesSearch = staple.name.toLowerCase().includes(searchQuery.toLowerCase());
    const alreadyInPantry = pantry.some((p) => p.toLowerCase() === staple.name.toLowerCase());
    return matchesSearch && !alreadyInPantry;
  });

  return (
    <div id="app-root" className="min-h-screen bg-[#FDFBF7] text-stone-900 font-sans antialiased selection:bg-amber-100 selection:text-amber-900">
      
      {/* Visual background accents */}
      <div className="absolute top-0 left-0 right-0 h-[400px] bg-gradient-to-b from-[#FAF4EC] to-[#FDFBF7] -z-10" />

      {/* Primary Header Bar */}
      <header id="app-header" className="border-b border-stone-200 bg-white/70 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-600 rounded-xl flex items-center justify-center shadow-md shadow-amber-600/15 border border-amber-500/30">
              <ChefHat className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-stone-850">
                The Humble <span className="text-amber-600">Chef</span>
              </span>
              <p className="text-[10px] text-stone-500 font-medium">Turn what you have into delicious meals</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex bg-stone-100 p-1 rounded-xl border border-stone-200">
              <button
                onClick={() => setActiveTab("recipes")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === "recipes"
                    ? "bg-white text-stone-800 shadow-sm"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Recipe Finder
              </button>
              <button
                onClick={() => setActiveTab("saved")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === "saved"
                    ? "bg-white text-stone-800 shadow-sm"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Saved Book ({savedRecipes.length})
              </button>
            </div>

            {/* Cloud Sync Controller */}
            <div className="flex items-center gap-2 border-l border-stone-200 pl-3">
              {authLoading ? (
                <Loader2 className="w-4 h-4 text-stone-400 animate-spin" />
              ) : user ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="hidden sm:flex flex-col items-end">
                    <span className="text-[11px] font-bold text-stone-700 max-w-[120px] truncate">
                      {user.displayName || user.email}
                    </span>
                    <span className="text-[9px] text-[#2e7d32] font-semibold flex items-center gap-0.5">
                      {syncing ? (
                        <>
                          <RefreshCw className="w-2.5 h-2.5 animate-spin" strokeWidth={3} />
                          Saving...
                        </>
                      ) : (
                        <>
                          <span className="w-1 h-1 rounded-full bg-green-500" />
                          Synced
                        </>
                      )}
                    </span>
                  </div>
                  {user.photoURL ? (
                    <img
                      referrerPolicy="no-referrer"
                      src={user.photoURL}
                      alt="Profile"
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-stone-200 shadow-sm"
                    />
                  ) : (
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center text-xs font-bold">
                      {user.email?.[0].toUpperCase() || "U"}
                    </div>
                  )}
                  <button
                    onClick={handleSignOut}
                    className="text-stone-400 hover:text-stone-600 text-[10px] sm:text-[11px] font-medium px-1.5 py-1 rounded hover:bg-stone-50 cursor-pointer"
                    title="Sign Out"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleSignIn}
                  className="flex items-center gap-1.5 bg-[#FAF4EC] hover:bg-[#F2E8D9] border border-amber-200/50 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-amber-900 transition-all cursor-pointer shadow-sm hover:shadow-amber-100/50"
                >
                  <Cloud className="w-3.5 h-3.5 text-amber-700" />
                  <span className="hidden md:inline">Cloud Sync</span>
                  <span className="inline md:hidden">Sync</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Core Layout Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT PANEL: The Pantry Controller & Filters (4 Columns) */}
          <section id="pantry-panel" className="lg:col-span-4 space-y-6">

            {/* Cloud Sync Announcement & Promo */}
            {!user && (
              <div className="bg-gradient-to-br from-amber-50 to-orange-50/40 rounded-2xl border border-amber-250/50 p-5 space-y-3 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 p-1 transform translate-x-3 -translate-y-3 text-amber-200/35">
                  <Cloud className="w-24 h-24 rotate-12" />
                </div>
                <div className="flex items-start gap-3 relative z-10">
                  <div className="w-9 h-9 bg-amber-100 rounded-xl flex items-center justify-center border border-amber-200/30 flex-shrink-0">
                    <Cloud className="w-5 h-5 text-amber-700" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-amber-950">Access from Phone & PC</h3>
                    <p className="text-[11px] text-amber-800/80 leading-relaxed max-w-[240px]">
                      Your ingredients, favorite recipes, and shopping list sync automatically. Log in to sync this screen across PC and mobile!
                    </p>
                  </div>
                </div>
                <div className="pt-1 flex relative z-10">
                  <button
                    onClick={handleSignIn}
                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white rounded-xl py-2 px-3 text-xs font-bold transition-all shadow-sm shadow-amber-600/10 cursor-pointer text-center"
                  >
                    Enable Cloud Syncing
                  </button>
                </div>
              </div>
            )}
            
            {/* The Pantry List Card */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-stone-800 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    My Pantry Stock
                  </h2>
                  <p className="text-xs text-stone-500">List whatever ingredients are in your kitchen.</p>
                </div>
                
                {pantry.length > 0 && (
                  <button
                    onClick={handleClearPantry}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer flex items-center gap-1"
                    title="Remove all ingredients"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {/* Box Header Label & Max Counter (On top right side above the box to add ingredients) */}
              <div className="flex justify-between items-center text-xs pt-1">
                <span className="text-stone-500 font-semibold uppercase tracking-wider text-[10px]">Add Ingredients</span>
                <span className={`font-semibold px-2 py-0.5 rounded-full text-[11px] border transition-all ${
                  pantry.length >= 25 
                    ? "bg-rose-100 text-rose-700 border-rose-200 animate-pulse font-bold" 
                    : pantry.length >= 20 
                    ? "bg-amber-50 text-amber-800 border-amber-200" 
                    : "bg-stone-100 text-stone-500 border-stone-200"
                }`}>
                  Ingredients: <span className="font-bold">{pantry.length}</span> / 25
                </span>
              </div>

              {/* Quick ingredient add form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddIngredient(customInput);
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={customInput}
                    disabled={pantry.length >= 25}
                    onChange={(e) => {
                      setCustomInput(e.target.value);
                      if (inputError) setInputError(null);
                    }}
                    placeholder={pantry.length >= 25 ? "Pantry limit reached (25/25)" : "Type e.g., Broccoli, Steak"}
                    className={`w-full text-sm pl-3 pr-10 py-2.5 rounded-xl focus:outline-none transition-all font-medium ${
                      pantry.length >= 25 
                        ? "bg-stone-100 border border-stone-200 text-stone-400 cursor-not-allowed placeholder-stone-400" 
                        : "bg-stone-50 border border-stone-350 focus:bg-white focus:border-amber-600 text-stone-800"
                    }`}
                  />
                  {customInput.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomInput("");
                        setInputError(null);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-stone-400 hover:text-stone-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={!customInput.trim() || pantry.length >= 25}
                  className="px-4 bg-amber-600 text-white rounded-xl font-bold text-sm flex items-center gap-1 hover:bg-amber-700 disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed transition-all cursor-pointer shadow-md shadow-amber-600/5"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  Add
                </button>
              </form>

              {inputError && (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200/60 rounded-xl p-3 flex items-start gap-2 shadow-sm animate-pulse">
                  <span className="shrink-0 mt-0.5 text-rose-500">⚠</span>
                  <p className="font-semibold leading-relaxed">{inputError}</p>
                </div>
              )}

              {/* Tag display list */}
              <div>
                {pantry.length === 0 ? (
                  <div className="text-center py-8 bg-stone-50 rounded-xl border border-dashed border-stone-250 p-4 space-y-3">
                    <p className="text-xs text-stone-500 leading-normal">
                      No pantry items specified. Tap down below to populate common staples or click <strong>Reset</strong> to restore example ingredients.
                    </p>
                    <button
                      onClick={handleResetToStaples}
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[11px] rounded-lg border border-amber-200 cursor-pointer inline-flex items-center gap-1 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Load Preset Pantry
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto pr-1">
                      {pantry.map((food, idx) => (
                        <div
                          key={`pantry-item-${idx}`}
                          className="group border border-emerald-250 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-900 rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                        >
                          <span>{food}</span>
                          <button
                            onClick={() => handleRemoveIngredient(idx)}
                            className="p-0.5 rounded-full hover:bg-emerald-100 text-emerald-600 hover:text-emerald-800 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500 bg-stone-50 p-2 rounded-lg border border-stone-200/50">
                      <span>🎒 {pantry.length} item{pantry.length === 1 ? "" : "s"} ready to search</span>
                      <button
                        onClick={handleResetToStaples}
                        className="font-bold text-amber-700 hover:underline cursor-pointer flex items-center gap-0.5"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset default
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Searches / Pantries */}
            {recentSearches.length > 0 && (
              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                  <h3 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
                    <History className="w-4 h-4 text-amber-600" />
                    Recent Pantries
                  </h3>
                  <button
                    onClick={() => {
                      if (window.confirm("Are you sure you want to clear your pantry search history?")) {
                        setRecentSearches([]);
                      }
                    }}
                    className="text-[10px] font-semibold text-stone-400 hover:text-rose-600 cursor-pointer transition-colors"
                  >
                    Clear History
                  </button>
                </div>
                <div className="space-y-2.5">
                  {recentSearches.map((search, idx) => (
                    <button
                      key={`recent-search-${idx}`}
                      onClick={() => setPantry(search)}
                      className="w-full text-left p-3.5 bg-stone-50/50 hover:bg-amber-50/50 rounded-xl border border-stone-200 hover:border-amber-200 cursor-pointer transition-all group flex flex-col gap-2.5"
                      title="Load this pantry list in one click"
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {search.slice(0, 4).map((ing, iIdx) => (
                          <span
                            key={iIdx}
                            className="text-[10px] bg-white border border-stone-200 text-stone-700 font-semibold px-2 py-0.5 rounded-lg"
                          >
                            {ing}
                          </span>
                        ))}
                        {search.length > 4 && (
                          <span className="text-[10px] text-stone-400 font-bold self-center px-0.5">
                            +{search.length - 4} more
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-stone-400 group-hover:text-amber-700 font-bold flex items-center justify-end gap-1 w-full border-t border-stone-100/50 pt-2">
                        <span>Load this stock</span>
                        <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 text-stone-400 group-hover:text-amber-700" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Popular Staples Assistant Drawer */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
                  <PlusCircle className="w-4 h-4 text-emerald-600" />
                  Quick Addition Staples
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">Click any common item to append to your stock list.</p>
              </div>

              {/* Staple search bar */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter popular items..."
                  className="w-full text-xs pl-8.5 pr-3 py-2 bg-stone-50 border border-stone-300 rounded-lg focus:outline-none focus:bg-white text-stone-800"
                />
              </div>

              {/* Scrollable staples categorizer container */}
              <div className="max-h-[300px] overflow-y-auto pr-1 space-y-4">
                {filteredStaples.length === 0 ? (
                  <p className="text-[11px] text-stone-400 italic text-center py-4">No matching stock staples.</p>
                ) : (
                  <div>
                    {/* Unique Categories present */}
                    {["Produce", "Protein", "Grains & Pantry", "Dairy", "Seasoning"].map((cat) => {
                      const itemsInCat = filteredStaples.filter((i) => i.category === cat);
                      if (itemsInCat.length === 0) return null;
                      return (
                        <div key={cat} className="mb-3">
                          <h4 className="text-[10px] font-bold tracking-wider uppercase text-stone-400 mb-1.5 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 bg-stone-300 rounded-full" />
                            {cat}
                          </h4>
                          <div className="flex flex-wrap gap-1.5">
                            {itemsInCat.map((staple) => (
                              <button
                                key={staple.name}
                                onClick={() => handleAddIngredient(staple.name)}
                                className="text-xs py-1 px-2.5 rounded-lg border border-stone-250 bg-stone-50 text-stone-700 hover:bg-amber-50 hover:border-amber-300 cursor-pointer transition-all flex items-center gap-1 text-[11px]"
                              >
                                <Plus className="w-3 h-3 text-stone-400" />
                                {staple.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Meal search configurations (Diet/Meal Types) */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 space-y-5">
              <h3 className="text-sm font-bold text-stone-800 flex items-center gap-1.5 pb-2 border-b border-stone-100">
                <Filter className="w-4 h-4 text-stone-500" />
                Diet & Meal Settings
              </h3>

              <div className="space-y-4 text-xs font-medium text-stone-700">
                {/* Diet */}
                <div>
                  <label className="block text-stone-500 mb-1.5 font-bold uppercase tracking-wider text-[10px]">Diet Category</label>
                  <select
                    value={config.diet}
                    onChange={(e) => setConfig({ ...config, diet: e.target.value })}
                    className="w-full border border-stone-305 bg-stone-50 p-2.5 rounded-xl text-stone-800 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                  >
                    <option value="any">Any Diet</option>
                    <option value="Vegetarian">Vegetarian</option>
                    <option value="Vegan">Vegan</option>
                    <option value="Ketogenic">Keto</option>
                    <option value="Gluten-Free">Gluten-Free</option>
                    <option value="Low-Carb">Low-Carb</option>
                  </select>
                </div>

                {/* Meal Type */}
                <div>
                  <label className="block text-stone-500 mb-1.5 font-bold uppercase tracking-wider text-[10px]">Meal Plan</label>
                  <select
                    value={config.mealType}
                    onChange={(e) => setConfig({ ...config, mealType: e.target.value })}
                    className="w-full border border-stone-305 bg-stone-50 p-2.5 rounded-xl text-stone-800 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                  >
                    <option value="any">Any Meal Type</option>
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Dinner">Dinner</option>
                    <option value="Snack or Appetizer">Snacks & Appetizers</option>
                    <option value="Dessert">Dessert</option>
                  </select>
                </div>

                {/* Cuisine Style */}
                <div>
                  <label className="block text-stone-500 mb-1.5 font-bold uppercase tracking-wider text-[10px]">Cuisine Preference</label>
                  <select
                    value={config.cuisine}
                    onChange={(e) => setConfig({ ...config, cuisine: e.target.value })}
                    className="w-full border border-stone-305 bg-stone-50 p-2.5 rounded-xl text-stone-800 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                  >
                    <option value="any">Any Cuisine Style</option>
                    <option value="Italian">Italian</option>
                    <option value="Mexican">Mexican</option>
                    <option value="Asian">Asian (Thai/Japanese etc)</option>
                    <option value="Mediterranean">Mediterranean</option>
                    <option value="Indian">Indian</option>
                    <option value="American">American</option>
                    <option value="Cajun">Cajun</option>
                  </select>
                </div>

                {/* Maximum Time */}
                <div>
                  <label className="block text-stone-500 mb-1.5 font-bold uppercase tracking-wider text-[10px]">Prep+Cook Time Limit</label>
                  <select
                    value={config.maxTime}
                    onChange={(e) => setConfig({ ...config, maxTime: e.target.value })}
                    className="w-full border border-stone-305 bg-stone-50 p-2.5 rounded-xl text-stone-800 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                  >
                    <option value="any">No Time Limits</option>
                    <option value="Under 20 mins">Fast (Under 20 Mins)</option>
                    <option value="Under 40 mins">Moderate (Under 40 Mins)</option>
                    <option value="Under 60 mins">Feasible (Under 60 Mins)</option>
                  </select>
                </div>

                {/* Recipe Count Selector */}
                <div>
                  <label className="block text-stone-500 mb-1.5 font-bold uppercase tracking-wider text-[10px]">Number of Recipes</label>
                  <select
                    value={config.recipeCount || 3}
                    onChange={(e) => setConfig({ ...config, recipeCount: Number(e.target.value) })}
                    className="w-full border border-stone-305 bg-stone-50 p-2.5 rounded-xl text-stone-800 text-xs focus:outline-none focus:border-amber-600 focus:bg-white font-semibold"
                  >
                    <option value={1}>1 Recipe</option>
                    <option value={2}>2 Recipes</option>
                    <option value={3}>3 Recipes (Default)</option>
                    <option value={4}>4 Recipes</option>
                    <option value={5}>5 Recipes</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Prompt Call action button */}
            <button
              onClick={handleDiscoverRecipes}
              disabled={loading || pantry.length === 0}
              className="w-full py-4 px-6 bg-stone-800 hover:bg-stone-900 font-extrabold text-sm text-white rounded-2xl shadow-lg shadow-stone-900/10 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed group active:scale-[0.98]"
            >
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
              <span>{loading ? "Whipping up recipes..." : "Discover Personalized Recipes"}</span>
              <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-1" />
            </button>
          </section>

          {/* MAIN COLUMN: recipes list / shopping panel (8 Columns) */}
          <section id="main-workbench" className="lg:col-span-8 space-y-6">
            
            {/* Shopping List Integration (always visible at top of recipes list) */}
            <ShoppingListPanel
              items={shoppingItems}
              onToggleItem={toggleShoppingItem}
              onRemoveItem={removeShoppingItem}
              onClearAll={clearShoppingList}
              onAddItem={addManualShoppingItem}
            />
              
              {/* Warnings and errors info strip */}
              {error && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3">
                  <HelpCircle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                  <div>
                    <h4 className="font-bold text-rose-800 text-sm">Actionable Error Block</h4>
                    <p className="text-xs text-rose-700 leading-normal mt-0.5">{error}</p>
                  </div>
                </div>
              )}

              {/* Recipes Tab layout */}
              {activeTab === "recipes" ? (
                <div className="space-y-6">
                  {/* Title and stats bar */}
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xl font-bold text-stone-850">
                        {recipes.length > 0 ? "Chef's Curated Matches" : "Discover New Flavors"}
                      </h2>
                      <p className="text-xs text-stone-500">
                        {recipes.length > 0 
                          ? `Delicious culinary maps matching ${pantry.length} pantry ingredients.` 
                          : "Populate your Pantry Stock on the left side, then click Discover!"}
                      </p>
                    </div>

                    {recipes.length > 0 && (
                      <span className="text-xs font-semibold text-stone-500 bg-stone-100 border border-stone-200 px-3 py-1 rounded-full">
                        {recipes.length} suggestions
                      </span>
                    )}
                  </div>

                  {/* Loading overlay / skeleton state */}
                  {loading ? (
                    <div className="bg-white border border-stone-200 rounded-3xl p-10 md:p-16 text-center space-y-6 flex flex-col items-center justify-center shadow-sm">
                      <div className="relative">
                        <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center animate-bounce">
                          <ChefHat className="w-10 h-10 text-amber-600" />
                        </div>
                        <span className="absolute -top-1 -right-1 flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                        </span>
                      </div>
                      <div className="space-y-2">
                        <h3 className="font-bold text-lg text-stone-800">Generating Cozy Suggestions</h3>
                        <p className="text-sm text-stone-600 font-medium max-w-sm mx-auto italic">
                          " {LOADING_QUOTES[quoteIndex]} "
                        </p>
                        <p className="text-[11px] text-stone-400 max-w-md mx-auto pt-2">
                          Gemini is analyzing the flavor chemistry of your {pantry.length} ingredients to build highly realistic recipes complete with preparation steps and precise ingredient lists.
                        </p>
                      </div>

                      {/* Mock loading skeletons */}
                      <div className="w-full space-y-3 pt-6 max-w-lg">
                        <div className="h-5 bg-stone-100 rounded-full w-3/4 mx-auto animate-pulse" />
                        <div className="h-4 bg-stone-100 rounded-full w-5/6 mx-auto animate-pulse" />
                        <div className="h-4 bg-stone-100/60 rounded-full w-2/3 mx-auto animate-pulse" />
                      </div>
                    </div>
                  ) : recipes.length === 0 ? (
                    /* Dashboard placeholder when there are no items generated yet */
                    <div className="bg-white border border-stone-200 rounded-3xl p-8 md:p-12 text-center space-y-6 shadow-sm">
                      <div className="max-w-md mx-auto space-y-4">
                        <div className="w-14 h-14 bg-stone-50 border border-stone-200 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                          <ChefHat className="w-7 h-7 text-stone-400" />
                        </div>
                        <h3 className="text-lg font-bold text-stone-850">Ready to start cooking?</h3>
                        <p className="text-xs text-stone-500 leading-relaxed">
                          Enter the raw ingredients you possess in your fridge or larder in the <strong>My Pantry Stock</strong> panel, customize your nutritional preferences, and receive gourmet suggestions designed on the fly.
                        </p>
                      </div>

                      {/* Sample Preset buttons */}
                      <div className="max-w-lg mx-auto bg-stone-50 p-4 rounded-2xl border border-stone-200/60 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Try a classic kitchen assortment
                        </h4>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            onClick={() => {
                              setPantry(["Eggs", "Cheese", "Garlic", "Spinach", "Butter"]);
                              setConfig({
                                diet: "Vegetarian",
                                mealType: "Breakfast",
                                cuisine: "Italian",
                                maxTime: "any",
                                recipeCount: config.recipeCount || 3
                              });
                            }}
                            className="text-xs bg-white border border-stone-255 px-3 py-1.5 rounded-lg hover:border-amber-400 text-stone-700 cursor-pointer font-medium"
                          >
                            🍳 Florentine Scramble (Eggs, Cheese, Spinach)
                          </button>
                          <button
                            onClick={() => {
                              setPantry(["Chicken", "Onion", "Tomato", "Rice", "Cumin", "Garlic", "Olive Oil"]);
                              setConfig({
                                diet: "any",
                                mealType: "Dinner",
                                cuisine: "Mexican",
                                maxTime: "any",
                                recipeCount: config.recipeCount || 3
                              });
                            }}
                            className="text-xs bg-white border border-stone-255 px-3 py-1.5 rounded-lg hover:border-amber-400 text-stone-700 cursor-pointer font-medium"
                          >
                            🍛 Savory Roast Chicken Rice (Chicken, Rice, Onion)
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* The actual list of generated recipes */
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {recipes.map((recipe) => {
                        const isSaved = savedRecipes.some((r) => r.id === recipe.id);
                        return (
                          <div
                            key={recipe.id}
                            className="group bg-white border border-stone-200 hover:border-amber-250 hover:shadow-md rounded-2xl overflow-hidden transition-all flex flex-col"
                          >
                            {/* Card Header styling */}
                            <div className="p-5 border-b border-stone-100 flex-1 space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[10px] font-bold tracking-wider uppercase text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/50">
                                  {recipe.cuisine} • {recipe.difficulty}
                                </span>
                                
                                <button
                                  onClick={() => handleToggleSaveRecipe(recipe)}
                                  className={`p-1.5 rounded-full transition-all cursor-pointer ${
                                    isSaved 
                                      ? "text-rose-600 bg-rose-50" 
                                      : "text-stone-400 hover:text-rose-600 hover:bg-stone-50"
                                  }`}
                                  title={isSaved ? "Remove from Saved Favorites" : "Save to Favorites"}
                                >
                                  <Heart className="w-4 h-4" fill={isSaved ? "currentColor" : "none"} />
                                </button>
                              </div>

                              <div className="space-y-1">
                                <h3 className="font-extrabold text-base text-stone-800 leading-tight group-hover:text-amber-700 transition-colors">
                                  {recipe.name}
                                </h3>
                                <p className="text-xs text-stone-500 leading-relaxed line-clamp-2">
                                  {recipe.description}
                                </p>
                              </div>

                              {/* Ingredient Match indicators */}
                              <div className="text-[11px] space-y-1.5 pt-1.5">
                                <div className="flex items-center gap-1.5 text-stone-600">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                  <span className="line-clamp-1">
                                    Uses: <strong>{recipe.usedIngredients.join(", ")}</strong>
                                  </span>
                                </div>
                                {recipe.missingIngredients.length > 0 ? (
                                  <div className="flex items-center gap-1.5 text-stone-500">
                                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                                    <span className="line-clamp-1">
                                      Needs extra: <strong>{recipe.missingIngredients.join(", ")}</strong>
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5 text-emerald-600 font-medium">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-ping" />
                                    <span>🎉 Exact pantry match!</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Card Footer controls */}
                            <div className="px-5 py-4 bg-stone-50 border-t border-stone-100 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-3 font-semibold text-stone-500">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-stone-400" />
                                  {parseInt(recipe.prepTime) + parseInt(recipe.cookTime) || 30} mins
                                </span>
                                <span className="flex items-center gap-1">
                                  <Activity className="w-3.5 h-3.5 text-stone-400" />
                                  {recipe.nutritionalEstimate.calories} kcal
                                </span>
                              </div>

                              <button
                                onClick={() => setActiveDetailRecipe(recipe)}
                                className="px-3.5 py-1.5 bg-white border border-stone-300 hover:border-amber-600 hover:text-amber-800 rounded-lg text-xs font-bold text-stone-700 cursor-pointer shadow-sm transition-all"
                              >
                                View Recipe
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Saved / Favorite recipes book */
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xl font-bold text-stone-850">Your Saved Recipes Box</h2>
                      <p className="text-xs text-stone-500">All bookmarked dishes for quick kitchen access.</p>
                    </div>
                    <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
                      {savedRecipes.length} bookmark{savedRecipes.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {savedRecipes.length === 0 ? (
                    <div className="bg-white border border-stone-200 rounded-3xl p-12 text-center space-y-4 shadow-sm">
                      <div className="w-12 h-12 bg-stone-50 border border-stone-200 rounded-2xl flex items-center justify-center mx-auto">
                        <Bookmark className="w-6 h-6 text-stone-400" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-bold text-stone-800 text-sm">No saved recipes yet</h3>
                        <p className="text-xs text-stone-505 leading-relaxed max-w-sm mx-auto">
                          Click the heart button on generated recipes to save them here. Saved recipes will remain stored on this browser screen even across refreshes.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {savedRecipes.map((recipe) => (
                        <div
                          key={recipe.id}
                          className="bg-white border border-stone-200 hover:border-amber-200 hover:shadow-sm rounded-2xl overflow-hidden transition-all flex flex-col"
                        >
                          <div className="p-5 border-b border-stone-100 flex-1 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] font-bold tracking-wider uppercase text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/50">
                                {recipe.cuisine} • {recipe.difficulty}
                              </span>

                              <button
                                onClick={() => handleToggleSaveRecipe(recipe)}
                                className="p-1.5 rounded-full text-rose-600 bg-rose-50 cursor-pointer"
                                title="Remove from favorites"
                              >
                                <Heart className="w-4 h-4 animate-pulse" fill="currentColor" />
                              </button>
                            </div>

                            <div className="space-y-1">
                              <h3 className="font-extrabold text-base text-stone-800 leading-tight">
                                {recipe.name}
                              </h3>
                              <p className="text-xs text-stone-500 leading-relaxed line-clamp-2">
                                {recipe.description}
                              </p>
                            </div>
                          </div>

                          <div className="px-5 py-4 bg-stone-50 border-t border-stone-100 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-3 font-semibold text-stone-500">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-stone-400" />
                                {recipe.prepTime}
                              </span>
                              <span className="flex items-center gap-1">
                                <Activity className="w-3.5 h-3.5 text-stone-500" />
                                {recipe.nutritionalEstimate.calories} kcal
                              </span>
                            </div>

                            <button
                              onClick={() => setActiveDetailRecipe(recipe)}
                              className="px-3.5 py-1.5 bg-white border border-stone-300 hover:border-amber-600 hover:text-amber-800 rounded-lg text-xs font-bold text-stone-700 cursor-pointer transition-all"
                            >
                              Ready to Cook
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

          </section>
        </div>
      </main>

      {/* DETAILED RECIPE DISPLAY OVERLAY */}
      <AnimatePresence>
        {activeDetailRecipe && (
          <RecipeDetail
            recipe={activeDetailRecipe}
            onClose={() => setActiveDetailRecipe(null)}
            isSaved={savedRecipes.some((r) => r.id === activeDetailRecipe.id)}
            onToggleSave={() => handleToggleSaveRecipe(activeDetailRecipe)}
            onAddMissingToShopping={(missingItems) => handleAddMissingItemsToShopping(missingItems, activeDetailRecipe.name)}
            usersIngredients={pantry}
          />
        )}
      </AnimatePresence>

      {/* CLOUD DATA MERGE MODAL OVERLAY */}
      <AnimatePresence>
        {showSyncMergeModal && pendingCloudData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl border border-stone-200 shadow-2xl p-6 max-w-md w-full space-y-6"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600 flex-shrink-0 border border-amber-200/30">
                  <Cloud className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-stone-900">Cloud Account Linked</h3>
                  <p className="text-xs text-stone-500 mt-1">
                    We found recipe and pantry data synced for your account <strong>{user?.email}</strong>. Choose how you would like to proceed:
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <button
                  onClick={() => handleMergeData("merge")}
                  className="w-full text-left p-3.5 rounded-2xl border border-amber-250 bg-amber-50/40 hover:bg-amber-50/80 transition-all group cursor-pointer"
                >
                  <p className="text-xs font-bold text-amber-955 group-hover:text-amber-900">Merge Both (Recommended)</p>
                  <p className="text-[10px] text-amber-850/80 mt-1">
                    Combines cloud pantry & bookmarks with items currently on your screen. You won't lose any data.
                  </p>
                </button>

                <button
                  onClick={() => handleMergeData("cloud")}
                  className="w-full text-left p-3.5 rounded-2xl border border-stone-200 hover:bg-stone-50 transition-all group cursor-pointer"
                >
                  <p className="text-xs font-bold text-stone-800">Use Cloud Data</p>
                  <p className="text-[10px] text-stone-500 mt-1">
                    Restores your online items to this screen, replacing the current session.
                  </p>
                </button>

                <button
                  onClick={() => handleMergeData("local")}
                  className="w-full text-left p-3.5 rounded-2xl border border-stone-200 hover:bg-stone-50 transition-all group cursor-pointer"
                >
                  <p className="text-xs font-bold text-stone-800">Overwrite Cloud with This Screen</p>
                  <p className="text-[10px] text-stone-500 mt-1">
                    Saves current screen items to your profile, overwriting prior database records.
                  </p>
                </button>
              </div>

              <div className="flex justify-between items-center pt-2">
                <button
                  onClick={async () => {
                    await signOut(auth);
                    setShowSyncMergeModal(false);
                  }}
                  className="text-stone-400 hover:text-stone-600 text-xs font-semibold cursor-pointer"
                >
                  Cancel & Log Out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop Humble Footer */}
      <footer className="border-t border-stone-200 bg-stone-50 py-8 text-center text-xs text-stone-500 mt-20">
        <p>© 2026 The Humble Chef. Built securely in your environment using server-side Gemini API models.</p>
        <p className="mt-1">
          {user ? `Cloud synchronization is active for ${user.email}.` : "Persisted securely to your local device sandbox filesystem via Web Storage APIs."}
        </p>
      </footer>
    </div>
  );
}
