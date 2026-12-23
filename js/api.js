import { parseHtmlImage, safeUrl, safeVideoEmbedUrl, toLegacyDateCode } from "./utils.js";

const APOD_API_URL = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";
const NASA_IMAGES_API_URL = "https://images-api.nasa.gov";
const REQUEST_TIMEOUT_MS = 18000;

// The six images from the lecturer's HTML starter are kept as a reliable
// fallback when the live APOD feed is unavailable.
export const FALLBACK_APODS = [
  {
    id: "apod-2016-04-28", source: "APOD", mediaType: "image", date: "2016-04-28", title: "A Dust Angel Nebula",
    description: "A delicate, dust-filled nebula photographed against a field of distant stars.",
    imageUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1604/DustAngelNebula_rba1024.jpg",
    hdUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1604/DustAngelNebula_rba1024.jpg", keywords: ["nebula", "dust", "interstellar"]
  },
  {
    id: "apod-2003-04-21", source: "APOD", mediaType: "image", date: "2003-04-21", title: "A Halo Around the Moon",
    description: "A bright lunar halo formed when moonlight passes through ice crystals in Earth's atmosphere.",
    imageUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/0304/moonhalo_mccay.jpg",
    hdUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/0304/moonhalo_mccay.jpg", keywords: ["moon", "halo", "earth atmosphere"]
  },
  {
    id: "apod-2004-11-15", source: "APOD", mediaType: "image", date: "2004-11-15", title: "Burns Cliff on Mars",
    description: "A layered rock formation on Mars, photographed by a rover exploring the planet's surface.",
    imageUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/0411/burnscliff_opportunity.jpg",
    hdUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/0411/burnscliff_opportunity.jpg", keywords: ["Mars", "rover", "planet"]
  },
  {
    id: "apod-2019-07-07", source: "APOD", mediaType: "image", date: "2019-07-07", title: "Crescent Saturn",
    description: "Saturn appears as a bright crescent, with the planet's spectacular rings visible in silhouette.",
    imageUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1907/CrescentSaturn_cassini_1080.jpg",
    hdUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1907/CrescentSaturn_cassini_1080.jpg", keywords: ["Saturn", "planet", "Cassini", "rings"]
  },
  {
    id: "apod-2019-07-02", source: "APOD", mediaType: "image", date: "2019-07-02", title: "NGC 1566: The Spanish Dancer Spiral Galaxy",
    description: "A face-on spiral galaxy with winding arms filled with bright young stars and dark dust lanes.",
    imageUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1907/NGC1566_Shatz_960d.jpg",
    hdUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1907/NGC1566_Shatz_960d.jpg", keywords: ["galaxy", "spiral galaxy", "NGC 1566"]
  },
  {
    id: "apod-2019-07-12", source: "APOD", mediaType: "image", date: "2019-07-12", title: "Magellanic Galaxy NGC 55",
    description: "An irregular Magellanic galaxy seen nearly edge-on, revealing a rich field of stars and gas.",
    imageUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1907/NGC55-LRGB_hager1024.jpg",
    hdUrl: "https://www.star.ucl.ac.uk/~apod/apod/image/1907/NGC55-LRGB_hager1024.jpg", keywords: ["galaxy", "NGC 55", "Magellanic"]
  }
];

async function getJson(url, { signal } = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`NASA request failed (${response.status}).`);
    }
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError" && !signal?.aborted) {
      throw new Error("NASA did not respond in time. Please try again.");
    }
    if (error.name === "AbortError" && signal?.aborted) {
      throw error;
    }
    if (error instanceof SyntaxError) {
      throw new Error("NASA returned data that could not be read as JSON.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (value && typeof value === "object" && typeof value.rendered === "string" && value.rendered.trim()) {
      return value.rendered.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    }
  }
  return "";
}

