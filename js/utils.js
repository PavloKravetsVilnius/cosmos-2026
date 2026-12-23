export function formatDate(dateString) {
  if (!dateString) return "Date unavailable";
  const normalized = String(dateString);
  const date = new Date(normalized.includes("T") ? normalized : `${normalized}T12:00:00`);
  if (Number.isNaN(date.getTime())) return normalized;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(date);
}

export function isValidIsoDate(dateString) {
  if (typeof dateString !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return false;
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function toLegacyDateCode(dateString) {
  if (!isValidIsoDate(dateString)) throw new Error("Please choose a valid calendar date.");
  const [year, month, day] = dateString.split("-");
  return `${year.slice(2)}${month}${day}`;
}

// Keep search input human-readable while rejecting control characters and
// strings made only from punctuation. Unicode letters are accepted.
const SEARCH_QUERY_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}\s.,'’"()&+/#:_-]{1,99}$/u;
export function validateSearchQuery(query) {
  const value = String(query || "").trim();
  if (!value) return { valid: false, message: "Enter a keyword or choose an object type." };
  if (value.length < 2) return { valid: false, message: "Enter at least two characters." };
  if (value.length > 100) return { valid: false, message: "Use 100 characters or fewer." };
  if (!SEARCH_QUERY_PATTERN.test(value)) {
    return { valid: false, message: "Use letters, numbers, spaces, and common punctuation only." };
  }
  return { valid: true, message: "" };
}

export function safeUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value, window.location.href);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

export function safeVideoEmbedUrl(value) {
  const candidate = safeUrl(value);
  if (!candidate) return "";
  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
    if (youtubeHosts.has(host) && url.pathname.startsWith("/embed/")) return url.href;
    if (host === "player.vimeo.com" && url.pathname.startsWith("/video/")) return url.href;
    return "";
  } catch {
    return "";
  }
}

export function truncate(text, maxLength = 180) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength).trimEnd()}…`;
}

export function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2800);
}

export function getTodayString() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function parseHtmlImage(html) {
  if (typeof html !== "string" || !html.trim()) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  const image = doc.querySelector('img[src], source[type^="image/"][src]');
  return safeUrl(image?.getAttribute("src") || "");
}

export function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}
