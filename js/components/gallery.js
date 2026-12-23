import { formatDate, truncate } from "../utils.js";
import { isFavorite, state, toggleFavorite, cacheItems } from "../state.js";

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function createPictureCard(item) {
  cacheItems([item]);
  const article = makeElement("article", `picture-card${item.mediaType === "video" ? " is-video-card" : ""}`);
  const header = makeElement("div", "card-header");
  const openButton = makeElement("button", "card-open");
  openButton.type = "button";
  openButton.dataset.action = "open";
  openButton.dataset.id = item.id;
  openButton.setAttribute("aria-label", `Open details for ${item.title}`);

  if (item.imageUrl) {
    const image = makeElement("img", "card-image");
    image.src = item.imageUrl;
    image.alt = item.title;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      image.classList.add("image-unavailable");
      image.alt = `${item.title} (preview unavailable)`;
    }, { once: true });
    openButton.append(image);
  } else {
    const placeholder = makeElement("span", "card-image-placeholder", item.mediaType === "video" ? "▶" : "✦");
    placeholder.setAttribute("aria-hidden", "true");
    openButton.append(placeholder);
  }

  const mediaBadge = makeElement("span", "media-type-badge", item.mediaType === "video" ? "▶ VIDEO" : "IMAGE");
  mediaBadge.setAttribute("aria-label", item.mediaType === "video" ? "Video" : "Still image");
  header.append(openButton, mediaBadge);

  const favoriteButton = makeElement("button", `fav-btn${isFavorite(item.id) ? " is-fav" : ""}`, isFavorite(item.id) ? "♥" : "♡");
  favoriteButton.type = "button";
  favoriteButton.dataset.action = "favorite";
  favoriteButton.dataset.id = item.id;
  favoriteButton.setAttribute("aria-label", isFavorite(item.id) ? `Remove ${item.title} from collection` : `Save ${item.title} to collection`);
  favoriteButton.setAttribute("aria-pressed", String(isFavorite(item.id)));
  header.append(favoriteButton);

  const body = makeElement("div", "card-body");
  const source = makeElement("div", "card-source");
  source.append(makeElement("span", "", item.source || "NASA"));
  if (item.center) source.append(makeElement("span", "", item.center));
  const title = makeElement("h3", "", item.title);
  const date = makeElement("p", "picture-date", formatDate(item.date));
  const description = makeElement("p", "card-description", truncate(item.description, 140));
  body.append(source, title, date, description);
  article.append(header, body);
  return article;
}

export function renderGallery(container, items, emptyMessage = "No images to show yet.") {
  if (!container) return;
  container.replaceChildren();
  if (!items.length) {
    const empty = makeElement("div", "empty-state");
    empty.append(
      makeElement("div", "empty-icon", "✧"),
      makeElement("h3", "", "Nothing here yet"),
      makeElement("p", "", emptyMessage)
    );
    container.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  items.forEach(item => fragment.append(createPictureCard(item)));
  container.append(fragment);
}

export function favoriteFromCard(item) {
  const saved = toggleFavorite(item);
  const message = saved ? "Added to your collection." : "Removed from your collection.";
  return { saved, message };
}

export function renderFavoriteCollection() {
  const grid = document.querySelector("#favorites-grid");
  const empty = document.querySelector("#empty-favorites");
  const count = document.querySelector("#favorite-count");
  const summary = document.querySelector("#collection-summary");
  const clearButton = document.querySelector("#clear-favorites");
  const total = state.favoriteItems.length;

  if (count) count.textContent = String(total);
  if (summary) summary.textContent = `${total} saved item${total === 1 ? "" : "s"}`;
  if (clearButton) clearButton.hidden = total === 0;
  if (empty) empty.hidden = total > 0;
  if (total === 0) grid?.replaceChildren();
  else renderGallery(grid, state.favoriteItems);
}

export function refreshVisibleFavoriteButtons() {
  document.querySelectorAll('.fav-btn[data-action="favorite"]').forEach(button => {
    const saved = isFavorite(button.dataset.id);
    button.classList.toggle("is-fav", saved);
    button.textContent = saved ? "♥" : "♡";
    button.setAttribute("aria-pressed", String(saved));
    const item = state.itemCache.get(button.dataset.id);
    if (item) button.setAttribute("aria-label", saved ? `Remove ${item.title} from collection` : `Save ${item.title} to collection`);
  });
}
