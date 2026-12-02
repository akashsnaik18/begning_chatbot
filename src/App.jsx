import { useState, useEffect, useRef } from "react";

const API_URL = "/api/chat"; // proxied to the Node server by vite.config.js

/* ---------- Local math engine (instant answers, no server) ---------- */
function evaluate(str) {
  const t = str.match(/\d*\.?\d+|[a-z]+|[-+*/^()%]/g) || [];
  let i = 0;
  const rad = (x) => (x * Math.PI) / 180;
  const fn = {
    sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10,
    sin: (x) => Math.sin(rad(x)), cos: (x) => Math.cos(rad(x)), tan: (x) => Math.tan(rad(x)),
  };
  const peek = () => t[i];
  const next = () => t[i++];
  const expr = () => {
    let v = term();
    while (peek() === "+" || peek() === "-") v = next() === "+" ? v + term() : v - term();
    return v;
  };
  const term = () => {
    let v = power();
    while (["*", "/", "%"].includes(peek())) {
      const op = next();
      const r = power();
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  };
  const power = () => {
    const b = unary();
    if (peek() === "^") { next(); return b ** power(); }
    return b;
  };
  const unary = () => {
    if (peek() === "-") { next(); return -unary(); }
    if (peek() === "+") { next(); return unary(); }
    return atom();
  };
  const atom = () => {
    const k = next();
    if (k === undefined) throw new Error("incomplete");
    if (/^\d|^\./.test(k)) return parseFloat(k);
    if (k === "(") { const v = expr(); if (next() !== ")") throw new Error("paren"); return v; }
    if (k === "pi") return Math.PI;
    if (k === "e") return Math.E;
    if (fn[k]) return fn[k](atom());
    throw new Error("unknown");
  };
  const out = expr();
  if (i < t.length) throw new Error("extra");
  return out;
}

function tryMath(input) {
  let s = input.toLowerCase()
    .replace(/what is|what's|calculate|solve|compute|\?|=/g, " ")
    .replace(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*(\d+(?:\.\d+)?)/g, "(($1/100)*$2)")
    .replace(/to the power of|raised to/g, "^")
    .replace(/multiplied by|times/g, "*")
    .replace(/(\d)\s*x\s*(\d)/g, "$1*$2")
    .replace(/divided by|over/g, "/")
    .replace(/plus/g, "+")
    .replace(/minus/g, "-")
    .replace(/square root of/g, "sqrt")
    .trim();
  if (!/\d/.test(s) || !/[-+*/^%]|sqrt|sin|cos|tan|log|ln|abs/.test(s)) return null;
  if (!/^[\d\s+\-*/^%().a-z]*$/.test(s)) return null;
  try {
    const r = evaluate(s);
    if (!Number.isFinite(r)) return "That one doesn't have a finite answer. Try another?";
    return `The answer is **${Number.isInteger(r) ? r : +r.toFixed(6)}**`;
  } catch {
    return null;
  }
}

function tryLocal(text) {
  const s = text.toLowerCase().trim();
  const clean = s.replace(/[^a-z\s']/g, " ").replace(/\s+/g, " ").trim();
  if (/^good (morning|afternoon|evening|night)\b/.test(clean))
    return "Good " + clean.split(" ")[1] + "! Hope your day is going well. What would you like to know?";
  if (/^(h+i+|he+y+|hello+|hola|namaste|yo|sup)\b/.test(clean))
    return "Hey there! I'm Cookie. Ask me a maths question, a general knowledge question, or what's happening in the world.";
  if (/\bhow are you\b|\bhow r u\b|\bhow's it going\b/.test(clean))
    return "I'm doing great, thanks for asking! How can I help you today?";
  if (/^(thanks|thank you|thx|ty)\b/.test(clean)) return "You're welcome! Ask me anything else.";
  if (/^(bye|goodbye|see you|see ya)\b/.test(clean)) return "Bye for now! Come back anytime.";
  if (/\bjoke\b/.test(clean)) {
    const jokes = [
      "Why was the maths book sad? It had too many problems.",
      "Why did the cookie go to the doctor? Because it felt crummy!",
      "Why do bees have sticky hair? Because they use honeycombs.",
    ];
    return jokes[Math.floor(Math.random() * jokes.length)];
  }
  if (/\b(what can you do|help me|can you help)\b/.test(clean))
    return "I can solve maths, tell you the time and date, share world headlines, and answer general knowledge questions. Try me!";
  if (/\b(your name|who are you)\b/.test(s))
    return "I'm Cookie, a friendly chatbot. I like numbers, trivia and news.";
  if (/\b(what('s| is) the )?time\b/.test(s) && s.length < 30)
    return `It's ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} right now.`;
  if (/\b(date|today)\b/.test(s) && s.length < 30)
    return `Today is ${new Date().toLocaleDateString([], { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.`;
  return tryMath(text) || tryKnowledge(text);
}

/* ---------- Built-in general knowledge (works offline, no internet needed) ---------- */
const CAPITALS = {
  india: "New Delhi", usa: "Washington, D.C.", us: "Washington, D.C.", america: "Washington, D.C.",
  "united states": "Washington, D.C.", uk: "London", "united kingdom": "London", england: "London",
  japan: "Tokyo", china: "Beijing", france: "Paris", germany: "Berlin", italy: "Rome", spain: "Madrid",
  canada: "Ottawa", australia: "Canberra", brazil: "Brasilia", russia: "Moscow", pakistan: "Islamabad",
  bangladesh: "Dhaka", nepal: "Kathmandu", bhutan: "Thimphu", afghanistan: "Kabul", iran: "Tehran",
  iraq: "Baghdad", "saudi arabia": "Riyadh", uae: "Abu Dhabi", "united arab emirates": "Abu Dhabi",
  egypt: "Cairo", "south africa": "Pretoria (executive), Cape Town (legislative) and Bloemfontein (judicial)",
  nigeria: "Abuja", kenya: "Nairobi", argentina: "Buenos Aires", mexico: "Mexico City", indonesia: "Jakarta",
  malaysia: "Kuala Lumpur", singapore: "Singapore", thailand: "Bangkok", vietnam: "Hanoi",
  "south korea": "Seoul", "north korea": "Pyongyang", turkey: "Ankara", greece: "Athens", portugal: "Lisbon",
  netherlands: "Amsterdam", switzerland: "Bern", sweden: "Stockholm", norway: "Oslo",
  "new zealand": "Wellington", ireland: "Dublin", poland: "Warsaw", ukraine: "Kyiv",
  "sri lanka": "Sri Jayawardenepura Kotte (Colombo is the largest city)",
};

const KB = [
  [/\bwhat is (a )?(gk|g k|general knowledge)\b|\b(gk|g k) quest/, "GK stands for General Knowledge: facts about the world such as geography, history, science, sports and current affairs. Ask me one, for example: What is the largest ocean?"],
  [/longest river/, "The Nile (about 6,650 km) is traditionally called the longest river. Some measurements say the Amazon is longer, so the title is still debated."],
  [/(tallest|highest) (mountain|peak)/, "Mount Everest is the highest mountain above sea level, at 8,849 metres."],
  [/largest country|biggest country/, "Russia is the largest country by area, about 17 million square kilometres."],
  [/most populated country|largest population|highest population/, "India and China are the two most populous countries, each with over 1.4 billion people. India is now the largest."],
  [/smallest country/, "Vatican City is the smallest country in the world, at about 0.44 square kilometres."],
  [/largest ocean|biggest ocean/, "The Pacific Ocean is the largest and deepest ocean."],
  [/how many oceans/, "There are 5 oceans: Pacific, Atlantic, Indian, Southern and Arctic."],
  [/how many continents/, "There are 7 continents: Asia, Africa, North America, South America, Antarctica, Europe and Australia/Oceania."],
  [/largest continent|biggest continent/, "Asia is the largest continent by both area and population."],
  [/smallest continent/, "Australia/Oceania is the smallest continent."],
  [/largest desert/, "Antarctica is the largest desert overall. The Sahara is the largest hot desert."],
  [/largest lake/, "The Caspian Sea is the largest lake by area. Lake Superior is the largest freshwater lake by area."],
  [/largest island/, "Greenland is the largest island in the world."],
  [/deepest (ocean|point|part)|mariana/, "The Mariana Trench in the Pacific Ocean is the deepest known point, about 10,935 metres down."],
  [/(highest|tallest) waterfall/, "Angel Falls in Venezuela is the tallest waterfall, at 979 metres."],
  [/(tallest|highest) (building|tower)/, "The Burj Khalifa in Dubai is the tallest building, at 828 metres."],
  [/largest planet|biggest planet/, "Jupiter is the largest planet in our solar system."],
  [/(closest|nearest) planet to (the )?sun/, "Mercury is the closest planet to the Sun."],
  [/hottest planet/, "Venus is the hottest planet, because its thick atmosphere traps heat."],
  [/red planet/, "Mars is called the Red Planet."],
  [/how many planets/, "There are 8 planets: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune."],
  [/speed of light/, "Light travels at about 299,792 kilometres per second."],
  [/largest (animal|mammal)|biggest (animal|mammal)/, "The blue whale is the largest animal ever known, up to about 30 metres long."],
  [/fastest (land )?animal/, "The cheetah is the fastest land animal, reaching about 100 km/h."],
  [/tallest animal/, "The giraffe is the tallest animal."],
  [/how many bones/, "An adult human body has 206 bones."],
  [/how many teeth/, "An adult human has 32 teeth."],
  [/boiling point of water/, "Water boils at 100 degrees Celsius (212 degrees Fahrenheit) at sea level."],
  [/freezing point of water/, "Water freezes at 0 degrees Celsius (32 degrees Fahrenheit)."],
  [/chemical (formula|symbol) (of|for) water|formula of water/, "The chemical formula of water is H2O."],
  [/chemical symbol (of|for) gold/, "The chemical symbol for gold is Au."],
  [/value of pi|what is pi\b/, "Pi is about 3.14159. It is the ratio of a circle's circumference to its diameter."],
  [/who invented (the )?(telephone|phone)/, "Alexander Graham Bell is credited with inventing the telephone in 1876."],
  [/who invented (the )?(light )?bulb/, "Thomas Edison developed the first practical light bulb in 1879."],
  [/who discovered gravity|law of gravity/, "Sir Isaac Newton described the law of gravity in the 1600s."],
  [/theory of relativity/, "Albert Einstein developed the theory of relativity."],
  [/first (man|person) (on|to walk on) (the )?moon|moon landing/, "Neil Armstrong was the first person to walk on the Moon, on 20 July 1969 (Apollo 11)."],
  [/father of (the )?(indian )?nation|father of india/, "Mahatma Gandhi is called the Father of the Nation in India."],
  [/first prime minister of india/, "Jawaharlal Nehru was India's first Prime Minister."],
  [/first president of india/, "Dr. Rajendra Prasad was India's first President."],
  [/national animal of india/, "The Bengal tiger is India's national animal."],
  [/national bird of india/, "The Indian peacock is India's national bird."],
  [/national flower of india/, "The lotus is India's national flower."],
  [/how many states.*india|states in india/, "India has 28 states and 8 union territories."],
  [/independence day of india|india.*independence day|india gained independence/, "India's Independence Day is 15 August (independence came in 1947)."],
  [/republic day/, "India's Republic Day is 26 January. The Constitution came into force in 1950."],
  [/who built (the )?taj mahal|taj mahal built/, "The Mughal emperor Shah Jahan built the Taj Mahal in Agra, in memory of his wife Mumtaz Mahal."],
  [/currency of india|indian currency/, "The currency of India is the Indian rupee (INR)."],
  [/currency of japan/, "The currency of Japan is the yen."],
  [/currency of (the )?(usa|us|united states|america)/, "The currency of the United States is the US dollar."],
  [/great wall of china/, "The Great Wall of China stretches thousands of kilometres across northern China and was built over many centuries."],
  [/how many days in (a )?(leap )?year/, "A normal year has 365 days, and a leap year has 366."],
  [/olympics.*(every|how often)/, "The Summer Olympic Games are held every 4 years."],
];

function tryKnowledge(text) {
  const s = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const m = s.match(/capital (?:city )?of (?:the )?([a-z ]+)/);
  if (m) {
    const name = m[1].trim();
    if (CAPITALS[name]) {
      const shown = name.length <= 3 ? name.toUpperCase() : name.replace(/\b\w/g, (c) => c.toUpperCase());
      const city = CAPITALS[name];
      return "The capital of " + shown + " is " + city + (city.endsWith(".") ? "" : ".");
    }
  }
  for (const [re, answer] of KB) if (re.test(s)) return answer;
  return null;
}

/* ---------- Answer sources: backend first, free internet sources as backup ---------- */
async function askBackend(history) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: history.map((m) => ({ role: m.role === "bot" ? "assistant" : "user", content: m.text })),
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()).reply || null;
  } catch {
    return null; // backend not running: use the free sources below
  }
}

// Works with no server and no API key: BBC headlines for news, Wikipedia for general knowledge.
let freeError = "";
async function askFree(text) {
  freeError = "";
  const s = text.toLowerCase();
  try {
    if (/\b(news|headlines?|happening)\b/.test(s)) {
      const feed = encodeURIComponent("https://feeds.bbci.co.uk/news/world/rss.xml");
      const d = await (await fetch("https://api.rss2json.com/v1/api.json?rss_url=" + feed)).json();
      const items = (d.items || []).slice(0, 5);
      if (items.length) return "Top world headlines right now:\n" + items.map((it, i) => (i + 1) + ". " + it.title).join("\n");
    }
    const q =
      text
        .replace(/[?!.]/g, " ")
        .replace(/\b(what|who|where|when|which|is|are|was|were|the|a|an|tell|me|about|explain|define|please|do|you|know)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim() || text;
    const url =
      "https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=1" +
      "&prop=extracts&exintro=1&explaintext=1&exsentences=3&gsrsearch=" + encodeURIComponent(q);
    const d = await (await fetch(url)).json();
    const page = Object.values((d.query && d.query.pages) || {})[0];
    if (page && page.extract) return page.extract.trim();
  } catch (e) {
    freeError = String((e && e.message) || e);
  }
  return null;
}

/* ---------- Rendering helpers ---------- */
const renderText = (text) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>
  );

const SUGGESTIONS = [
  "What is 15% of 840?",
  "Capital of Australia?",
  "Latest world news",
  "sqrt(144) + 3^2",
];

let uid = 0;
const mk = (role, text) => ({ id: ++uid, role, text });

export default function App() {
  const [messages, setMessages] = useState([
    mk("bot", "Hi, I'm Cookie! Ask me anything: maths, general knowledge or world news."),
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const endRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);
  useEffect(() => () => clearInterval(timer.current), []);

  const reveal = (id, full) =>
    new Promise((resolve) => {
      let n = 0;
      timer.current = setInterval(() => {
        n = Math.min(full.length, n + 3);
        setMessages((m) => m.map((x) => (x.id === id ? { ...x, text: full.slice(0, n) } : x)));
        if (n >= full.length) { clearInterval(timer.current); resolve(); }
      }, 16);
    });

  const send = async (raw) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    const history = [...messages, mk("user", text)];
    setMessages(history);
    setThinking(true);

    let reply = tryLocal(text);
    if (!reply) {
      reply = await askBackend(history);
      if (!reply) reply = await askFree(text);
      if (!reply)
        reply = "Hmm, I couldn't find that one. Try rephrasing, or ask me a maths question, the time, or a GK question like 'capital of India'." +
          (freeError ? " (Internet lookup problem: " + freeError + ")" : "");
    } else {
      await new Promise((r) => setTimeout(r, 450));
    }

    setThinking(false);
    const botMsg = mk("bot", "");
    setMessages((m) => [...m, botMsg]);
    await reveal(botMsg.id, reply);
    setBusy(false);
  };

  return (
    <>
      <style>{css}</style>
      <main className="shell">
        <section className="chat" aria-label="Chat with Cookie">
          <header className="top">
            <div className={`pip ${busy ? "busy" : ""}`} aria-hidden="true">
              <i /><i />
            </div>
            <div>
              <h1>Cookie</h1>
              <p>{busy ? "Thinking it through…" : "Online and ready"}</p>
            </div>
          </header>

          <div className="log" role="log" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`row ${m.role}`}>
                <div className="bubble">{renderText(m.text)}</div>
              </div>
            ))}
            {thinking && (
              <div className="row bot">
                <div className="bubble dots" aria-label="Cookie is typing"><b /><b /><b /></div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {messages.length < 3 && (
            <div className="chips">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} disabled={busy}>{s}</button>
              ))}
            </div>
          )}

          <div className="composer">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Type a question…"
              aria-label="Your message"
            />
            <button onClick={() => send()} disabled={busy || !input.trim()} aria-label="Send message">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </div>
        </section>
      </main>
    </>
  );
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700&family=Nunito:wght@400;600&display=swap');
:root{--bg:#EEF0FF;--ink:#1F1B3D;--muted:#6B6890;--violet:#5B3DF5;--mint:#2FD6A8;--sun:#FFC94A;--card:#FFFFFF;--bot:#F1EEFF}
@media (prefers-color-scheme:dark){:root{--bg:#14122B;--ink:#F1EFFF;--muted:#A7A3D1;--card:#1E1B3D;--bot:#2A2650}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:'Nunito',system-ui,sans-serif}
.shell{min-height:100dvh;display:grid;place-items:center;padding:16px}
.chat{width:min(560px,100%);height:min(780px,calc(100dvh - 32px));background:var(--card);border-radius:28px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px -20px rgba(91,61,245,.35)}
.top{display:flex;gap:14px;align-items:center;padding:18px 22px;background:var(--violet);color:#fff}
.top h1{margin:0;font:700 22px/1 'Baloo 2',sans-serif}
.top p{margin:2px 0 0;font-size:13px;opacity:.85}
.pip{width:48px;height:48px;border-radius:46% 54% 50% 50%/55% 50% 50% 45%;background:var(--mint);display:flex;gap:8px;align-items:center;justify-content:center;animation:morph 6s ease-in-out infinite}
.pip i{width:7px;height:11px;border-radius:50%;background:var(--ink);animation:blink 4s infinite}
.pip.busy{animation-duration:1.4s}
@keyframes morph{50%{border-radius:55% 45% 45% 55%/45% 55% 50% 50%;transform:translateY(-3px) rotate(4deg)}}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
.log{flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:10px}
.row{display:flex}
.row.user{justify-content:flex-end}
.bubble{max-width:82%;padding:11px 16px;border-radius:20px;line-height:1.45;font-size:15.5px;white-space:pre-wrap;word-wrap:break-word;animation:pop .25s ease-out}
.bot .bubble{background:var(--bot);border-bottom-left-radius:6px}
.user .bubble{background:var(--violet);color:#fff;border-bottom-right-radius:6px}
@keyframes pop{from{opacity:0;transform:translateY(8px) scale(.97)}}
.dots{display:flex;gap:5px;padding:15px 18px}
.dots b{width:8px;height:8px;border-radius:50%;background:var(--violet);animation:bounce 1s infinite}
.dots b:nth-child(2){animation-delay:.15s;background:var(--mint)}
.dots b:nth-child(3){animation-delay:.3s;background:var(--sun)}
@keyframes bounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-6px)}}
.chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 20px 12px}
.chips button{border:1.5px solid var(--violet);background:transparent;color:var(--violet);padding:7px 13px;border-radius:999px;font:600 13.5px 'Nunito',sans-serif;cursor:pointer;transition:background .15s,color .15s}
.chips button:hover:not(:disabled){background:var(--violet);color:#fff}
.composer{display:flex;gap:10px;padding:14px 16px 18px;border-top:1px solid var(--bot)}
.composer input{flex:1;border:2px solid var(--bot);background:var(--bot);color:var(--ink);border-radius:999px;padding:12px 18px;font:400 15.5px 'Nunito',sans-serif;outline:none;transition:border-color .15s}
.composer input:focus{border-color:var(--violet)}
.composer button{width:48px;height:48px;border:0;border-radius:50%;background:var(--violet);color:#fff;display:grid;place-items:center;cursor:pointer;transition:transform .15s,opacity .15s}
.composer button:hover:not(:disabled){transform:scale(1.08) rotate(-8deg)}
.composer button:disabled{opacity:.4;cursor:not-allowed}
button:focus-visible{outline:3px solid var(--sun);outline-offset:2px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
