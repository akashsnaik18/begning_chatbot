

// Backend for Cookie. Run with: npm run server
// Needs ANTHROPIC_API_KEY in a .env file (same folder as this file)
import "dotenv/config";
import express from "express";
import cors from "cors";
import Anthropic from "@anthropic-ai/sdk";

const PORT = process.env.PORT || 3001;
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const KEY = (process.env.ANTHROPIC_API_KEY || "").trim();
const client = KEY && KEY !== "your_key_here" ? new Anthropic({ apiKey: KEY }) : null;

const SYSTEM = `You are Cookie, a warm, friendly chatbot. Answer maths, general knowledge and
current-affairs questions clearly in 1-4 short sentences. For news, search the web and
summarise the top 3 stories briefly. Use plain text with no markdown except **bold** for key facts.`;

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// The API needs: first message from the user, roles alternating, no empty text.
function cleanMessages(messages = []) {
  const out = [];
  for (const m of messages) {
    const content = String(m?.content ?? "").trim();
    if (!content) continue;
    const role = m.role === "assistant" ? "assistant" : "user";
    if (!out.length && role !== "user") continue; // drop the bot's greeting
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += "\n" + content;
    else out.push({ role, content });
  }
  const recent = out.slice(-12);
  while (recent.length && recent[0].role !== "user") recent.shift();
  return recent;
}

async function ask(messages, useSearch) {
  let convo = [...messages];
  for (let turn = 0; turn < 4; turn++) {
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 800,
      system: SYSTEM,
      messages: convo,
      ...(useSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] } : {}),
    });
    if (msg.stop_reason === "pause_turn") {
      convo = [...convo, { role: "assistant", content: msg.content }];
      continue;
    }
    return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  }
  return "";
}

function friendlyError(e) {
  const text = String(e?.message || e);
  if (!client) return "The server has no API key yet. Put ANTHROPIC_API_KEY in the .env file and restart the server.";
  if (e?.status === 401) return "The API key was rejected. Check ANTHROPIC_API_KEY in your .env file.";
  if (e?.status === 404) return `The model "${MODEL}" was not found. Set CLAUDE_MODEL in your .env file.`;
  if (e?.status === 429) return "Too many requests right now. Please wait a moment and try again.";
  if (/credit balance/i.test(text)) return "Your Anthropic account has no credits. Add credits in the Anthropic console.";
  return "Server error: " + text.slice(0, 200);
}

app.get("/api/health", (_req, res) => res.json({ ok: true, hasKey: !!client, model: MODEL }));

app.post("/api/chat", async (req, res) => {
  try {
    if (!client) throw new Error("no key");
    const messages = cleanMessages(req.body?.messages);
    if (!messages.length) return res.status(400).json({ reply: "Please type a question first." });

    let reply = "";
    try {
      reply = await ask(messages, true); // with live web search
    } catch (e) {
      if (e?.status === 401 || e?.status === 404 || e?.status === 429) throw e;
      console.warn("Web search failed, retrying without it:", e?.message);
      reply = await ask(messages, false); // plain answer, no search
    }
    res.json({ reply: reply || "Hmm, I couldn't find an answer. Try rephrasing?" });
  } catch (e) {
    console.error("Chat error:", e?.status || "", e?.message || e);
    res.status(500).json({ reply: friendlyError(e) });
  }
});

app.listen(PORT, () => {
  console.log(`Cookie server running on http://localhost:${PORT}`);
  console.log(client ? `Model: ${MODEL}` : "WARNING: no API key found. Add ANTHROPIC_API_KEY to .env");
});
