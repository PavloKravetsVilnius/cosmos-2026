const FAVORITES_KEY = "cosmos-favorites-v1";
const THEME_KEY = "cosmos-theme-v1";

export const state = {
  apodItems: [],
  explorerItems: [],
  favoriteItems: [],
  itemCache: new Map(),
  currentPage: 1,
  totalHits: 0,
  currentQuery: "",
  isSearching: false,
  selectedItem: null,
  activeView: "today"
};

export function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    state.favoriteItems = Array.isArray(saved) ? saved.filter(item => item && item.id && (item.imageUrl || item.mediaType === "video")) : [];
  } catch (error) {
    console.warn("Could not read the saved collection:", error);
    state.favoriteItems = [];
  }
  return state.favoriteItems;
}

export function saveFavorites() {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(state.favoriteItems));
    return true;
  } catch (error) {
    console.warn("Could not save the collection:", error);
    return false;
  }
}

export function isFavorite(id) {
  return state.favoriteItems.some(item => item.id === id);
}

export function toggleFavorite(item) {
  if (!item?.id || (!item.imageUrl && item.mediaType !== "video")) return false;
  const existingIndex = state.favoriteItems.findIndex(saved => saved.id === item.id);
  if (existingIndex >= 0) {
    state.favoriteItems.splice(existingIndex, 1);
    saveFavorites();
    return false;
  }
  state.favoriteItems.unshift({ ...item });
  // Keep the browser's local collection reasonably small.
  state.favoriteItems = state.favoriteItems.slice(0, 100);
  saveFavorites();
  return true;
}

export function removeAllFavorites() {
  state.favoriteItems = [];
  saveFavorites();
}

const AVAILABLE_THEMES = new Set([
  "dark",
  "light",
  "summer",
  "autumn",
  "winter",
  "spring",
  "halloween",
  "christmas"
]);

export function loadTheme() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    return AVAILABLE_THEMES.has(savedTheme) ? savedTheme : "dark";
  } catch {
    return "dark";
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (error) {
    console.warn("Could not save theme preference:", error);
  }
}

export function cacheItems(items = []) {
  items.forEach(item => {
    if (item?.id) state.itemCache.set(item.id, item);
  });
}
