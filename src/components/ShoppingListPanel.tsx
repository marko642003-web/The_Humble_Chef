import React, { useState } from "react";
import { 
  Plus, 
  Trash2, 
  CheckCircle, 
  Circle, 
  ShoppingCart,
  Check,
  RotateCcw,
  ExternalLink,
  Store
} from "lucide-react";

interface ShoppingItem {
  id: string;
  name: string;
  isCompleted: boolean;
  recipeName?: string;
}

interface ShoppingListPanelProps {
  items: ShoppingItem[];
  onToggleItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onAddItem: (name: string) => void;
}

export default function ShoppingListPanel({
  items,
  onToggleItem,
  onRemoveItem,
  onClearAll,
  onAddItem,
}: ShoppingListPanelProps) {
  const [newValue, setNewValue] = useState("");
  const [selectedStore, setSelectedStore] = useState<"instacart" | "walmart" | "kroger" | "target">("instacart");
  const [activeItemMenu, setActiveItemMenu] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    onAddItem(newValue.trim());
    setNewValue("");
  };

  const getStoreSearchUrl = (store: string, query: string) => {
    const cleanQuery = query.replace(/^\d+x?\s+/, '').replace(/\(.*\)/, '').trim();
    const encoded = encodeURIComponent(cleanQuery);
    switch (store) {
      case "instacart":
        return `https://www.instacart.com/store/s?k=${encoded}`;
      case "walmart":
        return `https://www.walmart.com/search?q=${encoded}`;
      case "kroger":
        return `https://www.kroger.com/search?query=${encoded}`;
      case "target":
        return `https://www.target.com/s?searchTerm=${encoded}`;
      default:
        return `https://www.instacart.com/store/s?k=${encoded}`;
    }
  };

  const handleLaunchStore = (itemName: string) => {
    const url = getStoreSearchUrl(selectedStore, itemName);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const completedCount = items.filter((i) => i.isCompleted).length;

  return (
    <div className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden flex flex-col h-full">
      {/* Header */}
      <div className="p-4 bg-stone-50 border-b border-stone-100 flex items-center justify-between">
        <h3 className="font-bold text-stone-800 flex items-center gap-2">
          <ShoppingCart className="w-5 h-5 text-amber-600" />
          Shopping List
          {items.length > 0 && (
            <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-semibold">
              {completedCount}/{items.length}
            </span>
          )}
        </h3>

        {items.length > 0 && (
          <button
            onClick={onClearAll}
            className="text-xs text-rose-600 hover:text-rose-700 font-medium flex items-center gap-1 cursor-pointer transition-colors"
            title="Wipe whole list"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Close list
          </button>
        )}
      </div>

      {/* Manual Input form */}
      <form onSubmit={handleSubmit} className="p-3 border-b border-stone-100 bg-stone-50/50 flex gap-2">
        <input
          type="text"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          placeholder="Add manual item (e.g. Olive oil)"
          className="flex-1 text-xs px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-amber-500 text-stone-800"
        />
        <button
          type="submit"
          className="p-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg cursor-pointer transition-colors"
          title="Add Custom Item"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* Store Deep Link Assistant Bar */}
      {items.length > 0 && (
        <div className="p-3 border-b border-stone-100 bg-amber-50/30 flex items-center justify-between gap-3 text-xs">
          <span className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
            <Store className="w-3.5 h-3.5 text-amber-600" /> Target Store:
          </span>
          <select
            value={selectedStore}
            onChange={(e) => setSelectedStore(e.target.value as any)}
            className="text-[11px] bg-white border border-stone-300 rounded px-2 py-1 text-stone-700 focus:outline-none"
          >
            <option value="instacart">Instacart</option>
            <option value="walmart">Walmart</option>
            <option value="kroger">Kroger</option>
            <option value="target">Target</option>
          </select>
        </div>
      )}

      {/* List Area */}
      <div className="flex-1 overflow-y-auto p-4">
        {items.length === 0 ? (
          <div className="text-center py-8 px-4 space-y-2">
            <div className="inline-flex p-3 bg-stone-50 rounded-full border border-stone-200">
              <ShoppingCart className="w-6 h-6 text-stone-400" />
            </div>
            <p className="text-sm font-semibold text-stone-700">Empty Shopping List</p>
            <p className="text-xs text-stone-500 leading-relaxed max-w-xs mx-auto">
              Any ingredients missing from generated recipes will appear here when you click "Save Missing" inside the recipe view.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.id}
                className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                  item.isCompleted
                    ? "bg-stone-50 text-stone-400 border-stone-250/20"
                    : "bg-white text-stone-800 border-stone-200 hover:border-stone-300 shadow-sm"
                }`}
              >
                <button
                  onClick={() => onToggleItem(item.id)}
                  className="flex items-start gap-2.5 text-left flex-1 cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0">
                    {item.isCompleted ? (
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Circle className="w-4 h-4 text-stone-400 hover:text-amber-600 transition-colors" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-medium leading-normal ${item.isCompleted ? "line-through" : ""}`}>
                      {item.name}
                    </p>
                    {item.recipeName && (
                      <span className="text-[10px] text-stone-400 truncate block mt-0.5">
                        For: {item.recipeName}
                      </span>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0 ml-2">
                  {!item.isCompleted && (
                    <button
                      onClick={() => handleLaunchStore(item.name)}
                      className="p-1 px-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 flex items-center gap-0.5 transition-colors cursor-pointer"
                      title={`Find '${item.name}' on ${selectedStore}`}
                    >
                      <span>Find</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    onClick={() => onRemoveItem(item.id)}
                    className="p-1 text-stone-400 hover:text-rose-600 hover:bg-stone-50 rounded transition-all cursor-pointer"
                    title="Remove from list"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Helpful Hint Footer */}
      {items.length > 0 && (
        <div className="p-3.5 bg-amber-50/50 border-t border-stone-100 text-[11px] text-stone-600 leading-normal">
          💡 Select a store above and click <strong>"Find"</strong> to instantly deep-link pre-loaded searches to your local store.
        </div>
      )}
    </div>
  );
}
