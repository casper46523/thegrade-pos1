const https = require("https");

function fetchMember(guildId, userId, botToken) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "discord.com",
        path: `/api/v10/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`,
        method: "GET",
        headers: {
          Authorization: `Bot ${botToken}`,
          "User-Agent": "TheGrandePOS/1.0"
        }
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, body: data });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const botToken = (process.env.DISCORD_BOT_TOKEN || "").trim();
  const guildId = (process.env.GUILD_ID || "").trim();
  const allowedRoles = (process.env.ALLOWED_ROLE_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const parsed = JSON.parse(event.body || "{}");
    const userId = String(parsed.userId || "").trim();

    if (!userId || !botToken || !guildId || allowedRoles.length === 0) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowed: false,
          reason: "config_or_user_missing",
          hasToken: Boolean(botToken),
          hasGuild: Boolean(guildId),
          roleCount: allowedRoles.length
        })
      };
    }

    const apiRes = await fetchMember(guildId, userId, botToken);
    if (apiRes.status < 200 || apiRes.status >= 300) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowed: false,
          reason: "discord_api_error",
          discordStatus: apiRes.status
        })
      };
    }

    const member = JSON.parse(apiRes.body || "{}");
    const memberRoles = Array.isArray(member.roles) ? member.roles.map(String) : [];
    const allowed = memberRoles.some((roleId) => allowedRoles.includes(roleId));

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allowed })
    };
  } catch (err) {
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allowed: false, reason: "exception", error: err.message })
    };
  }
};
