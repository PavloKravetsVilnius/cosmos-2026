import { searchNasaImages } from "../api.js";
import { renderGallery } from "./gallery.js";
import { state, cacheItems } from "../state.js";
import { showToast, validateSearchQuery } from "../utils.js";

const form = document.querySelector("#search-form");
const queryInput = document.querySelector("#search-input");
const categoryInput = document.querySelector("#object-category");
const yearInput = document.querySelector("#year-filter");
const mediaTypeInput = document.querySelector("#media-type");
const queryError = document.querySelector("#search-error");
const resultsContainer = document.querySelector("#explorer-results");
const resultsHeading = document.querySelector("#results-heading");
const resultsSummary = document.querySelector("#results-summary");
const loadMoreButton = document.querySelector("#load-more");
const appStatus = document.querySelector("#app-status");

let activeController = null;
let searchSequence = 0;

function setResultsMessage(title, summary) {
  if (resultsHeading) resultsHeading.textContent = title;
  if (resultsSummary) resultsSummary.textContent = summary;
}

function setQueryError(message = "") {
  if (queryInput) queryInput.setCustomValidity(message);
  if (queryError) {
    queryError.textContent = message;
    queryError.hidden = !message;
  }
}

function setLoading(loading) {
  state.isSearching = loading;
  if (resultsContainer) resultsContainer.setAttribute("aria-busy", String(loading));
  if (loadMoreButton) {
    loadMoreButton.disabled = loading;
    loadMoreButton.textContent = loading ? "Loading…" : "Load more results ↓";
  }
  if (appStatus) appStatus.textContent = loading ? "Searching NASA's image and video archive…" : "";
}

function validateForm() {
  const query = queryInput?.value.trim() || "";
  const category = categoryInput?.value || "";
  const yearStart = yearInput?.value || "";
  const mediaType = mediaTypeInput?.value || "all";

  if (!query && !category && !yearStart && mediaType === "all") {
    setQueryError("Enter a keyword or choose an object type before searching.");
    queryInput?.reportValidity();
    queryInput?.focus();
    return false;
  }

  if (query) {
    const validation = validateSearchQuery(query);
    if (!validation.valid) {
      setQueryError(validation.message);
      queryInput?.reportValidity();
      queryInput?.focus();
      return false;
    }
  }

  setQueryError("");
  return true;
}

export async function runSearch({ append = false, query = queryInput?.value || "" } = {}) {
  const trimmedQuery = query.trim();
  const category = categoryInput?.value || "";
  const yearStart = yearInput?.value || "";
  const mediaType = mediaTypeInput?.value || "all";

  if (!append && !validateForm()) return;
  if (append && state.isSearching) return;

  // Cancel an older query so a slow response cannot overwrite newer results.
  if (!append) {
    activeController?.abort();
    state.currentPage = 1;
    state.explorerItems = [];
    state.currentQuery = trimmedQuery;
  }

  const controller = new AbortController();
  activeController = controller;
  const requestId = ++searchSequence;
  const requestedPage = append ? state.currentPage + 1 : 1;

  setLoading(true);
  if (!append) {
    setResultsMessage("Searching the archive…", "Fetching matching pictures and videos from NASA.");
    resultsContainer?.replaceChildren();
  }

  try {
    const result = await searchNasaImages({
      query: trimmedQuery,
      category,
      yearStart,
      mediaType,
      page: requestedPage,
      signal: controller.signal
    });

    if (requestId !== searchSequence) return;

    state.currentPage = requestedPage;
    state.explorerItems = append ? [...state.explorerItems, ...result.items] : result.items;
    state.totalHits = result.totalHits;
    cacheItems(result.items);
    renderGallery(resultsContainer, state.explorerItems, "Try a broader keyword or choose a different media type.");
    setResultsMessage(
      result.totalHits ? `${result.totalHits.toLocaleString()} matching items` : "No matching items",
      result.totalHits
        ? `Showing ${state.explorerItems.length} of ${result.totalHits.toLocaleString()} results. Images and videos are labelled in the gallery.`
        : "Try a broader keyword, such as galaxy, Mars, Saturn, or telescope."
    );
    if (loadMoreButton) loadMoreButton.hidden = !result.hasNextPage || result.items.length === 0;
  } catch (error) {
    if (error.name === "AbortError" || requestId !== searchSequence) return;
    console.error(error);
    if (!append) renderGallery(resultsContainer, [], "NASA's service could not be reached. Check your connection and try again.");
    setResultsMessage("Search unavailable", error.message || "NASA's image archive could not be reached.");
    if (loadMoreButton) loadMoreButton.hidden = true;
    showToast("Could not load NASA search results.");
  } finally {
    if (requestId === searchSequence) {
      setLoading(false);
      activeController = null;
    }
  }
}

form?.addEventListener("submit", event => {
  event.preventDefault();
  runSearch();
});

queryInput?.addEventListener("input", () => {
  if (queryError && !queryError.hidden) setQueryError("");
});

loadMoreButton?.addEventListener("click", () => {
  runSearch({ append: true });
});

document.querySelectorAll("[data-query]").forEach(button => {
  button.addEventListener("click", () => {
    queryInput.value = button.dataset.query || "";
    categoryInput.value = "";
    mediaTypeInput.value = "all";
    setQueryError("");
    runSearch({ query: queryInput.value });
  });
});

// Changing filters after a search applies them immediately.
[categoryInput, yearInput, mediaTypeInput].forEach(control => {
  control?.addEventListener("change", () => {
    const hasCriteria = queryInput?.value.trim() || categoryInput?.value || yearInput?.value || mediaTypeInput?.value !== "all";
    if (hasCriteria) runSearch();
  });
});

export function setSearchQuery(query) {
  if (queryInput) queryInput.value = query;
  if (categoryInput) categoryInput.value = "";
  if (mediaTypeInput) mediaTypeInput.value = "all";
  setQueryError("");
  return runSearch({ query });
}