function htmlToText(value) {
  const html = typeof value === "string" ? value : value?.rendered;
  if (typeof html !== "string" || !html.trim()) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

function extractApodImage(post) {
  const meta = post?.meta || {};
  const acf = post?.acf || {};
  const embedded = post?._embedded?.["wp:featuredmedia"]?.[0] || {};
  const mediaDetails = embedded?.media_details?.sizes || {};
  // APOD Basic image URLs may be dynamic image URLs without a file extension.
  const candidates = [
    post?.hdurl, post?.image_url, post?.featured_image_url, post?.featured_media_url,
    post?.media_url, post?.image, meta?.hdurl, meta?.image_url,
    acf?.hdurl, acf?.image_url,
    embedded?.source_url, mediaDetails?.full?.source_url, mediaDetails?.large?.source_url
  ];
  for (const candidate of candidates) {
    const url = safeUrl(candidate);
    if (url) return url;
  }
  return parseHtmlImage(rawHtml(post?.basic_html) || rawHtml(post?.content?.rendered));
}

function rawHtml(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof value.rendered === "string") return value.rendered;
  return "";
}

function extractApodVideo(post) {
  const meta = post?.meta || {};
  // Preserve the HTML string: stripping tags here would destroy the iframe/video URL.
  const basicHtml = rawHtml(post?.basic_html) || rawHtml(post?.content?.rendered);
  let mediaUrl = safeUrl(post?.video_url || post?.media_url || meta?.video_url || "");
  let embedUrl = "";
  let posterUrl = "";

  if (basicHtml) {
    const doc = new DOMParser().parseFromString(basicHtml, "text/html");
    const directVideo = doc.querySelector("video[src], video source[src], source[type^='video/'][src]");
    const iframe = doc.querySelector("iframe[src]");
    const videoElement = doc.querySelector("video[poster]");
    if (!mediaUrl) mediaUrl = safeUrl(directVideo?.getAttribute("src") || "");
    posterUrl = safeUrl(videoElement?.getAttribute("poster") || "") || parseHtmlImage(basicHtml);

    // Only embed known provider URLs. The same check is repeated by the
    // renderer because favourites are restored from localStorage.
    embedUrl = safeVideoEmbedUrl(iframe?.getAttribute("src") || "");
  }

  return { mediaUrl, embedUrl, posterUrl };
}

function normalizeApod(post) {
  const meta = post?.meta || {};
  const rawMediaType = firstString(post?.media_type, meta?.media_type).toLowerCase() || "image";
  // APOD Basic currently uses image, video, and iframe for its media entries.
  const mediaType = rawMediaType === "iframe" ? "video" : rawMediaType;
  if (!["image", "video"].includes(mediaType)) return null;

  const title = firstString(post?.title, post?.apod_title, meta?.title) || "NASA Astronomy Picture";
  const date = firstString(post?.date, post?.apod_date, meta?.date, post?.date_gmt).slice(0, 10);
  const description = firstString(post?.explanation, post?.description, meta?.explanation) || htmlToText(post?.content?.rendered);

  if (mediaType === "video") {
    const video = extractApodVideo(post);
    if (!video.mediaUrl && !video.embedUrl) return null;
    return {
      id: `apod-${date || post?.post_id || post?.id || title.toLowerCase().replace(/\W+/g, "-")}`,
      source: "APOD",
      mediaType: "video",
      date,
      title,
      description,
      imageUrl: video.posterUrl,
      hdUrl: video.posterUrl,
      mediaUrl: video.mediaUrl,
      embedUrl: video.embedUrl,
      keywords: Array.isArray(post?.keywords) ? post.keywords : [],
      permalink: safeUrl(post?.permalink || post?.link)
    };
  }

  const imageUrl = extractApodImage(post);
  if (!imageUrl) return null;
  return {
    id: `apod-${date || post?.post_id || post?.id || title.toLowerCase().replace(/\W+/g, "-")}`,
    source: "APOD",
    mediaType: "image",
    date,
    title,
    description,
    imageUrl,
    hdUrl: safeUrl(post?.hdurl) || imageUrl,
    keywords: Array.isArray(post?.keywords) ? post.keywords : [],
    permalink: safeUrl(post?.permalink || post?.link)
  };
}

function extractPosts(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.collection?.items)) return payload.collection.items;
  if (payload && typeof payload === "object") return [payload];
  return [];
}

export async function fetchLatestApods(limit = 18) {
  const perPage = Math.min(Math.max(Number(limit) || 18, 1), 25);
  const url = new URL(APOD_API_URL);
  url.searchParams.set("page", "1");
  url.searchParams.set("per_page", String(perPage));
  const payload = await getJson(url.href);
  const normalized = extractPosts(payload).map(normalizeApod).filter(Boolean);
  normalized.sort((a, b) => b.date.localeCompare(a.date));
  if (!normalized.length) throw new Error("NASA APOD returned no usable image or video entries.");
  return normalized;
}

