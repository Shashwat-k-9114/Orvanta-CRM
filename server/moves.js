// "Today's Moves": a short ranked list of what to do now, each with a message ready to send.
// Plain rules over the business's own records. No AI service, no cost, nothing sent automatically.
import { can } from '../shared/schema.js';
import { todayLocal } from '../shared/money.js';
import { addDays, formatMoney, region } from '../shared/region.js';
import { json, fail, readJson } from './util.js';
import { store } from './store.js';

import { CLOSED_STAGES as CLOSED } from '../shared/industries.js';
const FINISHED = ['done', 'cancelled', 'filed', 'shipped', 'paid', 'returned', 'departed', 'billed', 'churned'];
const rs = (v) => formatMoney(Math.round(v), region(), true);
const plus = (days) => addDays(todayLocal(), days);
const daysSince = (date) => Math.max(0, Math.round((new Date(todayLocal()) - new Date(String(date).slice(0, 10))) / 86400000));
const label = (s) => String(s || '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const first = (name) => String(name || '').split(' ')[0] || 'there';

const own = (what, words) => (what === 'your enquiry' ? words : what);
const MSG = {
  due: (v) => ({
    en: `Hi ${v.name}, a gentle reminder from ${v.biz}: ${v.amount} is pending for ${v.what}. Could you clear it today? Thank you.`,
    hi: `नमस्ते ${v.name} जी, ${v.biz} की ओर से एक विनम्र याद: ${v.what} के ${v.amount} बाकी हैं। क्या आज भुगतान हो सकेगा? धन्यवाद।`,
    es: `Hola, ${v.name}. Un recordatorio amable de ${v.biz}: queda pendiente ${v.amount} por ${v.what}. ¿Podría pagarlo hoy? Gracias.`,
    fr: `Bonjour ${v.name}, un petit rappel de ${v.biz} : ${v.amount} restent à régler pour ${v.what}. Pourriez-vous le faire aujourd’hui ? Merci.`,
    de: `Hallo ${v.name}, eine freundliche Erinnerung von ${v.biz}: ${v.amount} für ${v.what} sind noch offen. Können Sie das heute begleichen? Vielen Dank.`,
    pt: `Olá, ${v.name}. Um lembrete de ${v.biz}: falta pagar ${v.amount} referente a ${v.what}. Consegue pagar hoje? Obrigado.`,
    ar: `مرحباً ${v.name}، تذكير لطيف من ${v.biz}: ما زال مبلغ ${v.amount} مستحقاً عن ${v.what}. هل يمكنك تسديده اليوم؟ شكراً لك.`,
  }),
  follow: (v) => ({
    en: `Hi ${v.name}, this is ${v.me} from ${v.biz}. Following up on ${v.what}. When would be a good time to talk?`,
    hi: `नमस्ते ${v.name} जी, मेरा नाम ${v.me} है, ${v.biz} से। ${v.what === 'your enquiry' ? 'आपकी पूछताछ' : v.what} के बारे में बात करनी थी। आपको कब समय मिलेगा?`,
    es: `Hola, ${v.name}. Soy ${v.me}, de ${v.biz}. Le escribo por ${own(v.what, 'su consulta')}. ¿Cuándo le viene bien hablar?`,
    fr: `Bonjour ${v.name}, ici ${v.me} de ${v.biz}. Je reviens vers vous au sujet de ${own(v.what, 'votre demande')}. Quand seriez-vous disponible ?`,
    de: `Hallo ${v.name}, hier ist ${v.me} von ${v.biz}. Es geht um ${own(v.what, 'Ihre Anfrage')}. Wann passt Ihnen ein kurzes Gespräch?`,
    pt: `Olá, ${v.name}. Aqui é ${v.me}, de ${v.biz}. Escrevo sobre ${own(v.what, 'o seu pedido')}. Qual é o melhor horário para conversarmos?`,
    ar: `مرحباً ${v.name}، معك ${v.me} من ${v.biz}. أتواصل معك بخصوص ${own(v.what, 'استفسارك')}. ما الوقت المناسب للحديث؟`,
  }),
  remind: (v) => ({
    en: `Hi ${v.name}, a reminder from ${v.biz}: ${v.what} is on ${v.date}. Please reply to confirm.`,
    hi: `नमस्ते ${v.name} जी, ${v.biz} की ओर से याद: ${v.date} को ${v.what} है। कृपया जवाब देकर पुष्टि करें।`,
    es: `Hola, ${v.name}. Un recordatorio de ${v.biz}: ${v.what}, el ${v.date}. Responda para confirmar, por favor.`,
    fr: `Bonjour ${v.name}, un rappel de ${v.biz} : ${v.what}, le ${v.date}. Merci de répondre pour confirmer.`,
    de: `Hallo ${v.name}, eine Erinnerung von ${v.biz}: ${v.what} am ${v.date}. Bitte antworten Sie kurz zur Bestätigung.`,
    pt: `Olá, ${v.name}. Um lembrete de ${v.biz}: ${v.what}, em ${v.date}. Responda para confirmar, por favor.`,
    ar: `مرحباً ${v.name}، تذكير من ${v.biz}: ${v.what} بتاريخ ${v.date}. يرجى الرد للتأكيد.`,
  }),
  wish: (v) => ({
    en: `Happy birthday ${v.name}! Warm wishes from all of us at ${v.biz}.`,
    hi: `जन्मदिन की हार्दिक शुभकामनाएँ ${v.name} जी! ${v.biz} परिवार की ओर से।`,
    es: `¡Feliz cumpleaños, ${v.name}! Con cariño, todo el equipo de ${v.biz}.`,
    fr: `Joyeux anniversaire ${v.name} ! Toute l’équipe de ${v.biz} pense à vous.`,
    de: `Alles Gute zum Geburtstag, ${v.name}! Herzliche Grüße vom ganzen Team von ${v.biz}.`,
    pt: `Feliz aniversário, ${v.name}! Um abraço de toda a equipe de ${v.biz}.`,
    ar: `عيد ميلاد سعيد ${v.name}! أطيب التمنيات من فريق ${v.biz}.`,
  }),
};

export async function buildMoves(db, { user, org }) {
  const api = store(db, org);
  const { schema } = api;
  const cache = {};
  const of = async (type) => (schema[type] && can(schema, user.role, type, 'read') ? (cache[type] ||= await api.list(type)) : []);
  const today = todayLocal();
  const customers = await of('customers');
  const person = (id) => customers.find((c) => c.id === id);
  const moves = [];
  const add = (m) => moves.push(m);
  const contact = (c, links) => (c ? { name: c.name, phone: c.guardianPhone || c.phone || '', links } : null);
  const say = (kind, c, extra) => (c ? MSG[kind]({ name: first(c.name), biz: org.name, me: first(user.name), ...extra }) : null);

  // Money first.
  const money = can(schema, user.role, 'payments', 'read');
  const dueMove = (key, c, amount, what, to, since, links) => add({
    key, kind: 'money', score: 100 + Math.min(60, since) + Math.min(40, amount / 1000),
    title: `Collect ${rs(amount)}${c ? ` from ${c.name}` : ''}`, why: `${what}${since ? ` · waiting ${since} day${since > 1 ? 's' : ''}` : ''}`,
    hi: { title: `${c ? `${c.name} से ` : ''}${rs(amount)} लेने हैं`, why: `${what}${since ? ` · ${since} दिन से बाकी` : ''}` },
    amount, to, contact: contact(c, links), message: say('due', c, { amount: rs(amount), what }),
  });
  if (money) {
    for (const s of await of('sales')) {
      if (s.status === 'due') dueMove(`sale:${s.id}`, person(s.customerId), s.total, `bill ${s.number}`, `/app/r/sales/${s.id}`, daysSince(s.date), { customerId: s.customerId });
    }
    const paid = {};
    for (const p of await of('payments')) paid[p.orderId] = (paid[p.orderId] || 0) + (p.direction === 'refund' ? -1 : 1) * p.amount;
    for (const o of await of('orders')) {
      const balance = (Number(o.amount) || 0) - (paid[o.id] || 0);
      if (o.status !== 'cancelled' && balance > 0.5 && o.dueDate && o.dueDate <= today) dueMove(`order:${o.id}`, person(o.customerId), balance, o.number || o.title, `/app/r/orders/${o.id}`, daysSince(o.dueDate), { orderId: o.id });
    }
    for (const f of await of('fees')) {
      if (f.status === 'due' && f.due <= today) dueMove(`fee:${f.id}`, person(f.customerId), Number(f.amount), f.title, '/app/x/fees', daysSince(f.due), { customerId: f.customerId });
    }
  }

  for (const l of await of('leads')) {
    if (CLOSED.includes(l.stage) || !l.nextFollowUp || l.nextFollowUp > today) continue;
    const late = daysSince(l.nextFollowUp);
    add({
      key: `lead:${l.id}`, kind: 'sales', score: 70 + (l.priority === 'hot' ? 40 : 0) + Math.min(20, late),
      title: `Follow up with ${l.name}`, why: [l.interest, late ? `${late} day${late > 1 ? 's' : ''} overdue` : 'due today'].filter(Boolean).join(' · '),
      hi: { title: `${l.name} से दोबारा बात करें`, why: [l.interest, late ? `${late} दिन की देरी` : 'आज करना है'].filter(Boolean).join(' · ') },
      amount: Number(l.value) || 0, to: `/app/r/leads/${l.id}`, contact: contact(l, { leadId: l.id }), message: say('follow', l, { what: l.interest || 'your enquiry' }),
    });
  }
  for (const q of await of('quotations')) {
    if (q.status !== 'sent' || daysSince(q.updatedAt) < 3) continue;
    const c = person(q.customerId);
    add({ key: `quote:${q.id}`, kind: 'sales', score: 75, title: `Nudge ${c?.name || 'the client'} on ${q.number}`, why: `Sent ${daysSince(q.updatedAt)} days ago, no answer`, hi: { title: `${q.number} के लिए ${c?.name || 'ग्राहक'} को याद दिलाएँ`, why: `${daysSince(q.updatedAt)} दिन पहले भेजा, जवाब नहीं आया` }, amount: q.total, to: `/app/r/quotations/${q.id}`, contact: contact(c, { customerId: q.customerId }), message: say('follow', c, { what: q.title }) });
  }

  // Anything dated that belongs to the trade: appointments to confirm, renewals, expiries.
  for (const [type, def] of Object.entries(schema)) {
    const field = def.clash && !def.clash.weekly ? def.clash.date : def.alert;
    if (!field || ['fees', 'batches'].includes(type)) continue;
    for (const r of await of(type)) {
      const date = r[field];
      const horizon = def.clash ? plus(1) : plus(7);
      if (!date || date > horizon || date < (def.clash ? today : plus(-30)) || FINISHED.includes(r.status) || ['no-show', 'arrived', 'in-consult', 'seated', 'in-house'].includes(r.status) || r.walkIn) continue;
      const c = person(r.customerId);
      const name = def.fields[0].type !== 'ref' && r[def.title] ? r[def.title] : c?.name || def.one;
      const what = def.clash ? `your ${def.one.toLowerCase()}` : def.fields.find((f) => f.name === field).label.toLowerCase();
      add({
        key: `${type}:${r.id}:${date}`, kind: 'care', score: 60 + (date <= today ? 25 : 0),
        title: def.clash ? `Confirm ${name}` : `${def.one}: ${name}`,
        why: `${def.clash ? `${r[def.clash.start] || ''} ` : `${what} `}${date === today ? 'today' : date === plus(1) ? 'tomorrow' : date}`.trim(),
        hi: { title: def.clash ? `${name}: पुष्टि करें` : `${def.one}: ${name}`, why: `${def.clash ? `${r[def.clash.start] || ''} ` : `${what} `}${date === today ? 'आज' : date === plus(1) ? 'कल' : date}`.trim() },
        to: `/app/r/${type}/${r.id}`, contact: contact(c, { customerId: r.customerId }), message: say('remind', c, { what, date }),
      });
    }
  }

  // Hospitals: finish pending discharges, and tell referring doctors how their patient did.
  const referrers = await of('referrers');
  for (const a of await of('admissions')) {
    const c = person(a.customerId);
    if (a.status === 'discharge-pending') add({ key: `discharge:${a.id}`, kind: 'care', score: 92, title: `Finish discharge of ${c?.name || 'patient'}`, why: `${a.bed || 'Bed'} · bill and summary pending`, hi: { title: `${c?.name || 'मरीज़'} की छुट्टी पूरी करें`, why: `${a.bed || 'बेड'} · बिल और सारांश बाकी` }, to: `/app/r/admissions/${a.id}` });
    const ref = c?.referrerId && referrers.find((r) => r.id === c.referrerId);
    if (ref && a.status === 'discharged' && a.discharged && a.discharged >= plus(-3)) {
      add({ key: `referrer:${a.id}`, kind: 'care', score: 58, title: `Update Dr ${ref.name.replace(/^Dr\.?\s*/i, '')} on ${c.name}`, why: `Their patient was discharged ${a.discharged === today ? 'today' : `on ${a.discharged}`}`, hi: { title: `डॉ ${ref.name} को ${c.name} की जानकारी दें`, why: 'उनका भेजा मरीज़ डिस्चार्ज हो गया' }, to: `/app/r/admissions/${a.id}`,
        contact: { name: ref.name, phone: ref.phone || '', links: { customerId: c.id } },
        message: { en: `Dear Dr ${first(ref.name.replace(/^Dr\.?\s*/i, ''))}, thank you for referring ${c.name} to ${org.name}. ${a.condition ? `They were discharged in ${a.condition.replace('-', ' ')} condition` : 'They have been discharged'}${a.followUp ? `, with follow-up on ${a.followUp}` : ''}.`, hi: `डॉ ${ref.name} जी, ${c.name} को ${org.name} भेजने के लिए धन्यवाद। उन्हें छुट्टी दे दी गई है${a.followUp ? `, फॉलो-अप ${a.followUp} को है` : ''}।` } });
    }
  }
  const unpaid = (await of('onlineorders')).filter((o) => !o.settled && o.status === 'delivered' && o.date <= plus(-7));
  if (unpaid.length) {
    const due = unpaid.reduce((s, o) => s + (Number(o.payout) || Number(o.amount) || 0), 0);
    add({ key: `payouts:${today}`, kind: 'money', score: 95, amount: due, title: `Check ${unpaid.length} platform payout${unpaid.length > 1 ? 's' : ''}`, why: `${[...new Set(unpaid.map((o) => o.platform))].join(', ')} orders over a week old, not marked paid`, hi: { title: `${unpaid.length} ऑनलाइन ऑर्डर का भुगतान जाँचें`, why: 'एक हफ़्ते से पुराने, भुगतान दर्ज नहीं' }, to: '/app/r/onlineorders' });
  }
  const costly = (await of('recipes')).filter((r) => r.foodCostPct > 40);
  if (costly.length) add({ key: `foodcost:${today}`, kind: 'stock', score: 50, title: `${costly.length} dish${costly.length > 1 ? 'es' : ''} above 40% food cost`, why: costly.slice(0, 3).map((r) => `${r.name} ${r.foodCostPct}%`).join(', '), hi: { title: `${costly.length} व्यंजनों की लागत 40% से ज़्यादा`, why: costly.slice(0, 3).map((r) => r.name).join(', ') }, to: '/app/r/recipes' });
  if (schema.invoices?.fields.some((f) => f.name === 'ewayBill')) {
    for (const inv of await of('invoices')) {
      if (inv.docType !== 'tax-invoice' || inv.status === 'cancelled' || inv.ewayBill || !(Number(inv.total) > 50000) || inv.date < plus(-15)) continue;
      add({ key: `eway:${inv.id}`, kind: 'work', score: 86, title: `E-way bill for ${inv.number}`, why: `${rs(inv.total)} of goods; needed before they move`, hi: { title: `${inv.number} का ई-वे बिल`, why: `${rs(inv.total)} का माल; भेजने से पहले ज़रूरी` }, to: `/app/r/invoices/${inv.id}` });
    }
  }
  for (const m of await of('machines')) {
    if (m.status === 'breakdown') add({ key: `breakdown:${m.id}:${today}`, kind: 'work', score: 94, title: `${m.name} is down`, why: 'Marked breakdown. Get it repaired or move the work', hi: { title: `${m.name} बंद है`, why: 'ब्रेकडाउन। मरम्मत कराएँ या काम दूसरी मशीन पर डालें' }, to: `/app/r/machines/${m.id}` });
  }
  const held = (await of('inspections')).filter((q) => q.result === 'hold');
  if (held.length) add({ key: `qchold:${today}`, kind: 'work', score: 80, title: `${held.length} lot${held.length > 1 ? 's' : ''} on quality hold`, why: held.slice(0, 3).map((q) => q.title).join(', '), hi: { title: `${held.length} लॉट गुणवत्ता जाँच में रुके`, why: held.slice(0, 3).map((q) => q.title).join(', ') }, to: '/app/r/inspections' });
  // Startups: past-due and unhealthy accounts.
  for (const s of await of('subscriptions')) {
    const c = person(s.customerId);
    if (s.status === 'past-due') dueMove(`sub:${s.id}`, c, Number(s.mrr) || 0, `${s.title} subscription`, `/app/r/subscriptions/${s.id}`, s.renewal ? daysSince(s.renewal) : 0, { customerId: s.customerId });
    else if (s.health === 'red' && s.status === 'active') add({ key: `health:${s.id}`, kind: 'care', score: 72, amount: Number(s.mrr) || 0, title: `Save ${c?.name || s.title}`, why: 'Account health is red', hi: { title: `${c?.name || s.title} को बचाएँ`, why: 'खाते की हालत ख़राब है' }, to: `/app/r/subscriptions/${s.id}`, contact: contact(c, { customerId: s.customerId }), message: say('follow', c, { what: `how ${s.title} is working for you` }) });
  }
  // Travel: unconfirmed services close to the date, and passports that will not last the trip.
  for (const b of await of('servicebookings')) {
    if (b.status !== 'requested' || !b.serviceDate || b.serviceDate > plus(7) || b.serviceDate < today) continue;
    add({ key: `svc:${b.id}`, kind: 'work', score: 89, title: `Confirm ${b.title}`, why: `${label(b.kind)} on ${b.serviceDate}, still not confirmed by the supplier`, hi: { title: `${b.title} पक्का करें`, why: `${b.serviceDate} को है, सप्लायर से पुष्टि नहीं` }, to: `/app/r/servicebookings/${b.id}` });
  }
  if (schema.customers.fields.some((f) => f.name === 'passportExpiry')) {
    for (const o of await of('orders')) {
      const c = person(o.customerId);
      if (!c?.passportExpiry || !o.travelDate || o.travelDate < today || o.travelDate > plus(90) || o.status === 'cancelled') continue;
      const limit = addDays(o.travelDate, 182);
      if (c.passportExpiry < limit) add({ key: `passport:${o.id}`, kind: 'care', score: 87, title: `${c.name}'s passport may not be valid enough`, why: `Expires ${c.passportExpiry}; most countries want 6 months beyond ${o.travelDate}`, hi: { title: `${c.name} का पासपोर्ट जाँचें`, why: `${c.passportExpiry} को ख़त्म; यात्रा के बाद 6 महीने चाहिए` }, to: `/app/r/customers/${c.id}`, contact: contact(c, { customerId: c.id }), message: { en: `Hi ${first(c.name)}, ${org.name} here. Your passport expires on ${c.passportExpiry}; many countries need 6 months' validity after travel. Please check whether you need to renew before ${o.travelDate}.`, hi: `नमस्ते ${first(c.name)} जी, ${org.name} से। आपका पासपोर्ट ${c.passportExpiry} को ख़त्म हो रहा है; कई देशों में यात्रा के बाद 6 महीने की वैधता चाहिए। कृपया देख लें।` } });
    }
  }
  // Field teams: claims waiting for a manager.
  const claims = (await of('expenseclaims')).filter((c) => c.status === 'submitted');
  if (claims.length && ['owner', 'manager'].includes(user.role)) add({ key: `claims:${today}`, kind: 'work', score: 60, amount: claims.reduce((s, c) => s + (Number(c.amount) || 0), 0), title: `Approve ${claims.length} travel claim${claims.length > 1 ? 's' : ''}`, why: 'Submitted by the field team', hi: { title: `${claims.length} यात्रा दावे मंज़ूर करें`, why: 'फ़ील्ड टीम ने भेजे हैं' }, to: '/app/r/expenseclaims' });
  // Real estate: instalments to collect, and properties that fit a buyer's brief.
  if (money) for (const i of await of('installments')) {
    if (i.status === 'due' && i.due && i.due <= plus(3)) dueMove(`inst:${i.id}`, person(i.customerId), Number(i.amount) || 0, i.title, `/app/r/installments/${i.id}`, i.due <= today ? daysSince(i.due) : 0, { customerId: i.customerId });
  }
  const props = (await of('properties')).filter((p) => p.status === 'available');
  if (props.length) {
    for (const l of await of('leads')) {
      if (CLOSED.includes(l.stage) || !l.budgetMax) continue;
      const fit = props.filter((p) => Number(p.price) <= Number(l.budgetMax) * 1.05 && (!l.wantKind || p.kind === l.wantKind) && (!l.wantBhk || p.bhk === l.wantBhk) && (!l.wantArea || String(p.location || '').toLowerCase().includes(String(l.wantArea).toLowerCase())));
      if (fit.length) add({ key: `match:${l.id}:${fit.map((p) => p.id).sort().join('.').slice(0, 60)}`, kind: 'sales', score: 74, amount: Number(l.budgetMax), title: `${fit.length} propert${fit.length > 1 ? 'ies match' : 'y matches'} ${l.name}`, why: fit.slice(0, 2).map((p) => `${p.title}, ${rs(p.price)}`).join(' · '), hi: { title: `${l.name} के लिए ${fit.length} प्रॉपर्टी`, why: fit.slice(0, 2).map((p) => p.title).join(' · ') }, to: `/app/r/leads/${l.id}`, contact: contact(l, { leadId: l.id }), message: { en: `Hi ${first(l.name)}, ${org.name} here. ${fit.length > 1 ? `${fit.length} properties` : 'A property'} within your budget just came up: ${fit.slice(0, 3).map((p) => `${p.title} (${rs(p.price)})`).join(', ')}. Shall I arrange a site visit?`, hi: `नमस्ते ${first(l.name)} जी, ${org.name} से। आपके बजट में ${fit.length} प्रॉपर्टी उपलब्ध हैं: ${fit.slice(0, 3).map((p) => p.title).join(', ')}। क्या साइट विज़िट रखें?` } });
    }
  }
  // Salons and gyms: bring back the regulars who drifted, renew members before they lapse.
  const lastSeen = {};
  for (const type of ['appointments', 'gymvisits']) {
    if (!['salon', 'fitness'].includes(org.industry)) break;
    for (const r of await of(type)) if (r.customerId && (type === 'gymvisits' || r.status === 'done') && r.date > (lastSeen[r.customerId] || '')) lastSeen[r.customerId] = r.date;
  }
  const quiet = org.industry === 'fitness' ? 10 : 45;
  for (const [id, last] of Object.entries(lastSeen)) {
    const c = person(id);
    const gone = daysSince(last);
    if (!c || gone < quiet || gone > 120 || (c.membershipEnds && c.membershipEnds < today) || (c.freezeUntil && c.freezeUntil >= today)) continue;
    add({ key: `winback:${id}:${last}`, kind: 'care', score: 64, title: `Invite ${c.name} back`, why: `Last ${org.industry === 'fitness' ? 'check-in' : 'visit'} ${gone} days ago`, hi: { title: `${c.name} को वापस बुलाएँ`, why: `${gone} दिन से नहीं आए` }, to: `/app/r/customers/${id}`, contact: contact(c, { customerId: id }), message: org.industry === 'fitness' ? { en: `Hi ${first(c.name)}, we've missed you at ${org.name}! Your plan is still active. Want us to book a session with your trainer this week?`, hi: `नमस्ते ${first(c.name)} जी, ${org.name} में आपकी कमी खली! आपका प्लान चालू है। इस हफ़्ते ट्रेनर के साथ सेशन बुक करें?` } : { en: `Hi ${first(c.name)}, it's been a while since your last visit to ${org.name}. Shall we book your next appointment? Reply with a day that suits you.`, hi: `नमस्ते ${first(c.name)} जी, ${org.name} आए काफ़ी समय हो गया। अगली अपॉइंटमेंट बुक करें? सुविधा का दिन बताइए।` } });
  }
  if (org.industry === 'fitness') {
    for (const c of customers) {
      if (!c.membershipEnds || c.membershipEnds < plus(-7) || c.membershipEnds > plus(7)) continue;
      add({ key: `renew:${c.id}:${c.membershipEnds}`, kind: 'money', score: 96, title: `Renew ${c.name}'s membership`, why: c.membershipEnds < today ? `Lapsed on ${c.membershipEnds}` : `Ends ${c.membershipEnds === today ? 'today' : c.membershipEnds}`, hi: { title: `${c.name} की सदस्यता नवीनीकृत करें`, why: `${c.membershipEnds} को ख़त्म` }, amount: 0, to: `/app/r/customers/${c.id}`, contact: contact(c, { customerId: c.id }), message: { en: `Hi ${first(c.name)}, your ${c.plan || 'membership'} at ${org.name} ${c.membershipEnds < today ? 'ended' : 'ends'} on ${c.membershipEnds}. Renew now to keep your streak going. Shall I send the payment link?`, hi: `नमस्ते ${first(c.name)} जी, ${org.name} में आपकी सदस्यता ${c.membershipEnds} को ख़त्म ${c.membershipEnds < today ? 'हो गई' : 'हो रही है'}। अभी नवीनीकरण करें?` } });
    }
  }
  // Agencies: approved extra work that has not been billed yet.
  for (const r of await of('changerequests')) {
    if (r.status === 'approved' && Number(r.amount) > 0) add({ key: `cr:${r.id}`, kind: 'money', score: 90, amount: Number(r.amount), title: `Bill change request: ${r.title}`, why: 'Approved by the client, not invoiced yet', hi: { title: `बदलाव का बिल बनाएँ: ${r.title}`, why: 'क्लाइंट ने मंज़ूर किया, बिल बाकी' }, to: `/app/r/changerequests/${r.id}` });
  }
  // Construction: finished milestones to bill, material requests waiting on a manager.
  for (const ms of await of('milestones')) {
    if (ms.status === 'done' && Number(ms.amount) > 0) add({ key: `ms:${ms.id}`, kind: 'money', score: 97, amount: Number(ms.amount), title: `Raise the bill for ${ms.title}`, why: 'Milestone done, not billed yet', hi: { title: `${ms.title} का बिल बनाएँ`, why: 'काम पूरा, बिल बाकी' }, to: `/app/r/milestones/${ms.id}` });
  }
  const indents = (await of('indents')).filter((i) => i.status === 'requested');
  if (indents.length && ['owner', 'manager'].includes(user.role)) add({ key: `indents:${today}`, kind: 'work', score: 83, title: `Approve ${indents.length} material request${indents.length > 1 ? 's' : ''}`, why: indents.slice(0, 3).map((i) => i.title).join(', '), hi: { title: `${indents.length} सामग्री माँग मंज़ूर करें`, why: indents.slice(0, 3).map((i) => i.title).join(', ') }, to: '/app/r/indents?view=board' });
  // Vehicles: every paper that lapses (insurance, permit, fitness, PUC, road tax).
  const PAPERS = [['insuranceExpiry', 'Insurance'], ['permitExpiry', 'Permit'], ['fitnessExpiry', 'Fitness certificate'], ['pucExpiry', 'PUC'], ['roadTaxExpiry', 'Road tax']];
  for (const v of await of('vehicles')) {
    for (const [k, what] of PAPERS) {
      if (!v[k] || v[k] > plus(15) || v[k] < plus(-30) || schema.vehicles.alert === k) continue;
      const c = person(v.customerId);
      add({ key: `paper:${v.id}:${k}:${v[k]}`, kind: c ? 'sales' : 'work', score: 76 + (v[k] < today ? 10 : 0), title: `${what} for ${v.plate} ${v[k] < today ? 'has lapsed' : 'is due'}`, why: `${v[k] < today ? 'Lapsed' : 'Expires'} ${v[k]}${c ? ` · ${c.name}` : ''}`, hi: { title: `${v.plate}: ${what} ${v[k] < today ? 'ख़त्म' : 'जल्द ख़त्म'}`, why: v[k] }, to: `/app/r/vehicles/${v.id}`, contact: contact(c, { customerId: v.customerId }), message: c ? { en: `Hi ${first(c.name)}, ${org.name} here. The ${what.toLowerCase()} for your vehicle ${v.plate} ${v[k] < today ? 'lapsed' : 'expires'} on ${v[k]}. We can renew it for you. Shall we?`, hi: `नमस्ते ${first(c.name)} जी, ${org.name} से। आपकी गाड़ी ${v.plate} का ${what} ${v[k]} को ख़त्म ${v[k] < today ? 'हो गया' : 'हो रहा है'}। हम नवीनीकरण करा दें?` } : null });
    }
  }
  if (org.industry === 'logistics') {
    for (const o of await of('orders')) {
      if (o.status === 'delivered' && !o.podReceived && o.deliveredOn && o.deliveredOn <= plus(-3)) add({ key: `pod:${o.id}`, kind: 'work', score: 84, title: `Collect proof of delivery for ${o.lrNumber || o.number}`, why: `Delivered ${o.deliveredOn}; billing waits on the POD`, hi: { title: `${o.lrNumber || o.number} की POD लें`, why: `${o.deliveredOn} को पहुँचा` }, to: `/app/r/orders/${o.id}` });
    }
  }
  if (org.industry === 'automotive') {
    for (const o of await of('orders')) {
      if (o.status !== 'ready' || daysSince(o.updatedAt) < 1) continue;
      const c = person(o.customerId);
      add({ key: `collect:${o.id}`, kind: 'care', score: 79, title: `${c?.name || 'Customer'} to collect their vehicle`, why: `Ready for ${daysSince(o.updatedAt)} day${daysSince(o.updatedAt) > 1 ? 's' : ''}`, hi: { title: `${c?.name || 'ग्राहक'} गाड़ी ले जाएँ`, why: 'गाड़ी तैयार है' }, to: `/app/r/orders/${o.id}`, contact: contact(c, { customerId: o.customerId }), message: c ? { en: `Hi ${first(c.name)}, your vehicle is ready at ${org.name}. Please collect it at your convenience; the bill will be ready at the desk.`, hi: `नमस्ते ${first(c.name)} जी, आपकी गाड़ी ${org.name} पर तैयार है। सुविधा अनुसार ले जाएँ।` } : null });
    }
  }
  // Events: vendors still unconfirmed in the last week.
  for (const r of await of('runsheet')) {
    if (r.status !== 'planned' || !r.date || r.date > plus(7) || r.date < today) continue;
    add({ key: `vendor:${r.id}`, kind: 'work', score: 88, title: `Confirm ${r.title}`, why: `Needed on ${r.date}, vendor not confirmed`, hi: { title: `${r.title} पक्का करें`, why: `${r.date} को चाहिए` }, to: `/app/r/runsheet/${r.id}` });
  }
  // NGOs: thank every donor, and watch foreign money.
  for (const d of await of('donations')) {
    const c = person(d.customerId);
    if (!d.thanked && d.date >= plus(-14)) add({ key: `thank:${d.id}`, kind: 'care', score: 77, amount: Number(d.amount) || 0, title: `Thank ${c?.name || 'the donor'}`, why: `${rs(d.amount)} on ${d.date}${d.section === '80G' ? ' · send the 80G receipt' : ''}`, hi: { title: `${c?.name || 'दानदाता'} को धन्यवाद दें`, why: `${rs(d.amount)} का दान` }, to: `/app/r/donations/${d.id}`, contact: contact(c, { customerId: d.customerId }), message: c ? { en: `Dear ${first(c.name)}, thank you for your gift of ${rs(d.amount)} to ${org.name}. It goes straight to ${d.programme || 'our work'}. ${d.section === '80G' ? 'Your 80G receipt is attached. ' : ''}We will share how it helped.`, hi: `प्रिय ${first(c.name)} जी, ${org.name} को ${rs(d.amount)} के दान के लिए हार्दिक धन्यवाद। ${d.section === '80G' ? 'आपकी 80G रसीद संलग्न है। ' : ''}हम बताते रहेंगे कि इससे क्या मदद हुई।` } : null });
    if (d.foreign && d.date >= plus(-7)) add({ key: `fcra:${d.id}`, kind: 'work', score: 91, title: `Foreign contribution from ${c?.name || 'a donor'}`, why: 'Must arrive in your FCRA account and be reported; do not mix it with Indian funds', hi: { title: 'विदेशी अंशदान', why: 'FCRA खाते में ही आना चाहिए' }, to: `/app/r/donations/${d.id}` });
  }
  for (const l of await of('labs')) {
    if (l.status !== 'reported') continue;
    const c = person(l.customerId);
    add({ key: `lab:${l.id}`, kind: 'care', score: 78, title: `Send report to ${c?.name || 'the patient'}`, why: `${l.number || 'Lab order'} is ready`, hi: { title: `${c?.name || 'मरीज़'} को रिपोर्ट भेजें`, why: `${l.number || 'लैब जाँच'} तैयार है` }, to: `/app/r/labs/${l.id}`, contact: contact(c, { customerId: l.customerId }), message: c ? { en: `Hi ${first(c.name)}, your lab report from ${org.name} is ready. You can collect it or we can send it here.`, hi: `नमस्ते ${first(c.name)} जी, ${org.name} से आपकी लैब रिपोर्ट तैयार है। आप ले जा सकते हैं या हम यहीं भेज दें।` } : null });
  }
  const low = (await of('products')).filter((p) => p.reorderLevel > 0 && (Number(p.stock) || 0) <= p.reorderLevel);
  if (low.length) add({ key: `low:${today}`, kind: 'stock', score: 85, title: `Reorder ${low.length} item${low.length > 1 ? 's' : ''}`, why: low.slice(0, 3).map((p) => p.name).join(', '), hi: { title: `${low.length} सामान दोबारा मँगाएँ`, why: low.slice(0, 3).map((p) => p.name).join(', ') }, to: '/app/x/inventory' });
  const expiring = (await of('batches')).filter((b) => b.qty > 0 && b.expiry && b.expiry <= plus(30));
  if (expiring.length) add({ key: `expiry:${today}`, kind: 'stock', score: 82, title: `${expiring.length} batch${expiring.length > 1 ? 'es' : ''} expiring`, why: 'Within 30 days. Sell, return or write off.', hi: { title: `${expiring.length} बैच की एक्सपायरी पास है`, why: '30 दिन के अंदर। बेचें, लौटाएँ या बट्टे खाते में डालें।' }, to: '/app/r/batches' });

  for (const t of await of('tasks')) {
    if (t.status !== 'open' || (t.due && t.due > today)) continue;
    add({ key: `task:${t.id}`, kind: 'work', score: t.priority === 'high' ? 90 : 55, title: t.title, why: t.due && t.due < today ? 'Overdue task' : 'Task for today', hi: { title: t.title, why: t.due && t.due < today ? 'देरी वाला काम' : 'आज का काम' }, to: `/app/r/tasks/${t.id}` });
  }
  for (const t of await of('tickets')) {
    if (t.status === 'resolved' || !t.due || t.due > today) continue;
    add({ key: `ticket:${t.id}`, kind: 'care', score: 88, title: `Resolve: ${t.subject}`, why: 'Past its resolve-by date', hi: { title: `सुलझाएँ: ${t.subject}`, why: 'तय तारीख निकल चुकी है' }, to: `/app/r/tickets/${t.id}`, contact: contact(person(t.customerId), { customerId: t.customerId }) });
  }
  for (const c of customers) {
    if (c.dob?.slice(5) === today.slice(5)) add({ key: `birthday:${c.id}:${today}`, kind: 'care', score: 40, title: `Wish ${c.name}`, why: 'Birthday today', hi: { title: `${c.name} को शुभकामनाएँ दें`, why: 'आज जन्मदिन है' }, to: `/app/r/customers/${c.id}`, contact: contact(c, { customerId: c.id }), message: say('wish', c, {}) });
  }

  const states = await db.all('SELECT move_key, state, until FROM moves WHERE org_id = ? AND until >= ?', org.id, today);
  const hidden = new Set(states.map((s) => s.move_key));
  const open = moves.filter((m) => !hidden.has(m.key)).sort((a, b) => b.score - a.score);
  const week = plus(-6);
  return {
    items: open.slice(0, 60).map(({ score, ...m }) => m),
    total: open.length,
    atStake: Math.round(open.filter((m) => m.kind === 'money').reduce((s, m) => s + m.amount, 0)),
    doneToday: states.filter((s) => s.state === 'done' && s.until === today).length,
    collectedWeek: money ? Math.round((await of('payments')).filter((p) => p.date >= week).reduce((s, p) => s + (p.direction === 'refund' ? -1 : 1) * p.amount, 0)) : null,
  };
}

export async function movesRoutes(request, env, current) {
  if (request.method === 'GET') return json(await buildMoves(env.db, current));
  if (request.method !== 'POST') fail(405, 'Method not allowed');
  const { key, action } = await readJson(request, 2000);
  if (typeof key !== 'string' || !key || key.length > 120 || !['done', 'snooze', 'undo'].includes(action)) fail(400, 'Invalid move');
  const { org, user } = current;
  if (action === 'undo') await env.db.run('DELETE FROM moves WHERE org_id = ? AND move_key = ?', org.id, key);
  else {
    // "Done" hides it for today (it returns tomorrow if still unresolved); "later" hides it for three days.
    await env.db.run('INSERT INTO moves (org_id, move_key, state, until, user_id) VALUES (?,?,?,?,?) ON CONFLICT(org_id, move_key) DO UPDATE SET state = excluded.state, until = excluded.until, user_id = excluded.user_id',
      org.id, key, action, action === 'done' ? todayLocal() : plus(3), user.id);
  }
  return json({ ok: true });
}
