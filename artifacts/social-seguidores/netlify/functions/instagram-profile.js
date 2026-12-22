const HIKERAPI_KEY = process.env.HIKERAPI_KEY || "";

exports.handler = async (event) => {
  const username = (event.queryStringParameters?.username || "").trim().replace(/^@/, "");

  if (!username) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "username é obrigatório" }),
    };
  }

  try {
    const url = `https://api.hikerapi.com/v2/user/by/username?username=${encodeURIComponent(username)}`;
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        "x-access-key": HIKERAPI_KEY,
      },
    });

    if (!response.ok) {
      return {
        statusCode: response.status,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Perfil não encontrado ou erro na API" }),
      };
    }

    const body = await response.json();
    const data = body.user ?? body;

    if (!data.username) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Perfil não encontrado" }),
      };
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=300",
      },
      body: JSON.stringify({
        username: data.username,
        full_name: data.full_name,
        profile_pic_url: data.profile_pic_url,
        follower_count: data.follower_count,
        following_count: data.following_count,
        media_count: data.media_count,
        biography: data.biography,
        is_verified: data.is_verified,
        is_private: data.is_private,
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Erro interno ao buscar perfil" }),
    };
  }
};
