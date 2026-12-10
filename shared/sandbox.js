// Sample data for the try-it-yourself demo on each industry page. All people and businesses are invented.

export const NAMES = ['Ravi Kumar', 'Neha Gupta', 'Imran Shaikh', 'Priya Nair', 'Arjun Mehta', 'Sana Khan', 'Kabir Singh', 'Ananya Rao', 'Farah Ali', 'Rohit Verma', 'Diya Iyer', 'Vikram Joshi'];

// What is sold or quoted: [name, price in rupees]
export const ITEMS = {
  general: [['Consultation', 800], ['Repair visit', 1200], ['Spare part', 450], ['Annual plan', 6000]],
  clinic: [['Consultation', 500], ['Follow-up visit', 300], ['Blood test', 650], ['Dressing', 200]],
  hospital: [['OPD consultation', 700], ['X-ray', 900], ['Room, per day', 3500], ['Pharmacy', 420]],
  retail: [['Basmati rice 5 kg', 650], ['Sunflower oil 1 L', 165], ['Tea 500 g', 240], ['Soap pack', 120]],
  restaurant: [['Paneer tikka', 280], ['Dal makhani', 240], ['Butter naan', 60], ['Masala chai', 40]],
  hotel: [['Deluxe room, 1 night', 3200], ['Breakfast', 350], ['Laundry', 200], ['Airport pickup', 900]],
  manufacturing: [['Wall brackets, 100', 4800], ['Sheet cutting', 2500], ['Powder coating', 1800], ['Delivery', 1200]],
  msme: [['Tea, 10 cartons', 4200], ['Biscuits, 10 cartons', 3600], ['Soap, 5 cartons', 2900], ['Transport', 600]],
  startup: [['Growth plan, 1 year', 48000], ['Onboarding', 15000], ['5 extra seats', 9000], ['Priority support', 6000]],
  travel: [['Ladakh, per person', 42000], ['Flights', 11000], ['Hotel upgrade', 6500], ['Travel insurance', 1200]],
  education: [['Tuition, monthly', 3500], ['Admission fee', 5000], ['Books', 1800], ['Transport, monthly', 1200]],
  college: [['Semester fee', 24000], ['Exam fee', 1500], ['Library fee', 800], ['Hostel, monthly', 6000]],
  fieldsales: [['Tea, 10 cartons', 4200], ['Snacks, 10 cartons', 3100], ['Display stand', 1500], ['Freight', 400]],
  realestate: [['Booking amount', 50000], ['Documentation', 15000], ['Interior package', 250000], ['Parking slot', 300000]],
  salon: [['Haircut', 350], ['Hair colour', 1800], ['Facial', 1200], ['Manicure', 500]],
  fitness: [['Monthly membership', 1500], ['Personal training, 8', 4000], ['Protein shake', 150], ['Locker, monthly', 300]],
  professional: [['GST return filing', 2500], ['Income tax return', 3000], ['Company audit', 25000], ['Consultation, 1 hour', 1500]],
  agency: [['Launch film', 85000], ['Social media, monthly', 45000], ['Logo design', 20000], ['Photo shoot', 30000]],
  construction: [['Slab casting', 200000], ['Cement, 50 bags', 21000], ['Labour, weekly', 36000], ['Interior design', 75000]],
  logistics: [['Delhi to Jaipur, full truck', 18000], ['Part load, per tonne', 3100], ['Loading', 1500], ['Transit insurance', 900]],
  automotive: [['General service', 2800], ['Oil filter', 450], ['Wheel alignment', 900], ['Car wash', 400]],
  events: [['Wedding decor', 150000], ['Catering, per plate', 900], ['Photography', 60000], ['Sound and lights', 45000]],
  nonprofit: [['Programme sponsorship', 25000], ['A child’s schooling, 1 year', 12000], ['Meal drive', 5000], ['Medical camp', 30000]],
};

// Trades that bill at a counter; the rest send quotations.
export const COUNTER = ['general', 'clinic', 'hospital', 'retail', 'restaurant', 'msme', 'salon', 'fitness', 'automotive'];

