import { Router } from "express";
import type { Request, Response } from "express";

const router = Router();

router.get("/instagram/image-proxy", async (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || "").trim();
  if (!rawUrl) {
    res.status(400).end();
    return;
  }
  const allowed = /^https:\/\/([a-z0-9-]+\.)*(cdninstagram\.com|fbcdn\.net)\//i;
  if (!allowed.test(rawUrl)) {
    res.status(403).end();
    return;
  }
  try {
    const imgRes = await fetch(rawUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; InstagramApp)",
        "Referer": "https://www.instagram.com/",
      },
    });
    if (!imgRes.ok) { res.status(imgRes.status).end(); return; }
    const contentType = imgRes.headers.get("content-type") ?? "image/jpeg";
    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=3600");
    const buf = await imgRes.arrayBuffer();
    res.end(Buffer.from(buf));
  } catch (err) {
    req.log.error({ err }, "Erro ao fazer proxy de imagem");
    res.status(500).end();
  }
});

async function fetchFromHikerAPI(username: string, apiKey: string) {
  const url = `https://api.hikerapi.com/v2/user/by/username?username=${encodeURIComponent(username)}`;
  const response = await fetch(url, {
    headers: {
      "accept": "application/json",
      "x-access-key": apiKey,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`HikerAPI HTTP ${response.status}: ${errBody.slice(0, 200)}`);
  }
  const body = await response.json() as Record<string, unknown>;
  const data = (body.user ?? body) as Record<string, unknown>;
  if (!data.username) return null;
  return data;
}

function extractMediaUrls(items: Array<Record<string, unknown>>): string[] {
  return items.slice(0, 6).map((item) => {
    // Prefer image_versions2.candidates[0].url (HikerAPI v2 format)
    const candidates = ((item.image_versions2 as Record<string, unknown>)?.candidates) as Array<Record<string, unknown>> | undefined;
    if (Array.isArray(candidates) && candidates.length > 0) return candidates[0].url as string;
    // Fallbacks
    return (item.thumbnail_url ?? item.display_url ?? item.image_url) as string | undefined;
  }).filter((u): u is string => typeof u === "string");
}

async function fetchMediaFromHikerAPI(userId: string, apiKey: string): Promise<string[]> {
  // Correct endpoint: /v2/user/medias?user_id=X&count=N  →  body.response.items[]
  const url = `https://api.hikerapi.com/v2/user/medias?user_id=${encodeURIComponent(userId)}&count=6`;
  const response = await fetch(url, {
    headers: { "accept": "application/json", "x-access-key": apiKey },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return [];
  const body = await response.json() as Record<string, unknown>;
  // body.response is an object with an `items` array
  const responseObj = body.response as Record<string, unknown> | undefined;
  const items = (
    Array.isArray(responseObj?.items) ? responseObj!.items :
    Array.isArray(body.items) ? body.items :
    Array.isArray(body) ? body : []
  ) as Array<Record<string, unknown>>;
  return extractMediaUrls(items);
}

async function fetchFromInstagramPublic(username: string) {
  const url = `https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`;
  const response = await fetch(url, {
    headers: {
      "x-ig-app-id": "936619743392459",
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      "Accept": "application/json",
      "Accept-Language": "en-US,en;q=0.9",
      "Referer": `https://www.instagram.com/${encodeURIComponent(username)}/`,
      "Origin": "https://www.instagram.com",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const body = await response.json() as Record<string, unknown>;
  const user = ((body as Record<string, unknown>)?.data as Record<string, unknown>)?.user as Record<string, unknown>;
  if (!user?.username) return null;

  // Extract up to 6 recent post thumbnail URLs
  const mediaEdges = ((user.edge_owner_to_timeline_media as Record<string, unknown>)?.edges as Array<Record<string, unknown>>) ?? [];
  const recent_media: string[] = mediaEdges.slice(0, 6).map((e) => {
    const node = e.node as Record<string, unknown>;
    return (node?.thumbnail_src ?? node?.display_url) as string | undefined;
  }).filter((u): u is string => typeof u === "string");

  return {
    username: user.username,
    full_name: user.full_name,
    profile_pic_url: (user.profile_pic_url_hd ?? user.profile_pic_url) as string,
    follower_count: (user.edge_followed_by as Record<string, unknown>)?.count as number,
    following_count: (user.edge_follow as Record<string, unknown>)?.count as number,
    media_count: (user.edge_owner_to_timeline_media as Record<string, unknown>)?.count as number,
    biography: user.biography,
    is_verified: user.is_verified,
    is_private: user.is_private,
    recent_media: recent_media.length > 0 ? recent_media : undefined,
  };
}

router.get("/instagram/profile", async (req: Request, res: Response) => {
  const username = String(req.query.username || "").trim().replace(/^@/, "");

  if (!username) {
    res.status(400).json({ error: "username é obrigatório" });
    return;
  }

  try {
    const apiKey = process.env.HIKERAPI_KEY;
    let data: Record<string, unknown> | null = null;

    if (apiKey) {
      try {
        data = await fetchFromHikerAPI(username, apiKey) as Record<string, unknown> | null;
        if (data) req.log.info({ username }, "Perfil obtido via HikerAPI");
        else req.log.warn({ username }, "HikerAPI falhou, tentando fallback público");
      } catch (err) {
        req.log.warn({ err, username }, "HikerAPI erro, tentando fallback público");
      }
    }

    // Fetch media from HikerAPI (try by pk/id first, then by username)
    if (apiKey && data) {
      const pk = (data.pk ?? data.id) as string | number | undefined;
      try {
        let hikerMedia: string[] = [];
        if (pk) hikerMedia = await fetchMediaFromHikerAPI(String(pk), apiKey);
        if (hikerMedia.length > 0) {
          (data as Record<string, unknown>).recent_media = hikerMedia;
          req.log.info({ username, count: hikerMedia.length }, "Media obtida via HikerAPI");
        }
      } catch (err) {
        req.log.warn({ err, username }, "HikerAPI media fetch falhou");
      }
    }

    if (!data) {
      try {
        const pub = await fetchFromInstagramPublic(username);
        if (pub) {
          data = pub as unknown as Record<string, unknown>;
          req.log.info({ username }, "Perfil obtido via Instagram público");
        }
      } catch (err) {
        req.log.warn({ err, username }, "Instagram público também falhou");
      }
    }

    // If we still have no media (HikerAPI plan may not include media endpoint),
    // fall back to public Instagram which reliably returns media edges
    const currentMedia = data?.recent_media as string[] | undefined;
    if (data && (!currentMedia || currentMedia.length === 0)) {
      try {
        const pub = await fetchFromInstagramPublic(username);
        if (pub?.recent_media && pub.recent_media.length > 0) {
          (data as Record<string, unknown>).recent_media = pub.recent_media;
          req.log.info({ username, count: pub.recent_media.length }, "Media obtida via Instagram público (fallback)");
        }
      } catch (err) {
        req.log.warn({ err, username }, "Instagram público media fallback falhou");
      }
    }

    if (!data) {
      res.status(404).json({ error: "Perfil não encontrado" });
      return;
    }

    // Extract recent media — works whether data came from public API (already has recent_media)
    // or from HikerAPI (has edge_owner_to_timeline_media.edges)
    let recentMedia: string[] = [];
    if (Array.isArray(data.recent_media) && (data.recent_media as unknown[]).length > 0) {
      recentMedia = data.recent_media as string[];
    } else {
      const edges = ((data.edge_owner_to_timeline_media as Record<string, unknown>)?.edges as Array<Record<string, unknown>>) ?? [];
      recentMedia = edges.slice(0, 6).map((e) => {
        const node = e.node as Record<string, unknown>;
        return (node?.thumbnail_src ?? node?.display_url) as string | undefined;
      }).filter((u): u is string => typeof u === "string");
    }

    res.set("Cache-Control", "public, max-age=300");
    res.json({
      username: data.username,
      full_name: data.full_name,
      profile_pic_url: data.profile_pic_url,
      follower_count: data.follower_count,
      following_count: data.following_count,
      media_count: data.media_count,
      biography: data.biography,
      is_verified: data.is_verified,
      is_private: data.is_private,
      recent_media: recentMedia,
    });
  } catch (err) {
    req.log.error({ err, username }, "Erro ao buscar perfil Instagram");
    res.status(500).json({ error: "Erro interno ao buscar perfil" });
  }
});

export default router;