export async function fetchApodByDate(dateString) {
  const dateCode = toLegacyDateCode(dateString);
  const payload = await getJson(`${APOD_API_URL}/${dateCode}`);
  const post = normalizeApod(Array.isArray(payload) ? payload[0] : payload);
  if (!post) throw new Error("NASA did not return a displayable image or video for that date.");
  return post;
}

function normalizeLibraryItem(item) {
  const data = item?.data?.[0];
  const mediaType = data?.media_type;
  if (!data || !["image", "video"].includes(mediaType)) return null;

  const preview = item?.links?.find(link => link.rel === "preview")?.href
    || item?.links?.find(link => link.render === "image")?.href;
  const imageUrl = safeUrl(preview || data.thumbnail || "");

  return {
    id: `nasa-${data.nasa_id}`,
    nasaId: data.nasa_id,
    source: "NASA LIBRARY",
    mediaType,
    date: data.date_created || "",
    title: data.title || "Untitled NASA media",
    description: data.description || "No description is available for this NASA asset.",
    imageUrl,
    hdUrl: imageUrl,
    keywords: Array.isArray(data.keywords) ? data.keywords : [],
    center: data.center || "NASA",
    photographer: data.photographer || "",
    mediaUrl: ""
  };
}

/**
 * Search NASA's public Image and Video Library.
 * mediaType can be "image", "video", or "image,video".
 */
export async function searchNasaImages({
  query = "", category = "", yearStart = "", yearEnd = "", mediaType = "image", page = 1, nasaId = "", signal
} = {}) {
  const params = new URLSearchParams({ page_size: "24", page: String(Math.max(1, Number(page) || 1)) });
  if (query.trim()) params.set("q", query.trim());
  if (category.trim()) params.set("keywords", category.trim());
  if (nasaId) params.set("nasa_id", nasaId);
  if (yearStart) params.set("year_start", yearStart);
  if (yearEnd) params.set("year_end", yearEnd);
  if (mediaType && mediaType !== "all") params.set("media_type", mediaType);

  const payload = await getJson(`${NASA_IMAGES_API_URL}/search?${params.toString()}`, { signal });
  const collection = payload?.collection;
  const items = (collection?.items || []).map(normalizeLibraryItem).filter(Boolean);
  return {
    items,
    totalHits: Number(collection?.metadata?.total_hits || 0),
    hasNextPage: Array.isArray(collection?.links) && collection.links.some(link => link.rel === "next")
  };
}

export async function fetchNasaImageById(nasaId) {
  const result = await searchNasaImages({ nasaId, mediaType: "image,video", page: 1 });
  return result.items[0] || null;
}

async function fetchAssetFiles(nasaId) {
  if (!nasaId) return [];
  const payload = await getJson(`${NASA_IMAGES_API_URL}/asset/${encodeURIComponent(nasaId)}`);
  return (payload?.collection?.items || []).map(item => safeUrl(item?.href)).filter(Boolean);
}

export async function fetchOriginalAssetUrl(nasaId) {
  const hrefs = await fetchAssetFiles(nasaId);
  const isImage = url => /\.(jpe?g|png|tiff?|webp)(?:[?#].*)?$/i.test(url);
  return hrefs.find(url => /~orig\.(jpe?g|png|tiff?|webp)(?:[?#].*)?$/i.test(url))
    || hrefs.find(url => /~large\.(jpe?g|png|webp)(?:[?#].*)?$/i.test(url))
    || hrefs.find(isImage)
    || "";
}

export async function fetchNasaVideoUrl(nasaId) {
  const hrefs = await fetchAssetFiles(nasaId);
  const isVideo = url => /\.(mp4|webm|mov|m4v)(?:[?#].*)?$/i.test(url);
  return hrefs.find(url => /~orig\.(mp4|webm|mov|m4v)(?:[?#].*)?$/i.test(url))
    || hrefs.find(url => /~large\.(mp4|webm|mov|m4v)(?:[?#].*)?$/i.test(url))
    || hrefs.find(isVideo)
    || "";
}
