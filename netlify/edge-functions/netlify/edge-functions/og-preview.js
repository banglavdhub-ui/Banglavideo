export default async (request, context) => {
  const url = new URL(request.url);
  const videoId = url.searchParams.get("share") || url.searchParams.get("v");

  if (!videoId || !/^[a-zA-Z0-9_-]{4,128}$/.test(videoId)) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  const html = await response.text();

  try {
    const fsUrl = `https://firestore.googleapis.com/v1/projects/banglahub-4eb08/databases/(default)/documents/videos/${encodeURIComponent(videoId)}`;
    const fsRes = await fetch(fsUrl);

    if (!fsRes.ok) {
      return new Response(html, { status: response.status, headers });
    }

    const data = await fsRes.json();
    const fields = data && data.fields ? data.fields : null;
    if (!fields) {
      return new Response(html, { status: response.status, headers });
    }

    const status = fields.status && fields.status.stringValue ? fields.status.stringValue : "published";
    if (status !== "published") {
      return new Response(html, { status: response.status, headers });
    }

    const title = fields.title && fields.title.stringValue ? fields.title.stringValue : "BANGLAVDHUB Video";
    const rawDesc = fields.description && fields.description.stringValue ? fields.description.stringValue : "";
    const desc = rawDesc ? rawDesc.replace(/\s+/g, " ").trim().slice(0, 160) : "Watch this video on BANGLAVDHUB";
    const thumb = fields.thumbnail && fields.thumbnail.stringValue ? fields.thumbnail.stringValue : "";
    const safeThumb = /^https:\/\//i.test(thumb) ? thumb : "";

    const esc = (s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    let updated = html
      .replace(/<title id="siteTitleTag">[\s\S]*?<\/title>/i, `<title id="siteTitleTag">${esc(title)} — BANGLAVDHUB</title>`)
      .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${esc(title)}" />`)
      .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${esc(desc)}" />`)
      .replace(/<meta property="og:image" content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${esc(safeThumb)}" />`)
      .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${esc(title)}" />`)
      .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${esc(desc)}" />`)
      .replace(/<meta name="twitter:image" content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${esc(safeThumb)}" />`);

    headers.set("content-type", "text/html; charset=utf-8");
    return new Response(updated, {
      status: response.status,
      headers
    });
  } catch (err) {
    return new Response(html, { status: response.status, headers });
  }
};
