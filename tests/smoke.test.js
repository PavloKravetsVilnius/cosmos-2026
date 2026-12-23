import test from "node:test";
import assert from "node:assert/strict";

// The browser app uses window for relative URL validation and timers. A small
// test stub keeps the API tests independent from a real browser and network.
globalThis.window = {
  location: { href: "http://localhost/" },
  setTimeout,
  clearTimeout
};

const utils = await import("../js/utils.js");
const api = await import("../js/api.js");

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

test("calendar date validation rejects impossible dates", () => {
  assert.equal(utils.isValidIsoDate("2024-02-29"), true);
  assert.equal(utils.isValidIsoDate("2025-02-29"), false);
  assert.equal(utils.isValidIsoDate("2026-13-01"), false);
  assert.equal(utils.toLegacyDateCode("2026-12-22"), "261222");
  assert.throws(() => utils.toLegacyDateCode("2026-02-30"));
});

test("search validation accepts useful terms and rejects unsafe/empty terms", () => {
  assert.equal(utils.validateSearchQuery("Andromeda Galaxy").valid, true);
  assert.equal(utils.validateSearchQuery("NGC 1566: galaxy").valid, true);
  assert.equal(utils.validateSearchQuery("Крабоподібна туманність").valid, true);
  assert.equal(utils.validateSearchQuery("").valid, false);
  assert.equal(utils.validateSearchQuery("x").valid, false);
  assert.equal(utils.validateSearchQuery("<script>").valid, false);
});

test("APOD normalization accepts extensionless image URLs and skips unsupported video entries", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /apod-basic\?page=1&per_page=5/);
    return jsonResponse([
      {
        date: "2026-12-22",
        title: "A New Galaxy",
        media_type: "image",
        explanation: "A galaxy in deep space.",
        hdurl: "https://images.example.test/dynamic-image?id=123"
      },
      {
        date: "2026-12-21",
        title: "A Video Entry",
        media_type: "video",
        explanation: "A video entry."
      }
    ]);
  };

  try {
    const items = await api.fetchLatestApods(5);
    assert.equal(items.length, 1);
    assert.equal(items[0].title, "A New Galaxy");
    assert.equal(items[0].mediaType, "image");
    assert.equal(items[0].imageUrl, "https://images.example.test/dynamic-image?id=123");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("APOD date lookup requests the six-digit date route", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /apod-basic\/190702$/);
    return jsonResponse({
      date: "2019-07-02",
      title: "NGC 1566",
      media_type: "image",
      explanation: "A spiral galaxy.",
      hdurl: "https://images.example.test/ngc1566"
    });
  };

  try {
    const item = await api.fetchApodByDate("2019-07-02");
    assert.equal(item.date, "2019-07-02");
    assert.equal(item.title, "NGC 1566");
    assert.equal(item.mediaType, "image");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("APOD iframe entries are normalized as safe video embeds", async () => {
  const originalFetch = globalThis.fetch;
  const originalParser = globalThis.DOMParser;

  globalThis.DOMParser = class MockDOMParser {
    parseFromString(html) {
      return {
        body: { textContent: String(html).replace(/<[^>]*>/g, " ") },
        querySelector(selector) {
          if (selector === "iframe[src]") {
            const match = String(html).match(/<iframe[^>]+src=["']([^"']+)["']/i);
            return match ? { getAttribute: name => name === "src" ? match[1] : null } : null;
          }
          return null;
        }
      };
    }
  };

  globalThis.fetch = async () => jsonResponse([{
    date: "2026-12-20",
    title: "A Video from the Solar System",
    media_type: "iframe",
    explanation: "A short astronomy video.",
    basic_html: '<iframe src="https://www.youtube-nocookie.com/embed/abc123"></iframe>'
  }, {
    date: "2026-12-19",
    title: "Unsupported third-party embed",
    media_type: "iframe",
    explanation: "This should not be embedded.",
    basic_html: '<iframe src="https://untrusted.example.test/player/123"></iframe>'
  }]);

  try {
    const items = await api.fetchLatestApods(5);
    assert.equal(items.length, 1);
    assert.equal(items[0].mediaType, "video");
    assert.equal(items[0].embedUrl, "https://www.youtube-nocookie.com/embed/abc123");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalParser) globalThis.DOMParser = originalParser;
    else delete globalThis.DOMParser;
  }
});

test("NASA search maps both image and video entries", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const parsed = new URL(String(url));
    assert.equal(parsed.searchParams.get("q"), "Apollo 11");
    assert.equal(parsed.searchParams.get("media_type"), "image,video");
    return jsonResponse({
      collection: {
        metadata: { total_hits: 2 },
        links: [{ rel: "next", href: "https://images-api.nasa.gov/search?page=2" }],
        items: [
          {
            data: [{ nasa_id: "IMG-1", media_type: "image", title: "Apollo image", date_created: "1969-07-20", keywords: ["Moon"] }],
            links: [{ rel: "preview", href: "https://images.example.test/apollo.jpg" }]
          },
          {
            data: [{ nasa_id: "VID-1", media_type: "video", title: "Apollo video", date_created: "1969-07-20", keywords: ["Moon"] }],
            links: [{ rel: "preview", href: "https://images.example.test/apollo-preview.jpg" }]
          }
        ]
      }
    });
  };

  try {
    const result = await api.searchNasaImages({ query: "Apollo 11", mediaType: "image,video" });
    assert.equal(result.items.length, 2);
    assert.deepEqual(result.items.map(item => item.mediaType), ["image", "video"]);
    assert.equal(result.totalHits, 2);
    assert.equal(result.hasNextPage, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("NASA video asset lookup chooses a playable video URL", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /asset\/VID-1$/);
    return jsonResponse({
      collection: {
        items: [
          { href: "https://images-assets.nasa.gov/video/preview.jpg" },
          { href: "https://images-assets.nasa.gov/video/asset~orig.mp4" }
        ]
      }
    });
  };

  try {
    assert.equal(
      await api.fetchNasaVideoUrl("VID-1"),
      "https://images-assets.nasa.gov/video/asset~orig.mp4"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
