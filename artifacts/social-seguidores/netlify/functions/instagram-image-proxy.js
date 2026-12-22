exports.handler = async (event) => {
  const rawUrl = (event.queryStringParameters?.url || "").trim();

  if (!rawUrl) {
    return { statusCode: 400, body: "Missing url parameter" };
  }

  const allowed = /^https:\/\/([a-z0-9-]+\.)?cdninstagram\.com\//i;
  if (!allowed.test(rawUrl)) {
    return { statusCode: 403, body: "URL not allowed" };
  }

  try {
    const imgRes = await fetch(rawUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; InstagramApp)",
        Referer: "https://www.instagram.com/",
      },
    });

    if (!imgRes.ok) {
      return { statusCode: imgRes.status, body: "Image fetch failed" };
    }

    const contentType = imgRes.headers.get("content-type") ?? "image/jpeg";
    const buffer = await imgRes.arrayBuffer();
    const base64 = Buffer.from(buffer).toString("base64");

    return {
      statusCode: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
      body: base64,
      isBase64Encoded: true,
    };
  } catch {
    return { statusCode: 500, body: "Internal error" };
  }
};
