import { fetchLatestApods, fetchApodByDate, FALLBACK_APODS, fetchNasaImageById } from "./api.js";
import { state, loadFavorites, cacheItems, toggleFavorite, removeAllFavorites } from "./state.js";
import { getTodayString, getParam, showToast, formatDate, isValidIsoDate, safeVideoEmbedUrl } from "./utils.js";
import { renderGallery, renderFavoriteCollection, favoriteFromCard, refreshVisibleFavoriteButtons } from "./components/gallery.js";
import { openDetails, closeDetails, setSimilarHandler } from "./components/details.js";
import { setSearchQuery } from "./components/search.js";
import "./components/theme.js";

const status = document.querySelector("#app-status");
const todayTitle = document.querySelector("#today-title");
const todayDate = document.querySelector("#today-date");
const todayDescription = document.querySelector("#today-description");
const todayDetails = document.querySelector("#today-details");
const todayFavorite = document.querySelector("#today-favorite");
const dateForm = document.querySelector("#date-form");
const dateInput = document.querySelector("#date-input");
const apodGallery = document.querySelector("#apod-gallery");
let currentFeaturedItem = FALLBACK_APODS[4];

function setStatus(message) {
  if (status) status.textContent = message;
}

function updateFeatured(item) {
  if (!item) return;
  currentFeaturedItem = item;
  cacheItems([item]);

  const mediaWrap = document.querySelector(".featured-image-wrap");
  if (mediaWrap) {
    mediaWrap.replaceChildren();
    const approvedEmbedUrl = safeVideoEmbedUrl(item.embedUrl);
    if (item.mediaType === "video" && approvedEmbedUrl) {
      const frame = document.createElement("iframe");
      frame.className = "featured-video-frame";
      frame.src = approvedEmbedUrl;
      frame.title = `NASA APOD video: ${item.title}`;
      frame.loading = "lazy";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen = true;
      mediaWrap.append(frame);
    } else if (item.mediaType === "video" && item.mediaUrl) {
      const video = document.createElement("video");
      video.className = "featured-video";
      video.src = item.mediaUrl;
      video.controls = true;
      video.preload = "metadata";
      video.playsInline = true;
      video.setAttribute("aria-label", `NASA APOD video: ${item.title}`);
      if (item.imageUrl) video.poster = item.imageUrl;
      mediaWrap.append(video);
    } else if (item.mediaType === "video") {
      const unavailable = document.createElement("p");
      unavailable.className = "video-status";
      unavailable.textContent = "A supported video player is not available for this APOD entry.";
      mediaWrap.append(unavailable);
    } else {
      const image = document.createElement("img");
      image.id = "today-image";
      image.src = item.hdUrl || item.imageUrl;
      image.alt = item.title;
      image.width = 960;
      image.height = 640;
      image.addEventListener("error", () => {
        image.alt = `${item.title} (image unavailable)`;
        setStatus("The featured image could not be loaded. Check your connection or try another date.");
      }, { once: true });
      mediaWrap.append(image);
    }

    const tag = document.createElement("span");
    tag.className = "image-tag";
    tag.id = "today-media-tag";
    tag.textContent = `${item.source === "APOD" ? "NASA · APOD" : "NASA IMAGE"}${item.mediaType === "video" ? " · VIDEO" : ""}`;
    mediaWrap.append(tag);
  }

  todayTitle.textContent = item.title;
  todayDate.textContent = item.date || "Date unavailable";
  todayDescription.textContent = item.description || "Explore this astronomy picture from NASA.";
  const saved = state.favoriteItems.some(favorite => favorite.id === item.id);
  todayFavorite.setAttribute("aria-pressed", String(saved));
  todayFavorite.setAttribute("aria-label", saved ? "Remove today's picture from your collection" : "Save today's picture to your collection");
  todayFavorite.innerHTML = saved ? "♥ <span>Saved to collection</span>" : "♡ <span>Save to collection</span>";
}

function updateDatePicker(dateString = getTodayString()) {
  if (!dateInput) return;
  dateInput.value = dateString;
  dateInput.max = getTodayString();
}

async function loadToday() {
  setStatus("Loading the latest NASA astronomy pictures…");
  if (apodGallery) apodGallery.setAttribute("aria-busy", "true");
  try {
    const items = await fetchLatestApods(18);
    state.apodItems = items;
    cacheItems(items);
    const featured = items[0];
    updateFeatured(featured);
    renderGallery(apodGallery, items.filter(item => item.id !== featured.id));
    updateDatePicker(featured.date || getTodayString());
    setStatus("Connected to NASA APOD. Explore the archive or search NASA's wider image and video library.");
  } catch (error) {
    console.warn("Live APOD feed unavailable; showing the supplied starter pictures:", error);
    state.apodItems = [...FALLBACK_APODS];
    cacheItems(state.apodItems);
    updateFeatured(currentFeaturedItem);
    renderGallery(apodGallery, FALLBACK_APODS.filter(item => item.id !== currentFeaturedItem.id));
    updateDatePicker(currentFeaturedItem.date);
    setStatus("NASA APOD could not be reached, so the six starter images are shown as a fallback. The Explorer may still work when NASA's Image Library is available.");
  } finally {
    apodGallery?.setAttribute("aria-busy", "false");
  }
}

