import { formatDate, safeUrl, safeVideoEmbedUrl, showToast } from "../utils.js";
import { state, isFavorite, toggleFavorite } from "../state.js";
import { renderFavoriteCollection, refreshVisibleFavoriteButtons } from "./gallery.js";
import { fetchOriginalAssetUrl, fetchNasaVideoUrl, searchNasaImages } from "../api.js";

const dialog = document.querySelector("#detail-dialog");
const content = document.querySelector("#detail-content");
const closeButton = document.querySelector("#dialog-close");

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createAction(label, action, className = "button button-secondary") {
  const button = element("button", className, label);
  button.type = "button";
  button.dataset.dialogAction = action;
  return button;
}

export function openDetails(item) {
  if (!item || !dialog || !content) return;
  state.selectedItem = item;
  content.replaceChildren();

  const mediaWrap = element("div", "detail-image-wrap");
  const approvedEmbedUrl = safeVideoEmbedUrl(item.embedUrl);
  if (item.mediaType === "video" && approvedEmbedUrl) {
    const frame = element("iframe", "detail-video-frame");
    frame.src = approvedEmbedUrl;
    frame.title = `NASA video: ${item.title}`;
    frame.loading = "eager";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.allowFullscreen = true;
    mediaWrap.append(frame);
  } else if (item.mediaType === "video") {
    const video = element("video", "detail-video");
    video.controls = true;
    video.preload = "metadata";
    video.playsInline = true;
    video.setAttribute("aria-label", `NASA video: ${item.title}`);
    if (item.imageUrl) video.poster = item.imageUrl;
    mediaWrap.append(video);

    const videoStatus = element("p", "video-status", "Finding the video file in NASA's media archive…");
    mediaWrap.append(videoStatus);
    if (item.mediaUrl) {
      video.src = item.mediaUrl;
      videoStatus.remove();
    } else if (item.nasaId) {
      fetchNasaVideoUrl(item.nasaId).then(videoUrl => {
        if (state.selectedItem?.id !== item.id) return;
        if (videoUrl) {
          video.src = videoUrl;
          video.load();
          videoStatus.remove();
        } else {
          videoStatus.textContent = "NASA did not provide a playable video file for this item. You can still view its metadata below.";
        }
      }).catch(error => {
        console.warn("Could not load the NASA video asset:", error);
        if (state.selectedItem?.id === item.id) {
          videoStatus.textContent = "The video file could not be loaded. Check your connection and try again.";
        }
      });
    } else {
      videoStatus.textContent = "A playable video source is not available for this item.";
    }
  } else {
    const image = element("img");
    image.src = item.hdUrl || item.imageUrl;
    image.alt = item.title;
    image.loading = "eager";
    mediaWrap.append(image);
  }

  const copy = element("div", "detail-copy");
  copy.append(element("p", "eyebrow", `${item.source || "NASA IMAGE"} · ${item.mediaType === "video" ? "VIDEO" : "IMAGE"}`));
  const title = element("h2", "", item.title);
  title.id = "dialog-title";
  copy.append(title);
  copy.append(element("p", "detail-date", `${formatDate(item.date)}${item.center ? ` · ${item.center}` : ""}${item.photographer ? ` · ${item.photographer}` : ""}`));
  copy.append(element("p", "detail-description", item.description || "No description is available for this NASA asset."));

  if (Array.isArray(item.keywords) && item.keywords.length) {
    const keywords = element("div", "detail-keywords");
    item.keywords.slice(0, 8).forEach(keyword => keywords.append(element("span", "keyword", keyword)));
    copy.append(keywords);
  }

  const actions = element("div", "detail-actions");
  const favoriteButton = createAction(isFavorite(item.id) ? "♥ Saved" : "♡ Save", "favorite", "button button-quiet");
  favoriteButton.setAttribute("aria-pressed", String(isFavorite(item.id)));
  actions.append(
    favoriteButton,
    createAction("Copy link", "copy"),
    createAction("Share", "share"),
    createAction("Similar items", "similar")
  );
  copy.append(actions);

  if (item.mediaType === "video") {
    const note = element("p", "download-note", "Videos use their supplied player or original file. PNG, JPEG, and WebP conversion is available for still images only.");
    copy.append(note);
  } else {
    const downloadControl = element("div", "download-control");
    const label = element("label", "", "Download as");
    label.htmlFor = "download-format";
    const select = element("select");
    select.id = "download-format";
    select.name = "downloadFormat";
    select.innerHTML = '<option value="original">Original</option><option value="png">PNG (.png)</option><option value="jpeg">JPEG (.jpg)</option><option value="webp">WebP (.webp)</option>';
    const downloadButton = createAction("Download image ↓", "download", "button button-primary");
    downloadControl.append(label, select, downloadButton);
    copy.append(downloadControl);
  }

  content.append(mediaWrap, copy);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function makeShareUrl(item) {
  const url = new URL(window.location.href);
  url.hash = "";
  if (item.nasaId) {
    url.search = "";
    url.searchParams.set("nasa_id", item.nasaId);
  } else if (item.date) {
    url.search = "";
    url.searchParams.set("apod", item.date);
  } else {
    url.search = "";
  }
  return url.href;
}

async function copyLink(item) {
  const url = makeShareUrl(item);
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link copied to clipboard.");
  } catch {
    window.prompt("Copy this link:", url);
  }
}

