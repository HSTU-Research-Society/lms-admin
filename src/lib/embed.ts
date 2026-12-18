export function normalizeVideoUrl(raw: string): string {
  const input = raw.trim();
  if (!input) return "";

  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./, "");
    let videoId: string | null = null;

    if (host === "youtu.be") {
      videoId = url.pathname.slice(1).split("/")[0] || null;
    } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (url.pathname === "/watch") {
        videoId = url.searchParams.get("v");
      } else if (
        url.pathname.startsWith("/embed/") ||
        url.pathname.startsWith("/shorts/") ||
        url.pathname.startsWith("/live/")
      ) {
        videoId = url.pathname.split("/")[2] || null;
      }
    }

    if (videoId) {
      return `https://www.youtube-nocookie.com/embed/${videoId}`;
    }
  } catch {
    // Non-URL or already relative; return as-is
  }

  return input;
}

export function normalizeGoogleFormUrl(raw: string): { formUrl: string; formId: string } {
  const input = raw.trim();
  if (!input) return { formUrl: "", formId: "" };

  try {
    const url = new URL(input);
    // Extract form ID from /forms/d/e/<ID>/... or /forms/d/<ID>/...
    const match = url.pathname.match(/\/forms\/d\/(?:e\/)?([^/]+)/);
    const formId = match ? match[1] : "";

    // Convert /edit -> /viewform
    if (url.pathname.endsWith("/edit")) {
      url.pathname = url.pathname.replace(/\/edit$/, "/viewform");
    }
    url.searchParams.set("embedded", "true");
    return { formUrl: url.toString(), formId };
  } catch {
    return { formUrl: input, formId: "" };
  }
}
