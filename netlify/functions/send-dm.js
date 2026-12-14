const https = require("https");

function discordRequest(method, path, botToken, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const headers = {
      Authorization: `Bot ${botToken}`,
      "User-Agent": "TheGrandePOS/1.0"
    };
    if (payload) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(body);
    }

    const req = https.request(
      {
        hostname: "discord.com",
        path: `/api/v10${path}`,
        method,
        headers
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      }
    );
    req.on("error", reject);
    if (payload) req.write(body);
    req.end();
  });
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const botToken = (process.env.DISCORD_BOT_TOKEN || "").trim();
  if (!botToken) {
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ok: false, reason: "missing_bot_token" })
    };
  }

  try {
    const { recipientId, content, embed } = JSON.parse(event.body || "{}");
    const targetId = String(recipientId || "").trim();

    if (!targetId || (!content && !embed)) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ok: false, reason: "missing_params" })
      };
    }

    // 1) 대상 유저와의 DM 채널 열기
    const dmChannelRes = await discordRequest("POST", "/users/@me/channels", botToken, {
      recipient_id: targetId
    });

    if (dmChannelRes.status < 200 || dmChannelRes.status >= 300) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ok: false,
          reason: "dm_channel_failed",
          discordStatus: dmChannelRes.status
        })
      };
    }

    const dmChannel = JSON.parse(dmChannelRes.body || "{}");
    const messagePayload = {};
    if (content) messagePayload.content = content;
    if (embed) messagePayload.embeds = [embed];

    // 2) 열린 DM 채널로 메시지 발송
    const msgRes = await discordRequest(
      "POST",
      `/channels/${encodeURIComponent(dmChannel.id)}/messages`,
      botToken,
      messagePayload
    );

    if (msgRes.status < 200 || msgRes.status >= 300) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ok: false,
          reason: "dm_send_failed",
          discordStatus: msgRes.status
        })
      };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ok: true })
    };
  } catch (err) {
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ok: false, reason: "exception", error: err.message })
    };
  }
};
