# /brag plan: Orvanta

**What it is:** a CRM and billing app for Indian small businesses. It opens each morning on a ranked list of what to do, with the WhatsApp message already written.
**For whom:** shop owners, clinics, restaurants, hotels, schools and factories that run on memory and notebooks.
**What sets it apart:** Today's Moves. It is one list across money, sales, stock and dates, written in the trade's own words, with messages in English or Hindi. It is included on every plan, even Free.
**Most impressive claim:** 23 ready-made editions, free for 2 users, paid plans from ₹499 per user per month.
**Visual hook:** the product's own campaign line, "Who owes me money?", with a shop shutter coming down.
**Real UI shown:** the Today screen and the Billing counter. The markup is mirrored from `src/app/Today.jsx` and `src/app/Specialist.jsx` with the same class lists, and styled by the project's own `site.css`, `admin.css` and `theme.css`. Fonts are Geist and Instrument Serif.
**Tone:** default. Punchy, clean and warm, in the site's forest green and mint.
**Share caption:** "Who owes me money?" Orvanta answers that every morning, with the WhatsApp reminder already written.

**Placeholder data:** Meera Store, Ravi, Neha and Hotel Sunrise are the invented characters from `shared/campaigns.js`. No real records are shown. The UPI ID in the QR code is a made-up placeholder (`meerastore@upi`), not the real ID in `shared/brand.js`. No web address appears, because the configured one is still a placeholder.

## Music
120 BPM, 4/4, beat = 0.5 s, bar = 2 s. Key of C major, chords C – Am – F – G, one per bar.
- 0–4 s: kick, hats and a soft pad.
- 4 s onwards: bass, claps and a plucked arpeggio come in.
- 19 s: the arpeggio resolves.
- 22 s: the last C chord rings out to 23 s.

Sound effects sit on the beat grid: soft filtered whooshes into each cut, pitched scanner beeps on C6/G5, a click on each tap, and a chime on "Bill saved" and the outro.

## Storyboard (23.0 s, 690 frames at 30 fps)
| # | Time | Scene |
|---|---|---|
| 1 Hook | 0.0–3.0 | Forest background with shutter slats sliding down. The mono kicker "THE SHUTTER IS HALF DOWN." appears, then the words "Who owes me money?" pop in on beats 0.5 / 1.0 / 1.5 / 2.0. |
| 2 Reveal | 3.0–7.0 | The logo mark springs in, then "Orvanta". Kicker "CRM, BILLING AND OPERATIONS FOR INDIA", then the tagline "The CRM that tells your team what to do next.", settled by 4.2 s. |
| 3 Today's Moves | 7.0–12.5 | The app window slides in. The hero "₹10,370 is waiting to be collected" counts up, and move cards drop in on beats. The cursor taps WhatsApp on Ravi's card at 9.5 s and the pre-written reminder pops up. At 11.0 s it taps हिं and the message switches to Hindi. Caption: "Every morning, a ranked list of what needs you." then "Message already written. English or हिंदी." |
| 4 Billing counter | 12.5–17.0 | Same window, now on the Billing counter. A barcode types into the scan field, and 4 items land in the bill on beats 13.5–15.0 with beeps. The total counts up to ₹1,155. UPI is tapped at 15.5 s and the QR appears. "Paid, save bill" is tapped at 16.0 s and the toast "Bill saved" shows. Caption: "Scan. Bill. UPI. Done." then "Stock drops as you sell." |
| 5 Editions | 17.0–19.0 | Trade names pop as background texture. "Made for your trade." with "23 READY-MADE EDITIONS". |
| 6 Outro | 19.0–23.0 | Logo and "Orvanta", "Know your next move.", "Free for 2 users · Paid plans from ₹499 per user per month", and a START FREE TRIAL button. |

Every cut lands on a beat (3.0, 7.0, 12.5, 17.0, 19.0). Busy-to-busy transitions are staggered, with the old content out before the new comes in.
