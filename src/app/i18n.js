// Screen language for the app (English or Hindi). Section names from the industry pack stay in English for now.
import { useEffect, useState } from 'react';

const KEY = 'lang';
const EVENT = 'orvanta-lang';

const HI = {
  'Good morning': 'सुप्रभात',
  'Good afternoon': 'नमस्कार',
  'Good evening': 'शुभ संध्या',
  'Finding your next moves…': 'आपके अगले काम ढूँढ रहे हैं…',
  'All clear. Beautiful.': 'सब काम पूरे। बहुत बढ़िया।',
  'is waiting to be collected': 'वसूली बाकी है',
  'move to make today': 'काम आज करना है',
  'moves to make today': 'काम आज करने हैं',
  'collected this week': 'इस हफ्ते मिले',
  'See all numbers': 'सारे आँकड़े देखें',
  'done today': 'आज पूरे',
  Everything: 'सब',
  Money: 'पैसा',
  Sales: 'बिक्री',
  People: 'लोग',
  Stock: 'स्टॉक',
  Tasks: 'काम',
  Done: 'हो गया',
  Later: 'बाद में',
  Send: 'भेजें',
  'Sent on WhatsApp': 'WhatsApp पर भेज दिया',
  Call: 'कॉल',
  Open: 'खोलें',
  WhatsApp: 'WhatsApp',
  'Message preview': 'संदेश',
  Undo: 'वापस लें',
  'Nothing is waiting. Add something and it will show up here when it needs you.': 'कुछ बाकी नहीं है। कुछ जोड़ें, ज़रूरत पड़ने पर वह यहाँ दिखेगा।',
  'Import a spreadsheet': 'स्प्रेडशीट से डेटा लाएँ',
  'swipe-tip': 'फ़ोन पर: काम पूरा होने पर दाएँ, बाद के लिए बाएँ स्वाइप करें। संदेशों में “{org}” का नाम जाता है; भेजने का बटन आप ही दबाते हैं।',
  Language: 'भाषा',
  Today: 'आज',
  Numbers: 'आँकड़े',
  'Platform console': 'प्लेटफ़ॉर्म कंसोल',
  Work: 'काम',
  'Day report': 'दिन की रिपोर्ट',
  'Room calendar': 'कमरों का कैलेंडर',
  'Day view': 'दिन का शेड्यूल',
  'Import & backup': 'इम्पोर्ट और बैकअप',
  'GST & Tally': 'GST और Tally',
  'Your industry': 'आपका कारोबार',
  Operations: 'संचालन',
  Finance: 'हिसाब-किताब',
  Setup: 'सेटअप',
  'Stock & purchasing': 'स्टॉक और खरीद',
  Account: 'खाता',
  Team: 'टीम',
  'Plan & billing': 'प्लान और बिल',
  'Activity log': 'गतिविधि लॉग',
  Settings: 'सेटिंग्स',
  'Search everything…': 'सब कुछ खोजें…',
  'No matches': 'कुछ नहीं मिला',
  Menu: 'मेनू',
  'Create new': 'नया बनाएँ',
};

export const getLang = () => {
  try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; }
};

export function setLang(lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en-IN';
  window.dispatchEvent(new Event(EVENT));
}

/** Translate a fixed English phrase; unknown phrases fall back to English. */
export const tr = (lang, text, vars = {}) => {
  const out = (lang === 'hi' && HI[text]) || text;
  return out.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
};

/** Current language plus a translate function; every screen using it updates when the toggle changes. */
export function useLang() {
  const [lang, set] = useState(getLang);
  useEffect(() => {
    const on = () => set(getLang());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  return { lang, t: (text, vars) => tr(lang, text, vars), setLang };
}