async function shareItem(item) {
  const url = makeShareUrl(item);
  const data = { title: item.title, text: "Take a look at this NASA image.", url };
  if (navigator.share) {
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== "AbortError") showToast("Sharing was not available on this device.");
    }
  } else {
    await copyLink(item);
  }
}

function makeSafeFilename(title) {
  const base = String(title || "nasa-image")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return base || "nasa-image";
}

function normalizeTitle(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

async function fetchImageBlob(imageUrl) {
  const response = await fetch(imageUrl, {
    mode: "cors",
    credentials: "omit",
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`Image host returned HTTP ${response.status}.`);
  }

  const blob = await response.blob();
  if (!blob.size) throw new Error("The image host returned an empty file.");
  if (blob.type && !blob.type.startsWith("image/")) {
    throw new Error("The selected URL did not return an image file.");
  }
  return blob;
}

async function findExactNasaAsset(item, currentUrl) {
  // NASA Image Library assets are often more suitable for browser-side
  // conversion than third-party APOD mirror images. Only use an exact title
  // match so we never silently convert a different photograph.
  if (item.nasaId) {
    try {
      const original = await fetchOriginalAssetUrl(item.nasaId);
      if (original && original !== currentUrl) return original;
    } catch (error) {
      console.warn("Could not resolve the NASA original asset:", error);
    }
    return "";
  }

  if (!item.title) return "";

  try {
    const result = await searchNasaImages({ query: item.title, page: 1 });
    const targetTitle = normalizeTitle(item.title);
    const exactMatch = result.items.find(
      candidate => normalizeTitle(candidate.title) === targetTitle && candidate.nasaId
    );
    if (!exactMatch) return "";

    return await fetchOriginalAssetUrl(exactMatch.nasaId) || exactMatch.hdUrl || exactMatch.imageUrl;
  } catch (error) {
    console.warn("Could not find an equivalent NASA Library asset:", error);
    return "";
  }
}

async function convertImageBlob(sourceBlob, format) {
  const mimeTypes = {
    png: "image/png",
    jpeg: "image/jpeg",
    webp: "image/webp"
  };
  const mime = mimeTypes[format];
  if (!mime) throw new Error("Choose PNG, JPEG, or WebP.");

  const sourceUrl = URL.createObjectURL(sourceBlob);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available in this browser.");

    // JPEG does not support transparency, so put the image on a white
    // background before drawing it.
    if (format === "jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0);

    const output = await new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("The browser could not export this image format."));
      }, mime, 0.94);
    });

    // Some browsers silently fall back to PNG when a requested encoder is
    // unsupported. Never save that PNG with a .jpg or .webp extension.
    if (output.type !== mime) {
      throw new Error(`This browser did not create ${format.toUpperCase()}.`);
    }
    return output;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

function saveBlob(blob, filename) {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Do not revoke immediately: some browsers start the download a tick later.
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
}