async function loadDate(dateString) {
  if (!isValidIsoDate(dateString)) {
    showToast("Choose a valid calendar date.");
    dateInput?.focus();
    return false;
  }
  if (dateString > getTodayString()) {
    showToast("Future APOD images are not available yet.");
    return false;
  }

  setStatus(`Loading the APOD for ${dateString}…`);
  try {
    const item = await fetchApodByDate(dateString);
    updateFeatured(item);
    updateDatePicker(dateString);
    setStatus(`Showing NASA APOD for ${formatDate(dateString)}.`);
    return true;
  } catch (error) {
    console.error(error);
    const fallback = FALLBACK_APODS.find(item => item.date === dateString);
    if (fallback) {
      updateFeatured(fallback);
      updateDatePicker(dateString);
      setStatus("Showing a starter-template image for the selected date. NASA's live date lookup was unavailable.");
      return true;
    } else {
      showToast(error.message || "Could not load that APOD date.");
      setStatus("That date could not be loaded. Check the date and try again.");
      return false;
    }
  }
}

export function showView(viewName, { scroll = true } = {}) {
  const validViews = ["today", "explore", "favorites"];
  const view = validViews.includes(viewName) ? viewName : "today";
  state.activeView = view;

  document.querySelectorAll("[data-view-panel]").forEach(panel => {
    panel.hidden = panel.dataset.viewPanel !== view;
  });
  document.querySelectorAll("[data-view-link]").forEach(link => {
    const active = link.dataset.viewLink === view;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  if (view === "favorites") renderFavoriteCollection();
  if (view === "explore") document.querySelector("#search-input")?.focus({ preventScroll: true });
  if (scroll) {
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  }
}

function navigateToView(view) {
  showView(view);
  const nextHash = `#${view}`;
  if (window.location.hash !== nextHash) history.pushState({ view }, "", nextHash);
}

document.querySelectorAll("[data-view-link]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    navigateToView(link.dataset.viewLink);
  });
});

function restoreViewFromLocation() {
  const hashView = window.location.hash.replace(/^#/, "");
  showView(["today", "explore", "favorites"].includes(hashView) ? hashView : "today", { scroll: false });
}
window.addEventListener("popstate", restoreViewFromLocation);
window.addEventListener("hashchange", restoreViewFromLocation);

dateForm?.addEventListener("submit", event => {
  event.preventDefault();
  loadDate(dateInput.value);
});

todayDetails?.addEventListener("click", () => openDetails(currentFeaturedItem));
todayFavorite?.addEventListener("click", () => {
  const saved = toggleFavorite(currentFeaturedItem);
  todayFavorite.setAttribute("aria-pressed", String(saved));
  todayFavorite.setAttribute("aria-label", saved ? "Remove today's picture from your collection" : "Save today's picture to your collection");
  todayFavorite.innerHTML = saved ? "♥ <span>Saved to collection</span>" : "♡ <span>Save to collection</span>";
  refreshVisibleFavoriteButtons();
  renderFavoriteCollection();
  showToast(saved ? "Added to your collection." : "Removed from your collection.");
});

// One delegated listener handles cards added later by the API or search.
document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const item = state.itemCache.get(button.dataset.id);
  if (!item) return;

  if (button.dataset.action === "open") {
    openDetails(item);
  } else if (button.dataset.action === "favorite") {
    const result = favoriteFromCard(item);
    refreshVisibleFavoriteButtons();
    renderFavoriteCollection();
    if (currentFeaturedItem?.id === item.id) updateFeatured(item);
    showToast(result.message);
  }
});

setSimilarHandler(async item => {
  closeDetails();
  navigateToView("explore");
  const keyword = item.keywords?.find(value => typeof value === "string" && value.trim()) || item.title;
  const query = String(keyword).split(/[;,]/)[0].trim();
  await setSearchQuery(query);
});

document.querySelector("#clear-favorites")?.addEventListener("click", () => {
  if (!state.favoriteItems.length) return;
  const confirmed = window.confirm("Remove every item from your collection?");
  if (!confirmed) return;
  removeAllFavorites();
  renderFavoriteCollection();
  refreshVisibleFavoriteButtons();
  updateFeatured(currentFeaturedItem);
  showToast("Your collection has been cleared.");
});

async function openSharedImage() {
  const nasaId = getParam("nasa_id");
  const apodDate = getParam("apod");

  if (nasaId) {
    navigateToView("explore");
    setStatus("Opening the shared NASA media item…");
    try {
      const item = await fetchNasaImageById(nasaId);
      if (item) openDetails(item);
      else showToast("The shared NASA item could not be found.");
    } catch (error) {
      console.error(error);
      showToast("Could not open the shared NASA item.");
    }
  } else if (apodDate) {
    navigateToView("today");
    const loaded = await loadDate(apodDate);
    if (loaded) openDetails(currentFeaturedItem);
    else showToast("The shared APOD date could not be opened.");
  }
}

loadFavorites();
renderFavoriteCollection();
updateDatePicker();
restoreViewFromLocation();
await loadToday();
await openSharedImage();
