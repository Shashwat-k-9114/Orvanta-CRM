# Orvanta — "Every trade, one morning list" (22s, landscape 1920×1080, 30fps)

**What it is:** a CRM, billing and operations app for Indian small businesses. Every day it gives you a ranked list of what to do, with the WhatsApp message already written.
**Who it's for:** 23 kinds of business: shops, clinics, restaurants, factories, schools, hotels, gyms, builders and more.
**What sets it apart:** Today's Moves. The same app rewrites its morning list in each trade's own words, and the reminder comes ready in English or Hindi.
**Angle (user brief: sell to all industries):** keep the product the same and change the trade under it. Eight trades flip past in eight seconds, each showing its own real morning list.
**Hook:** the site's own problem line, "Most small businesses run on memory.", over the landing page's scribbled ledger ("Ravi 2,450 ?", "Sana ??").
**Highlights:** (1) eight editions, each with its own Today list; (2) one tap on WhatsApp and the reminder is written, then flips to Hindi.
**Punchline/outro:** Orvanta, "Know your next move". Free for 2 users, 14-day trial, no card needed. Start free trial.
**Tone:** default leaning polished: warm, confident, clean. Soft transitions, with motion inside the scenes.
**Visual identity (from src/site/site.css):** forest #052a1c, mint #4ee6a3, brand #0d8a5b, cream #f4f2ec, ink #101614, due #d92d20, haldi #f5b83d. Instrument Serif for display text, Geist for UI, Geist Mono for eyebrows. Each trade uses its own campaign awning colour (shared/campaigns.js).
**Real material reused:** site.css, admin.css and theme.css are linked as they are. The Today hero, `.move` cards, `.mv` buttons, `.eyebrow`, `.btn`, `.hero-dark` and `.art-ledger` markup are copied from Today.jsx, Landing.jsx and Mocks.jsx, along with the icon paths. The campaign moves for each trade are word for word from shared/campaigns.js. The message wording comes from the real templates in server/moves.js.
**Privacy:** every person and business shown is fictional sample data from campaigns.js ("All people and businesses here are invented"). The UPI ID, setup token and localhost URL are not shown anywhere.

## Music
120 BPM (beat 0.5s, bar 2s), F major: F – C – Dm – B♭, one chord per bar. A soft pad and pluck play over the hook. Kick, bass and hats come in at 3.0s, and the track resolves on F at 19s with a tail to 22s. Effects sit on the same grid and in the same key: ledger ticks, chord-tone plucks on trade swaps, soft 16th-note typing, low filtered whooshes into each cut.

## Storyboard (beats counted from frame 0)
| # | Time | Beats | Scene |
|---|---|---|---|
| 1 Hook | 0.0–3.0 | 0–6 | Cream with dots. Serif "Most small businesses run on memory." is on screen from frame 0. Ledger rows pop on beats 1–4. Old content leaves 2.7–3.0. |
| 2 Reveal | 3.0–7.0 | 6–14 | Forest hero with glow and circuit traces. The icon and wordmark land on 3.0, the eyebrow "CRM, billing and operations for India" follows, and "The CRM that tells your team what to do next" is fully in by 3.7. Exit 6.7–7.0. |
| 3 Every trade | 7.0–15.0 | 14–30 | Cream. Left: "Every trade gets its own morning list." and a trade chip (awning colour, sign name, campaign headline). Right: the real Today screen. Every 2 beats the trade changes (Meera Store, Asha Clinic, Kabir's Table, Apex Works, Bright School, Tara Residency, Dev Fitness, Buildwell) and the three move cards cascade in. |
| 4 Message | 15.0–19.0 | 30–38 | Meera Store's "Collect ₹2,450 from Ravi" card. A cursor taps WhatsApp on 15.5, a message bubble types in, and on 17.0 the EN/हिं toggle flips the message to Hindi. Caption: "Message already written. English or Hindi. You press send." |
| 5 Outro | 19.0–22.0 | 38–44 | Forest. The icon and "Orvanta" land, then "Know your next move", "Free for 2 users · 14-day trial · No card needed" and a Start free trial button. A faint marquee of all 23 edition names runs behind. |

Total: 3 + 4 + 8 + 4 + 3 = 22s = 660 frames.