// The trade tab. Bookings: rows x columns, with some already taken.
const times = (list) => list;
export const TRADE = {
  clinic: { type: 'book', label: 'Appointments', rows: times(['10:00', '10:30', '11:00', '11:30', '12:00', '12:30']), cols: ['Dr Asha', 'Dr Rao'], taken: [[0, 0], [2, 1], [3, 0]] },
  hospital: { type: 'book', label: 'Appointments', rows: times(['9:00', '9:30', '10:00', '10:30', '11:00', '11:30']), cols: ['OPD 1', 'OPD 2'], taken: [[0, 1], [1, 0], [4, 1]] },
  salon: { type: 'book', label: 'Appointments', rows: times(['11:00', '12:00', '13:00', '15:00', '16:00', '17:00']), cols: ['Chair 1', 'Chair 2'], taken: [[0, 0], [3, 1]] },
  fitness: { type: 'book', label: 'Classes', rows: times(['6:00', '7:00', '8:00', '17:00', '18:00', '19:00']), cols: ['Yoga', 'Strength'], taken: [[1, 0], [4, 1], [5, 0]] },
  restaurant: { type: 'book', label: 'Reservations', rows: times(['19:00', '19:30', '20:00', '20:30', '21:00', '21:30']), cols: ['Table 1', 'Table 2', 'Table 3'], taken: [[2, 0], [2, 1], [3, 2]] },
  hotel: { type: 'book', label: 'Rooms', rows: ['Room 101', 'Room 102', 'Room 103', 'Room 104', 'Room 105'], cols: ['Mon', 'Tue', 'Wed'], taken: [[0, 0], [0, 1], [2, 2], [3, 1]] },
  education: { type: 'register', label: 'Attendance', group: 'Grade 5' },
  college: { type: 'register', label: 'Attendance', group: 'B.Com, year 2' },
  fieldsales: { type: 'visits', label: 'Visits', places: ['Sharma Stores', 'Gupta Traders', 'Verma Agencies', 'New Delhi Mart'], outcomes: ['Order taken', 'Payment collected', 'Follow-up', 'Shop closed'] },
  realestate: { type: 'visits', label: 'Site visits', places: ['The Kapoors', 'Anita Joshi', 'The Jains', 'The Mehras'], outcomes: ['Liked it', 'Second visit', 'Token paid', 'Not interested'] },
  retail: { type: 'stock', label: 'Stock', supplier: 'City Wholesale', items: [['Basmati rice 5 kg', 12, 10], ['Sunflower oil 1 L', 9, 8], ['Tea 500 g', 20, 10], ['Soap pack', 7, 6]] },
  general: { type: 'stock', label: 'Stock', supplier: 'Your usual supplier', items: [['Printer paper', 30, 20], ['Ink cartridge', 6, 5], ['Packing tape', 12, 10], ['Envelopes', 50, 40]] },
  msme: { type: 'stock', label: 'Stock', supplier: 'Brand distributor', items: [['Tea cartons', 18, 10], ['Biscuit cartons', 9, 8], ['Soap cartons', 25, 10], ['Detergent cartons', 11, 10]] },
  manufacturing: { type: 'stock', label: 'Materials', supplier: 'Steel supplier', items: [['Steel sheet', 84, 80], ['Bolts, box', 14, 10], ['Powder paint, kg', 22, 20], ['Packing cartons', 60, 50]] },
  construction: { type: 'stock', label: 'Materials', supplier: 'Building supplies', items: [['Cement bags', 55, 50], ['Steel bars, tonne', 5, 3], ['Sand, truck', 3, 2], ['Tiles, box', 40, 30]] },
  automotive: { type: 'stock', label: 'Parts', supplier: 'Parts dealer', items: [['Oil filter', 6, 5], ['Engine oil, litre', 24, 20], ['Brake pads', 5, 4], ['Air filter', 8, 5]] },
};

export const MESSAGES = {
  due: { en: (v) => `Hi ${v.name}, a gentle reminder from ${v.biz}: ${v.amount} is pending for ${v.what}. Could you clear it today? Thank you.`, hi: (v) => `नमस्ते ${v.name} जी, ${v.biz} की ओर से एक विनम्र याद: ${v.what} के ${v.amount} बाकी हैं। क्या आज भुगतान हो सकेगा? धन्यवाद।` },
  follow: { en: (v) => `Hi ${v.name}, this is ${v.me} from ${v.biz}. Following up on ${v.what}. When would be a good time to talk?`, hi: (v) => `नमस्ते ${v.name} जी, मेरा नाम ${v.me} है, ${v.biz} से। ${v.what} के बारे में बात करनी थी। आपको कब समय मिलेगा?` },
  remind: { en: (v) => `Hi ${v.name}, a reminder from ${v.biz} about ${v.what}. Please reply to confirm.`, hi: (v) => `नमस्ते ${v.name} जी, ${v.biz} की ओर से ${v.what} की याद। कृपया जवाब देकर पुष्टि करें।` },
  wish: { en: (v) => `Happy birthday ${v.name}! Warm wishes from all of us at ${v.biz}.`, hi: (v) => `जन्मदिन की हार्दिक शुभकामनाएँ ${v.name} जी! ${v.biz} परिवार की ओर से।` },
  absent: { en: (v) => `Hello, ${v.name} was marked absent today. Please let us know if all is well. ${v.biz}`, hi: (v) => `नमस्ते, ${v.name} आज अनुपस्थित रहे। कृपया बताएँ कि सब ठीक है। ${v.biz}` },
};