async function downloadItem(item) {
  const format = document.querySelector("#download-format")?.value || "original";
  const filename = makeSafeFilename(item.title);

  if (item.mediaType === "video") {
    if (format !== "original") {
      showToast("PNG, JPEG, and WebP conversion is available for still images only.");
      return;
    }
    try {
      const videoUrl = safeUrl(item.mediaUrl) || safeUrl(await fetchNasaVideoUrl(item.nasaId));
      if (!videoUrl) throw new Error("NASA did not provide a downloadable video file.");
      const link = document.createElement("a");
      link.href = videoUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = `${filename}`;
      link.click();
      showToast("Opened the original NASA video. Use the player's download option if available.");
    } catch (error) {
      console.error("Video download failed:", error);
      showToast(error.message || "Could not open this NASA video.");
    }
    return;
  }

  let imageUrl = safeUrl(item.hdUrl || item.imageUrl);
  if (!imageUrl) {
    showToast("No downloadable image URL is available.");
    return;
  }

  if (format === "original") {
    if (item.nasaId) {
      try {
        imageUrl = safeUrl(await fetchOriginalAssetUrl(item.nasaId)) || imageUrl;
      } catch (error) {
        console.warn("Could not resolve the original NASA asset; using the displayed image:", error);
      }
    }

    const link = document.createElement("a");
    link.href = imageUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = filename;
    link.click();
    showToast("Opened the original image. Save it from the browser if it opens in a new tab.");
    return;
  }

  const extensions = { png: "png", jpeg: "jpg", webp: "webp" };
  if (!extensions[format]) {
    showToast("Unsupported download format.");
    return;
  }

  const downloadButton = dialog?.querySelector('[data-dialog-action="download"]');
  if (downloadButton) {
    downloadButton.disabled = true;
    downloadButton.textContent = "Converting…";
  }

  try {
    let sourceBlob;
    try {
      sourceBlob = await fetchImageBlob(imageUrl);
    } catch (primaryError) {
      console.warn("The displayed image URL cannot be read for conversion:", primaryError);
      const alternateUrl = safeUrl(await findExactNasaAsset(item, imageUrl));
      if (!alternateUrl || alternateUrl === imageUrl) throw primaryError;
      sourceBlob = await fetchImageBlob(alternateUrl);
    }

    const convertedBlob = await convertImageBlob(sourceBlob, format);
    saveBlob(convertedBlob, `${filename}.${extensions[format]}`);
    showToast(`Downloaded ${format.toUpperCase()} image.`);
  } catch (error) {
    console.error("Image format conversion failed:", error);
    showToast(
      error.message?.includes("Failed to fetch") || error.name === "TypeError"
        ? "This image host blocks browser conversion (CORS). Try a NASA Library image or choose Original."
        : error.message || "Could not convert this image."
    );
  } finally {
    if (downloadButton) {
      downloadButton.disabled = false;
      downloadButton.textContent = "Download image ↓";
    }
  }
}

export function closeDetails() {
  if (dialog?.open && typeof dialog.close === "function") dialog.close();
  else dialog?.removeAttribute("open");
  state.selectedItem = null;
}

export function setSimilarHandler(handler) {
  dialog?.addEventListener("click", event => {
    const button = event.target.closest("[data-dialog-action]");
    if (!button || !state.selectedItem) return;
    const action = button.dataset.dialogAction;
    const item = state.selectedItem;
    if (action === "favorite") {
      const saved = toggleFavorite(item);
      button.textContent = saved ? "♥ Saved" : "♡ Save";
      button.setAttribute("aria-pressed", String(saved));
      button.setAttribute("aria-label", saved ? `Remove ${item.title} from your collection` : `Save ${item.title} to your collection`);
      const count = document.querySelector("#favorite-count");
      if (count) count.textContent = String(state.favoriteItems.length);
      renderFavoriteCollection();
      refreshVisibleFavoriteButtons();
      const todayFavorite = document.querySelector("#today-favorite");
      if (todayFavorite && document.querySelector("#today-title")?.textContent === item.title) {
        todayFavorite.setAttribute("aria-pressed", String(saved));
        todayFavorite.innerHTML = saved ? "♥ <span>Saved to collection</span>" : "♡ <span>Save to collection</span>";
      }
      showToast(saved ? "Added to your collection." : "Removed from your collection.");
      return;
    }
    if (action === "copy") copyLink(item);
    if (action === "share") shareItem(item);
    if (action === "download") downloadItem(item);
    if (action === "similar") handler?.(item);
  });
}

closeButton?.addEventListener("click", closeDetails);
dialog?.addEventListener("click", event => {
  if (event.target === dialog) closeDetails();
});
dialog?.addEventListener("close", () => {
  dialog.querySelectorAll("video").forEach(video => video.pause());
  state.selectedItem = null;
});
