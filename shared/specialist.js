// Specialist tools layered on the industry packs: which screens each gets, and the extra data behind them.
const items = (name, label, columns) => ({ name, label, type: 'items', columns: columns.map(([key, l, type = 'text']) => ({ key, label: l, type })) });
const charges = items('charges', 'Extra charges', [['desc', 'Description'], ['qty', 'Qty', 'number'], ['price', 'Rate', 'number']]);
const mod = (key, label, one, fields, o = {}) => ({ key, label, one, fields, ...o });

const rooms = mod('rooms', 'Rooms', 'Room', ['name:t* Room number', 'kind Room type', 'rate:m Nightly rate', 'floor', 'maxGuests:n Max guests', 'icalImport:l Booking-site calendars to import (one https link per line)'], { icon: 'home', write: 'ops' });
const beds = mod('beds', 'Beds', 'Bed', ['name:t* Bed number', 'ward', 'rate:m Rate per day', 'status:free|occupied|cleaning|blocked=free'], { board: 'status', icon: 'home', write: 'ops' });
const batches = mod('batches', 'Batches & expiry', 'Batch', ['batchNo:t* Batch number', 'productId:>products Item', 'qty:n Quantity', 'expiry:d'], { managed: true, alert: 'expiry', icon: 'clock' });
const purchases = mod('purchases', 'Goods received', 'Receipt note', ['number', 'date:d', 'vendorId:>vendors Supplier', 'total:m Cost value', items('lines', 'Items', [['desc', 'Item'], ['qty', 'Qty', 'number'], ['cost', 'Unit cost', 'number'], ['batchNo', 'Batch'], ['expiry', 'Expiry']])], { managed: true, number: 'GR', icon: 'truck', group: 'Stock' });
const fees = mod('fees', 'Fees & dues', 'Fee', ['title:t*', 'customerId:>customers*', 'amount:m*', 'due:d*', 'status:due|paid=due'], { alert: 'due', board: 'status', icon: 'rupee' });
const tabs = mod('tabs', 'Table orders', 'Table order', ['table:t*', 'status:open|billed|cancelled=open', items('lines', 'Items', [['name', 'Item'], ['qty', 'Qty', 'number'], ['price', 'Rate', 'number'], ['state', 'Kitchen']])], { managed: true, icon: 'file' });
const tables = mod('tables', 'Tables', 'Table', ['name:t* Table name', 'seats:n', 'area'], { icon: 'home', write: 'ops' });
const boms = mod('boms', 'Bills of materials', 'Bill of materials', ['title:t* Name', 'productId:>products* Makes', items('components', 'Materials per unit', [['productId', 'Material', 'product'], ['qty', 'Qty per unit', 'number']])], { icon: 'file', write: 'ops' });

const col = (key, label, type = 'text') => ({ key, label, type });
const purchaseorders = mod('purchaseorders', 'Purchase orders', 'Purchase order', ['number', 'vendorId:>vendors* Supplier', 'date:d', 'expected:d Expected by', 'status:draft|ordered|received|cancelled=draft', { name: 'items', label: 'Items', type: 'items', columns: [col('productId', 'Item', 'product'), col('qty', 'Qty', 'number'), col('cost', 'Unit cost', 'number')] }, 'notes:ta'], { number: 'PO', board: 'status', icon: 'quote', write: 'ops', group: 'Stock' });
const adjustments = mod('adjustments', 'Stock counts', 'Stock count', ['note:t Reason', 'productId:>products Item', 'before:n System had', 'counted:n Counted', 'date:d'], { managed: true, icon: 'check', group: 'Stock' });
const checkins = mod('checkins', 'Field visits log', 'Field visit', ['person:t Staff member', 'userId:u Account', 'customerId:>customers Visited', 'date:d', 'time', 'outcome', 'orderValue:m Order value', 'lat Latitude', 'lng Longitude', 'accuracy:n GPS accuracy (m)', 'note:ta'], { managed: true, icon: 'map' });
const targets = mod('targets', 'Sales targets', 'Target', ['month:t* Month (YYYY-MM)', 'userId:u Staff member', 'amount:m* Order target', 'visits:n Visit target'], { icon: 'chart', write: 'ops' });

const line = (cols) => items('items', 'Items', cols);
/** Recurring billing: monthly retainers, AMCs, rentals. Invoices are raised automatically each morning. */
export const contracts = mod('contracts', 'Recurring billing', 'Contract', ['title:t* Contract', 'customerId:>customers*', 'frequency:monthly|quarterly|half-yearly|yearly=monthly Billing every', 'nextInvoice:d* Next invoice on', 'ends:d Ends / renews on', 'status:active|paused|ended=active', 'payInDays:n=7 Payment due in (days)', 'gstRate:n=18 GST %', 'supplyType:intra|inter=intra Supply', line([['desc', 'Description'], ['hsn', 'HSN/SAC'], ['qty', 'Qty', 'number'], ['price', 'Rate', 'number']]), 'lastInvoiced:d Last invoiced'], { board: 'status', alert: 'ends', icon: 'rupee', write: 'acc', list: ['title', 'customerId', 'frequency', 'nextInvoice', 'status'] });
const creditnotes = mod('creditnotes', 'Credit notes', 'Credit note', ['customerId:>customers*', 'invoiceId:>invoices Against invoice', 'saleId:>sales Against bill', 'restock:b Put items back in stock', 'date:d*', 'reason:sales-return|rate-difference|discount|deficiency|other=sales-return', 'amount:m* Amount incl. GST', 'gstAmount:m GST in it', line([['productId', 'Item from stock', 'product'], ['desc', 'Description'], ['qty', 'Qty', 'number'], ['price', 'Rate', 'number']]), 'notes:ta'], { number: 'CN', icon: 'receipt', write: 'acc', group: 'Finance', doc: { title: 'Credit note', footer: 'This credit note reduces the invoice named above. Report it in GSTR-1 under credit/debit notes.' } });
const challans = mod('challans', 'Delivery challans', 'Delivery challan', ['customerId:>customers*', 'orderId:>orders', 'date:d*', 'purpose:supply|job-work|approval|sale-return|other=supply', 'vehicle Vehicle number', 'transporter', 'status:dispatched|delivered|returned=dispatched', line([['desc', 'Item'], ['hsn', 'HSN'], ['qty', 'Qty', 'number'], ['unit', 'Unit']]), 'notes:ta'], { number: 'DC', board: 'status', icon: 'truck', write: 'ops', group: 'Operations', doc: { title: 'Delivery challan', footer: 'Goods received in good condition.', sign: 'Receiver\'s signature and stamp' } });

/* ---------- healthcare ---------- */
const medicines = items('medicines', 'Medicines', [['medicine', 'Medicine'], ['dose', 'Dose'], ['frequency', 'When (e.g. 1-0-1)'], ['days', 'Days', 'number'], ['instructions', 'Instructions']]);
const vitals = ['bp BP (mm Hg)', 'pulse:n Pulse (/min)', 'temp:n Temperature (°F)', 'weight:n Weight (kg)', 'height:n Height (cm)', 'spo2:n SpO₂ %', 'sugar:n Blood sugar (mg/dL)'];
const labs = mod('labs', 'Lab tests', 'Lab order', ['customerId:>customers* Patient', 'date:d*', 'referredBy Referred by', 'status:ordered|sample-collected|processing|reported|delivered=ordered', items('tests', 'Tests and results', [['test', 'Test'], ['result', 'Result'], ['unit', 'Unit'], ['range', 'Normal range'], ['flag', 'High / low']]), 'amount:m Charges', 'remarks:ta', 'reportedOn:d Reported on'], { number: 'LB', board: 'status', icon: 'file', doc: { title: 'Lab report', show: ['date', 'referredBy', 'reportedOn', 'remarks'], sign: 'Pathologist' } });
const vaccines = mod('vaccinations', 'Vaccinations', 'Vaccination', ['customerId:>customers* Patient', 'vaccine:t*', 'dose Dose (e.g. 1 of 3)', 'due:d* Due on', 'given:d Given on', 'batchNo Batch', 'status:due|given|skipped=due'], { alert: 'due', board: 'status', icon: 'check', list: ['vaccine', 'customerId', 'due', 'status'] });
const consents = mod('consents', 'Consent forms', 'Consent', ['customerId:>customers* Patient', 'procedure:t*', 'date:d*', 'risks:ta Risks explained', 'witness', 'signedBy Signed by (patient / guardian)'], { icon: 'quote', doc: { title: 'Informed consent', footer: 'I have been told about this procedure, its risks and other choices, in a language I understand. My questions were answered and I agree to it.', sign: 'Patient / guardian signature · Doctor signature' } });

const ot = mod('surgeries', 'OT schedule', 'Surgery', ['customerId:>customers* Patient', 'procedure:t*', 'surgeon:t*', 'anaesthetist', 'theatre:t* Theatre', 'date:d*', 'start:tm*', 'end:tm*', 'anaesthesia:general|spinal|local|sedation|none', 'status:scheduled|in-progress|done|cancelled=scheduled', 'notes:ta Operation notes'], { clash: { by: 'theatre', date: 'date', start: 'start', end: 'end' }, board: 'status', icon: 'calendar', doc: { title: 'Operation note', sign: 'Surgeon' } });
const nursing = mod('nursing', 'Nursing notes', 'Nursing note', ['customerId:>customers* Patient', 'admissionId:>admissions Admission', 'date:d*', 'time:tm', 'bp BP', 'pulse:n Pulse', 'temp:n Temp (°F)', 'spo2:n SpO₂ %', 'intake:n Intake (ml)', 'output:n Output (ml)', 'medicationGiven:ta Medication given', 'notes:ta', 'nurse'], { icon: 'file', list: ['customerId', 'date', 'time', 'nurse'] });
const referrers = mod('referrers', 'Referring doctors', 'Referring doctor', ['name:t*', 'clinic Clinic / hospital', 'phone:p', 'city', 'commission:n Referral fee %', 'notes:ta'], { icon: 'users', write: 'front' });

const onlineorders = mod('onlineorders', 'Online orders', 'Online order', ['orderRef:t* Order number', 'platform:swiggy|zomato|own-website|phone|other=swiggy', 'date:d*', 'amount:m* Order value', 'commissionPct:n Platform commission %', 'payout:m Payout expected', 'settled:b Payout received', 'settledOn:d Payout date', 'status:received|preparing|dispatched|delivered|cancelled=received', 'items:ta Items'], { board: 'status', icon: 'truck', list: ['orderRef', 'platform', 'date', 'amount', 'payout'] });
const recipes = mod('recipes', 'Recipes & food cost', 'Recipe', ['name:t* Dish', 'productId:>products Menu item', 'menuPrice:m Menu price', 'portions:n=1 Portions this makes', items('ingredients', 'Ingredients', [['productId', 'Ingredient', 'product'], ['qty', 'Qty', 'number'], ['unit', 'Unit'], ['cost', 'Cost per unit', 'number']]), 'portionCost:m Cost per portion', 'foodCostPct:n Food cost %', 'method:ta Method'], { icon: 'file', write: 'ops', list: ['name', 'menuPrice', 'portionCost', 'foodCostPct'], doc: { title: 'Recipe card', show: ['menuPrice', 'portions', 'portionCost', 'foodCostPct', 'method'], sign: false } });

const seasons = mod('seasons', 'Seasonal rates', 'Season', ['name:t* Season', 'from:d*', 'to:d*', 'roomKind Room type (blank = all)', 'rate:m* Nightly rate', 'minNights:n Minimum nights'], { icon: 'rupee', write: 'ops', list: ['name', 'from', 'to', 'roomKind', 'rate'] });

const inspections = mod('inspections', 'Quality checks', 'Quality check', ['title:t* Item / lot', 'stage:incoming|in-process|final|customer-return=final', 'productId:>products Item', 'workorderId:>workorders Work order', 'date:d*', 'lotQty:n Lot quantity', 'rejectedQty:n Rejected', items('checks', 'Parameters', [['parameter', 'Parameter'], ['spec', 'Specification'], ['actual', 'Actual'], ['ok', 'OK', 'checkbox']]), 'result:pass|fail|hold=pass', 'inspector', 'remarks:ta'], { number: 'QC', board: 'result', icon: 'check', write: 'ops', doc: { title: 'Inspection report', sign: 'Quality inspector' } });
const downtime = mod('downtime', 'Machine downtime', 'Downtime', ['machineId:>machines* Machine', 'date:d*', 'from:tm* From', 'to:tm To', 'reason:breakdown|no-material|no-operator|power|changeover|maintenance|other=breakdown', 'hours:n Hours lost', 'action:ta Action taken'], { icon: 'clock', write: 'ops', list: ['machineId', 'date', 'reason', 'hours'] });
const pricelists = mod('pricelists', 'Price lists', 'Price list', ['name:t*', 'forType:dealer|distributor|retailer|direct|all=dealer For', 'validFrom:d Valid from', 'validTo:d Valid to', items('items', 'Rates', [['productId', 'Item', 'product'], ['price', 'Rate', 'number'], ['minQty', 'Min qty', 'number'], ['scheme', 'Scheme']])], { icon: 'quote', write: 'ops', doc: { title: 'Price list', sign: false } });
const eway = ['ewayBill E-way bill number', 'vehicle Vehicle number', 'transporter', 'distanceKm:n Distance (km)'];

/* ---------- travel ---------- */
const days = items('days', 'Day by day', [['day', 'Day', 'number'], ['date', 'Date'], ['city', 'City'], ['plan', 'Plan for the day'], ['stay', 'Stay'], ['meals', 'Meals']]);
const costing = items('costing', 'Costing (internal)', [['service', 'Service'], ['supplier', 'Supplier'], ['cost', 'Cost', 'number'], ['sell', 'Sell', 'number']]);
const servicebookings = mod('servicebookings', 'Supplier bookings', 'Supplier booking', ['title:t* Service', 'orderId:>orders Trip booking', 'customerId:>customers Lead traveller', 'kind:hotel|flight|train|cab|activity|visa|insurance|other=hotel Type', 'vendorId:>vendors Supplier', 'serviceDate:d* Service date', 'confirmationNo Confirmation number', 'status:requested|confirmed|vouchered|cancelled=requested', 'cost:m', 'paidToSupplier:b Paid to supplier', 'details:ta'], { number: 'SV', board: 'status', icon: 'check', list: ['title', 'kind', 'serviceDate', 'status', 'cost'], doc: { title: 'Service voucher', show: ['title', 'kind', 'serviceDate', 'confirmationNo', 'vendorId', 'details'], footer: 'Please present this voucher at check-in or pick-up.', sign: false } });

/* ---------- startups, schools, field teams ---------- */
const certificates = mod('certificates', 'Certificates', 'Certificate', ['customerId:>customers* Student', 'kind:transfer|bonafide|character|fee-paid|other=bonafide Certificate', 'date:d*', 'purpose', 'conduct:excellent|good|satisfactory=good', 'lastClass Class last studied', 'leavingDate:d Date of leaving', 'remarks:ta'], { number: 'CT', icon: 'quote', write: 'ops', doc: { title: 'Certificate', footer: 'This is to certify that the details above are true as per our records.', sign: 'Principal' } });
const homework = mod('homework', 'Homework & diary', 'Homework', ['title:t*', 'batch:t* Class / section', 'subject', 'date:d*', 'due:d', 'details:ta', 'teacher'], { icon: 'file', list: ['title', 'batch', 'subject', 'due'] });
const placements = mod('placements', 'Placements', 'Placement', ['company:t*', 'customerId:>customers* Student', 'role', 'ctc:m Package (₹ a year)', 'date:d Drive date', 'status:applied|shortlisted|interviewing|offered|joined|rejected=applied', 'notes:ta'], { board: 'status', icon: 'case', list: ['company', 'customerId', 'role', 'status', 'ctc'] });
const beats = mod('beats', 'Beat plans', 'Beat', ['name:t* Beat', 'weekday:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday=Monday', 'assignee:u Sales rep', 'area', 'outlets:l Outlets in visit order'], { icon: 'map', write: 'ops', list: ['name', 'weekday', 'assignee', 'area'] });
const expenseclaims = mod('expenseclaims', 'Travel claims', 'Travel claim', ['title:t* For', 'userId:u Staff member', 'date:d*', 'km:n Distance (km)', 'ratePerKm:n=4 Rate per km', 'allowance:m Daily allowance', 'other:m Other (toll, parking, food)', 'amount:m Total claimed', 'status:submitted|approved|paid|rejected=submitted', 'notes:ta'], { board: 'status', icon: 'wallet', list: ['title', 'userId', 'date', 'amount', 'status'] });
const audits = mod('audits', 'Outlet audits', 'Outlet audit', ['customerId:>customers* Outlet', 'date:d*', 'shelfShare:n Our shelf share %', 'stockOk:b Our stock available', 'competitorActivity:ta Competitor activity', 'photoNote:ta Display notes'], { icon: 'check', list: ['customerId', 'date', 'shelfShare', 'stockOk'] });

/* ---------- real estate, salons, gyms, professionals, agencies ---------- */
const installments = mod('installments', 'Payment schedule', 'Instalment', ['title:t* Milestone', 'orderId:>orders* Deal', 'customerId:>customers* Buyer', 'due:d*', 'amount:m*', 'status:due|paid|waived=due', 'paidOn:d Paid on'], { board: 'status', icon: 'rupee', write: 'acc', list: ['title', 'customerId', 'due', 'amount', 'status'], doc: { title: 'Payment demand', show: ['title', 'due', 'amount'], footer: 'Please pay by the due date to avoid interest under the agreement. Bank details are on our letterhead or invoice.', sign: 'Authorised signatory' } });
const brokers = mod('brokers', 'Channel partners', 'Channel partner', ['name:t*', 'firm', 'phone:p', 'rera RERA registration', 'commission:n Commission %', 'city'], { icon: 'users', write: 'front' });
const stylists = mod('stylists', 'Team & commission', 'Team member', ['name:t*', 'role:stylist|therapist|beautician|nail-artist|trainer|reception=stylist', 'phone:p', 'commission:n Commission % on services', 'weeklyOff:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday=Tuesday Weekly off'], { icon: 'users', write: 'ops' });
const gymvisits = mod('gymvisits', 'Check-ins', 'Check-in', ['customerId:>customers* Member', 'date:d*', 'time:tm'], { icon: 'check', list: ['customerId', 'date', 'time'] });
const ptsessions = mod('ptsessions', 'Personal training', 'PT session', ['customerId:>customers* Member', 'trainer:t*', 'date:d*', 'start:tm*', 'end:tm*', 'focus', 'status:booked|done|no-show|cancelled=booked'], { clash: { by: 'trainer', date: 'date', start: 'start', end: 'end' }, board: 'status' });
const measurements = mod('measurements', 'Body measurements', 'Measurement', ['customerId:>customers* Member', 'date:d*', 'weight:n Weight (kg)', 'bodyFat:n Body fat %', 'chest:n Chest (cm)', 'waist:n Waist (cm)', 'hips:n Hips (cm)', 'arms:n Arms (cm)', 'notes:ta'], { icon: 'chart', list: ['customerId', 'date', 'weight', 'bodyFat'] });
const workoutplans = mod('workoutplans', 'Workout & diet plans', 'Plan', ['title:t*', 'customerId:>customers Member', 'trainer', 'from:d Starts', items('days', 'Routine', [['day', 'Day'], ['exercise', 'Exercise / meal'], ['sets', 'Sets × reps'], ['notes', 'Notes']]), 'notes:ta'], { icon: 'file', doc: { title: 'Your plan', sign: false } });
const docrequests = mod('docrequests', 'Document requests', 'Document request', ['title:t* For', 'customerId:>customers* Client', 'items:l Documents needed', 'due:d* Needed by', 'status:requested|partly-received|received=requested'], { alert: 'due', board: 'status', icon: 'file', list: ['title', 'customerId', 'due', 'status'] });
const hearings = mod('hearings', 'Cases & hearings', 'Case', ['title:t* Case', 'customerId:>customers* Client', 'caseNo Case number', 'court', 'stage', 'nextDate:d Next hearing', 'opposingCounsel Opposing counsel', 'status:active|reserved|disposed=active', 'notes:ta'], { alert: 'nextDate', board: 'status', icon: 'quote', list: ['title', 'customerId', 'court', 'nextDate', 'status'] });
const changerequests = mod('changerequests', 'Change requests', 'Change request', ['title:t*', 'orderId:>orders* Project', 'hours:n Extra hours', 'amount:m Extra fee', 'status:requested|approved|billed|declined=requested', 'details:ta'], { board: 'status', icon: 'quote', list: ['title', 'orderId', 'amount', 'status'] });
const posts = mod('posts', 'Content calendar', 'Post', ['title:t*', 'customerId:>customers Client', 'platform:instagram|facebook|linkedin|youtube|x|blog|email=instagram', 'date:d* Publish on', 'status:idea|draft|review|approved|scheduled|published=idea', 'caption:ta', 'link Asset link'], { alert: 'date', board: 'status', icon: 'calendar', list: ['title', 'customerId', 'platform', 'date', 'status'] });
const timelog = mod('timelog', 'Timesheets', 'Time entry', ['work:t*', 'orderId:>orders Project', 'date:d*', 'hours:n*', 'billable:b', 'billed:b'], { icon: 'clock' });

/* ---------- construction, logistics, auto, events, NGOs ---------- */
const boq = mod('boq', 'Bills of quantities', 'BOQ', ['title:t*', 'orderId:>orders Project', 'customerId:>customers Client', 'date:d', items('lines', 'Items', [['item', 'Item of work'], ['unit', 'Unit'], ['qty', 'Qty', 'number'], ['rate', 'Rate', 'number']]), 'total:m Total', 'notes:ta'], { number: 'BQ', icon: 'quote', doc: { title: 'Bill of quantities', sign: 'Engineer / contractor' } });
const indents = mod('indents', 'Material requests', 'Material request', ['title:t* For', 'orderId:>orders* Project', 'date:d*', 'neededBy:d Needed by', items('lines', 'Materials', [['productId', 'Material', 'product'], ['desc', 'Description'], ['qty', 'Qty', 'number'], ['unit', 'Unit']]), 'status:requested|approved|ordered|received|rejected=requested', 'requestedBy'], { number: 'MR', board: 'status', alert: 'neededBy', icon: 'truck', list: ['title', 'orderId', 'neededBy', 'status'] });
const subcontracts = mod('subcontracts', 'Subcontracts', 'Subcontract', ['title:t* Scope', 'orderId:>orders* Project', 'vendorId:>vendors* Subcontractor', 'value:m* Contract value', 'retentionPct:n=5 Retention %', 'billedSoFar:m Billed so far', 'paidSoFar:m Paid so far', 'status:active|complete|closed=active'], { icon: 'case', write: 'ops', list: ['title', 'vendorId', 'value', 'paidSoFar', 'status'] });
const labour = mod('labour', 'Labour attendance', 'Labour day', ['orderId:>orders* Project', 'date:d*', items('crew', 'Crew', [['trade', 'Trade'], ['count', 'Workers', 'number'], ['wage', 'Daily wage', 'number']]), 'cost:m Day cost', 'contractor'], { icon: 'users', list: ['orderId', 'date', 'cost'] });
const snags = mod('snags', 'Snag list', 'Snag', ['title:t* Issue', 'orderId:>orders* Project', 'location Room / area', 'assignee:u', 'due:d', 'status:open|fixed|verified=open'], { board: 'status', alert: 'due', icon: 'check', list: ['title', 'orderId', 'location', 'status'] });
const trips = mod('trips', 'Trips', 'Trip', ['title:t* Route', 'vehicleId:>vehicles* Vehicle', 'driver', 'start:d* Start date', 'end:d End date', 'kmStart:n Odometer at start', 'kmEnd:n Odometer at end', 'freight:m Freight earned', 'diesel:m Diesel', 'toll:m Tolls', 'driverAdvance:m Driver advance', 'otherCost:m Other costs', 'profit:m Trip profit', 'status:planned|on-road|completed|settled=planned'], { board: 'status', icon: 'truck', list: ['title', 'vehicleId', 'start', 'freight', 'profit', 'status'] });
const testdrives = mod('testdrives', 'Test drives', 'Test drive', ['leadId:>leads* Lead', 'vehicle:t* Demo vehicle', 'date:d*', 'start:tm*', 'end:tm*', 'licenceNo Licence number', 'status:booked|done|no-show|cancelled=booked', 'feedback:ta'], { clash: { by: 'vehicle', date: 'date', start: 'start', end: 'end' }, board: 'status' });
const guests = mod('guestlist', 'Guest list', 'Guest', ['name:t*', 'orderId:>orders* Event', 'phone:p', 'side:bride|groom|host|corporate|other=host', 'count:n=1 People', 'rsvp:pending|yes|no|maybe=pending RSVP', 'stay Room / hotel', 'arrival:d Arrival', 'dietary:veg|non-veg|jain|vegan|other'], { board: 'rsvp', icon: 'users', list: ['name', 'orderId', 'count', 'rsvp'] });
const donations = mod('donations', 'Donations & 80G receipts', 'Donation', ['customerId:>customers* Donor', 'date:d*', 'amount:m*', 'mode:upi|bank-transfer|cheque|cash|online|in-kind=upi', 'pan PAN of donor', 'address:ta Donor address', 'purpose:general|corpus|programme|in-kind=general', 'programme', 'section:80G|35AC|none=80G Tax benefit', 'foreign:b Foreign contribution (FCRA)', 'thanked:b Thanked', 'reference UTR / cheque number'], { number: 'RCPT', icon: 'receipt', write: 'acc', list: ['customerId', 'date', 'amount', 'section', 'thanked'], doc: { title: 'Donation receipt', show: ['date', 'amount', 'mode', 'reference', 'pan', 'address', 'purpose', 'programme', 'section'], footer: 'Thank you for your donation. Where the tax benefit above reads 80G, this donation is eligible for deduction under section 80G of the Income-tax Act, 1961, subject to the limits in the Act; our 80G registration number is on our letterhead. Cash donations above ₹2,000 are not eligible.', sign: 'Authorised signatory' } });
const volunteers = mod('volunteers', 'Volunteers', 'Volunteer', ['name:t*', 'phone:p', 'email:e', 'skills:l', 'availability:weekdays|weekends|any=weekends', 'hours:n Hours given', 'status:active|inactive=active'], { icon: 'users', list: ['name', 'skills', 'hours', 'status'] });
const beneficiaries = mod('beneficiaries', 'Beneficiaries', 'Beneficiary', ['name:t*', 'programme', 'gender:female|male|other', 'age:n', 'location', 'benefit What they received', 'date:d', 'consent:b Consent to record'], { icon: 'users', list: ['name', 'programme', 'location', 'date'] });
const grants = mod('grants', 'Grants', 'Grant', ['title:t*', 'funder:t*', 'amount:m*', 'received:m Received so far', 'start:d', 'end:d', 'reportDue:d Next report due', 'utilised:m Utilised so far', 'status:applied|sanctioned|active|closed|rejected=applied'], { alert: 'reportDue', board: 'status', icon: 'rupee', list: ['title', 'funder', 'amount', 'reportDue', 'status'] });

const school = [
  mod('staff', 'Teachers & staff', 'Staff member', ['name:t*', 'role:teacher|admin|support|driver=teacher', 'subject', 'phone:p', 'email:e', 'joined:d', 'salary:m Monthly salary'], { icon: 'users', write: 'ops' }),
  mod('timetable', 'Timetable', 'Period', ['subject:t*', 'batch:t* Class / batch', 'teacher:t*', 'weekday:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday=Monday', 'start:tm*', 'end:tm*', 'room'], { clash: { by: 'teacher', date: 'weekday', start: 'start', end: 'end', weekly: true }, board: 'weekday', icon: 'calendar' }),
  mod('exams', 'Exams', 'Exam', ['name:t*', 'batch:t Class / batch', 'date:d', 'maxMarks:n=100 Maximum marks', 'passMarks:n=35 Pass marks', 'subjects:l Subjects'], { icon: 'quote', write: 'ops' }),
  mod('marks', 'Marks', 'Mark', ['subject:t', 'examId:>exams Exam', 'customerId:>customers Student', 'score:n'], { managed: true, icon: 'check' }),
  mod('books', 'Library books', 'Book', ['title:t*', 'author', 'isbn ISBN / barcode', 'copies:n=1', 'shelf'], { icon: 'file', write: 'ops' }),
  mod('loans', 'Library issues', 'Issue', ['note:t Note', 'bookId:>books* Book', 'customerId:>customers* Student', 'issued:d*', 'due:d*', 'status:out|returned=out'], { alert: 'due', board: 'status', icon: 'clock', write: 'ops' }),
  mod('routes', 'Transport routes', 'Route', ['name:t*', 'vehicle', 'driver', 'driverPhone:p Driver phone', 'fee:m Monthly fee', 'stops:l'], { icon: 'truck', write: 'ops' }),
];

const STOCK = ['counter', 'stock'];
export const SPECIALIST = {
  general: { apps: ['counter'], modules: [contracts, creditnotes, challans], extend: { invoices: eway } },
  retail: { apps: STOCK, modules: [batches, purchases, creditnotes], extend: { products: ['wholesalePrice:m Wholesale price', 'wholesaleMinQty:n Wholesale from qty'], customers: ['deliveryAddress:ta Delivery address'], orders: ['deliverySlot Delivery slot', 'deliveredBy:u Delivered by'] } },
  restaurant: { apps: ['kitchen', ...STOCK], modules: [tables, tabs, purchases, onlineorders, recipes] },
  clinic: { apps: [...STOCK, 'queue'], modules: [batches, purchases, labs, vaccines, consents], extend: { visits: [...vitals, medicines, 'tests:l Tests advised', 'advice:ta Advice'], appointments: ['token:n Token', 'mode:in-person|video=in-person Consultation', 'videoLink Video link', 'fee:m Consultation fee', 'walkIn:b Walk-in', 'arrivedAt Arrived at'], customers: ['abha ABHA number', 'conditions:l Long-term conditions'], orders: ['sessions:n Sessions in plan', 'used:n Sessions used'] } },
  hospital: { apps: [...STOCK, 'queue'], modules: [beds, batches, purchases, ot, nursing, referrers, labs, vaccines, consents], extend: { admissions: ['bedId:>beds Bed (from bed list)', 'ward', 'expectedDischarge:d Expected discharge', 'deposit:m Advance deposit', 'cashless:b Cashless (insurance / TPA)', 'procedures:ta Procedures done', 'treatment:ta Treatment given', 'investigations:ta Key investigations', 'condition:improved|stable|referred|against-advice|expired Condition at discharge', 'advice:ta Discharge advice', 'medicinesAtDischarge:ta Medicines at discharge', 'followUp:d Follow-up', charges], appointments: ['token:n Token', 'fee:m Consultation fee', 'walkIn:b Walk-in', 'arrivedAt Arrived at'], visits: [...vitals, medicines], customers: ['abha ABHA number', 'referrerId:>referrers Referred by'] } },
  hotel: { modules: [rooms, seasons], extend: { stays: ['roomId:>rooms Room (from room list)', 'adults:n=2', 'children:n', 'mealPlan:EP|CP|MAP|AP=CP Meal plan', 'advance:m Advance paid', 'otaRef Booking-site reference', 'purpose:leisure|business|wedding|medical|other Purpose of visit', 'arrivingFrom Arriving from', 'nextDestination Going to', 'notes:ta', charges], customers: ['nationality=Indian', 'visaNo Visa number (foreign guests)'] } },
  msme: { apps: STOCK, modules: [batches, purchases, challans, creditnotes, pricelists], extend: { invoices: eway } },
  manufacturing: { apps: ['production', 'stock'], modules: [boms, batches, purchases, inspections, downtime, challans, creditnotes], extend: { workorders: ['productId:>products Finished item', 'produced:n Produced so far', 'shift:day|night|general=general', 'operator'], invoices: eway } },
  salon: { apps: STOCK, modules: [purchases] },
  fitness: { apps: ['counter', 'fees'], modules: [fees] },
  education: { apps: ['fees'], modules: [fees] },
  automotive: { apps: STOCK, modules: [purchases], extend: { orders: [charges] } },
  construction: { apps: ['stock'], modules: [purchases] },
};

// Inventory and field sales apply to many trades, so they are listed once here.
// Stock & purchasing is on by default for these trades; any business can switch it on or off in Settings.
const WITH_INVENTORY = ['general', 'retail', 'restaurant', 'clinic', 'hospital', 'hotel', 'msme', 'manufacturing', 'salon', 'fitness', 'automotive', 'construction', 'fieldsales'];
export const STOCK_DEFAULT = new Set(WITH_INVENTORY);
export const STOCK_MODULES = [purchases, purchaseorders, adjustments];
export const STOCK_KEYS = new Set(STOCK_MODULES.map((m) => m.key));
export const STOCK_APPS = ['inventory', 'stock'];

/** Whether a business has Stock & purchasing switched on: its own choice, else its trade's default. */
export function stockOn(slug, settings) {
  let s = settings;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = {}; } }
  const chosen = s?.modules?.stock;
  return typeof chosen === 'boolean' ? chosen : STOCK_DEFAULT.has(slug);
}

/** The work screens a business sees, after its Stock & purchasing choice. */
export function appsFor(pack, stock) {
  const base = pack.apps || [];
  return stock ? [...new Set([...base, ...STOCK_APPS])] : base.filter((a) => !STOCK_APPS.includes(a));
}
const WITH_FIELD = ['general', 'msme', 'manufacturing', 'startup', 'realestate', 'construction', 'retail', 'fieldsales'];
const unique = (list) => [...new Set(list)];

const studentFields = ['rollNo Roll number', 'routeId:>routes Transport route', 'admissionNo Admission number', 'bloodGroup:A+|A-|B+|B-|AB+|AB-|O+|O- Blood group', 'concession:n Fee concession %', 'motherName Mother’s name', 'fatherName Father’s name'];
SPECIALIST.education = { apps: ['classes', 'attendance', 'exams', 'fees'], modules: [fees, ...school, certificates, homework], extend: { customers: studentFields } };
SPECIALIST.college = { apps: ['classes', 'attendance', 'exams', 'fees'], modules: [fees, ...school, certificates, placements], extend: { customers: [...studentFields.filter((f) => !f.startsWith('routeId')), 'routeId:>routes Transport route', 'enrolmentNo University enrolment number', 'semester:n'] } };
SPECIALIST.fieldsales = { apps: ['field'], modules: [beats, expenseclaims, audits] };
SPECIALIST.construction = { ...SPECIALIST.construction, modules: [...(SPECIALIST.construction?.modules || []), boq, indents, subcontracts, labour, snags, installments], extend: { orders: ['siteAddress:ta Site address', 'contractValue:m Contract value', 'retentionPct:n Retention %', 'handover:d Handover date'] } };
SPECIALIST.logistics = { modules: [trips, challans], extend: { orders: ['consignor', 'consignee', 'consigneePhone:p Consignee phone', 'packages:n', 'weightKg:n Weight (kg)', 'freight:m', 'payment:paid|to-pay|tbb=to-pay Freight terms', 'vehicleId:>vehicles Vehicle', 'ewayBill E-way bill', 'deliveredOn:d Delivered on', 'podReceived:b Proof of delivery received'], vehicles: ['fitnessExpiry:d Fitness expiry', 'pucExpiry:d PUC expiry', 'roadTaxExpiry:d Road tax expiry', 'odometer:n'] },
  docs: { orders: { title: 'Lorry receipt (LR)', show: ['lrNumber', 'startDate', 'origin', 'destination', 'consignor', 'consignee', 'consigneePhone', 'packages', 'weightKg', 'freight', 'payment', 'ewayBill'], items: [], footer: 'Goods are carried at owner’s risk unless insured. Subject to our standard conditions of carriage.', sign: 'For the transporter' } } };
SPECIALIST.automotive = { ...SPECIALIST.automotive, modules: [...(SPECIALIST.automotive?.modules || []), testdrives], extend: { ...SPECIALIST.automotive?.extend, orders: [...(SPECIALIST.automotive?.extend?.orders || []), 'vehicleId:>vehicles Vehicle', 'odometerIn:n Odometer in', 'fuel:empty|quarter|half|three-quarter|full Fuel level', 'complaints:ta Customer complaints', 'technician', 'bay', 'estimateApproved:b Estimate approved', 'insurer Insurance company (accident)', 'claimNo Claim number'], vehicles: ['insuranceExpiry:d Insurance expiry', 'pucExpiry:d PUC expiry', 'vin VIN / chassis', 'lastService:d Last service'] },
  docs: { orders: { title: 'Job card', show: ['startDate', 'vehicleId', 'odometerIn', 'fuel', 'complaints', 'technician', 'bay', 'notes'], items: ['charges', 'checklist'], footer: 'I authorise the work above. Valuables are not the workshop’s responsibility. Vehicles not collected within 3 days of the ready date may attract parking charges.', sign: 'Customer signature' } } };
SPECIALIST.events = { modules: [guests, installments], extend: { orders: ['eventDate:d Event date', 'budget:m Client budget', 'theme', 'contactOnDay:p Contact on the day'] },
  docs: { orders: { title: 'Event brief', show: ['eventDate', 'venue', 'guests', 'theme', 'budget', 'contactOnDay', 'notes'], items: ['checklist'], sign: false } } };
SPECIALIST.nonprofit = { modules: [donations, volunteers, beneficiaries, grants], extend: { customers: ['pan PAN', 'donorType:individual|corporate|trust|foreign=individual Donor type'] } };
SPECIALIST.realestate = { modules: [installments, brokers], extend: {
  properties: ['project', 'unit Tower / unit', 'floor:n', 'bhk:1RK|1BHK|2BHK|3BHK|4BHK|5BHK+|not-applicable BHK', 'facing:east|west|north|south|north-east|north-west|south-east|south-west', 'carpetArea:n Carpet area (sq ft)', 'ratePerSqft:m Rate per sq ft', 'parking:n Parking slots', 'possession:d Possession', 'rera RERA number', 'ownerName Owner (resale)', 'ownerPhone:p Owner phone', 'commission:n Our commission %'],
  leads: ['budgetMax:m Budget up to', 'wantKind:apartment|villa|plot|commercial Looking for', 'wantBhk:1RK|1BHK|2BHK|3BHK|4BHK|5BHK+ BHK wanted', 'wantArea Preferred location', 'brokerId:>brokers Via channel partner'],
  orders: ['propertyId:>properties Property', 'tokenAmount:m Token amount', 'agreementDate:d Agreement date', 'registrationDate:d Registration date', 'loanBank Home loan bank', 'brokerId:>brokers Channel partner'] } };
SPECIALIST.salon = { ...SPECIALIST.salon, modules: [...(SPECIALIST.salon?.modules || []), stylists], extend: { appointments: ['price:m', 'duration:n Minutes'], customers: ['hairType', 'skinType', 'colourFormula:ta Colour formula', 'preferredStylist'], orders: ['sessions:n Sessions in package', 'used:n Sessions used', 'validTill:d Valid till'] } };
SPECIALIST.fitness = { ...SPECIALIST.fitness, modules: [...(SPECIALIST.fitness?.modules || []), gymvisits, ptsessions, measurements, workoutplans, stylists], extend: { customers: ['plan Membership plan', 'trainer', 'freezeUntil:d Frozen until', 'medical:ta Injuries / medical notes'], orders: ['ptSessions:n PT sessions included', 'ptUsed:n PT sessions used'] } };
SPECIALIST.professional = { modules: [docrequests, hearings, contracts], extend: { customers: ['services:l Services (GST, TDS, ITR, ROC, Audit)', 'tan TAN', 'cin CIN / LLPIN'], orders: ['hourlyRate:m Hourly rate', 'fee:m Fixed fee'], deadlines: ['udin UDIN', 'ackNo Acknowledgement number', 'kind:gst|tds|itr|roc|audit|other=other Type'] } };
SPECIALIST.agency = { modules: [changerequests, posts, contracts, timelog], extend: { orders: ['hourlyRate:m Hourly rate', 'budgetHours:n Hours budgeted'] } };
SPECIALIST.startup = { modules: [contracts], extend: { subscriptions: ['plan', 'seats:n', 'health:green|amber|red=green Account health', 'churnReason:price|product-gap|went-to-competitor|shut-down|no-usage|other Churn reason', 'owner:u Account owner'] } };
SPECIALIST.travel = { modules: [servicebookings, contracts], extend: { itineraries: ['endDate:d End date', 'travellers:n', days, costing, 'price:m Package price'], orders: ['travelDate:d Travel date', 'returnDate:d Return date', 'pax:n Travellers', 'tcs:m TCS collected (overseas)'] } };

for (const slug of WITH_INVENTORY) {
  const s = (SPECIALIST[slug] ||= {});
  s.apps = [...new Set([...(s.apps || []), 'inventory', 'stock'])];
  const have = new Set((s.modules || []).map((m) => m.key));
  s.modules = [...(s.modules || []), ...[purchases, purchaseorders, adjustments].filter((m) => !have.has(m.key))];
}
for (const slug of WITH_FIELD) {
  const s = (SPECIALIST[slug] ||= {});
  s.apps = unique([...(s.apps || []), 'field']);
  s.modules = [...(s.modules || []), checkins, targets];
  s.extend = { ...s.extend, customers: [...(s.extend?.customers || []), 'area Beat / area', 'nextVisit:d Next visit'] };
}

export const APPS = {
  inventory: { label: 'Inventory', icon: 'case', roles: ['owner', 'manager', 'operations', 'accounts'], pitch: 'Stock value, reorder suggestions that raise purchase orders by supplier, receiving, stock counts, barcode labels and what you owe suppliers.' },
  field: { label: 'Field sales', icon: 'map', roles: ['owner', 'manager', 'sales', 'operations'], pitch: 'Daily visit plan, check-in with phone location, orders taken on the spot and targets against actuals.' },
  attendance: { label: 'Mark attendance', icon: 'check', roles: ['owner', 'manager', 'sales', 'operations'], pitch: 'Mark a whole class in a few taps and message the parents of absentees.' },
  exams: { label: 'Marks & report cards', icon: 'quote', roles: ['owner', 'manager', 'operations', 'sales'], pitch: 'Enter marks by class and subject and print report cards.' },
  counter: { label: 'Billing counter', icon: 'receipt', roles: ['owner', 'manager', 'sales', 'operations', 'accounts'], pitch: 'Bill at the counter with barcode entry, UPI QR and receipt printing; stock reduces as you sell.' },
  kitchen: { label: 'Tables & kitchen', icon: 'case', roles: ['owner', 'manager', 'sales', 'operations'], pitch: 'Take table orders, send them to the kitchen screen and bill the table.' },
  stock: { label: 'Receive stock', icon: 'truck', roles: ['owner', 'manager', 'operations'], pitch: 'Record goods received with batch numbers and expiry; the oldest unexpired batch is sold first.' },
  production: { label: 'Production', icon: 'gear', roles: ['owner', 'manager', 'operations'], pitch: 'Bills of materials, shortage checks and automatic material consumption when you record output.' },
  queue: { label: 'Patient queue', icon: 'users', roles: ['owner', 'manager', 'sales', 'operations'], pitch: 'Walk-ins and booked patients in one queue with tokens: call next, see who is waiting and for how long.' },
  classes: { label: 'Class register', icon: 'users', roles: ['owner', 'manager', 'sales', 'operations', 'accounts'], pitch: 'Every class at a glance: students, fees due, attendance and marks, then each student in one row.' },
  fees: { label: 'Collect fees', icon: 'rupee', roles: ['owner', 'manager', 'sales', 'accounts'], pitch: 'Raise fees for every student or member at once, collect and print receipts.' },
};

/** Records that can be billed and closed: nights or days at the rate, plus extra charges. */
export const FOLIOS = {
  hotel: { type: 'stays', from: 'checkIn', unit: 'night', room: ['roomId', 'rooms'], done: { status: 'checked-out' }, action: 'Bill & check out' },
  hospital: { type: 'admissions', from: 'admitted', unit: 'day', room: ['bedId', 'beds'], done: { status: 'discharged' }, action: 'Bill & discharge' },
  automotive: { type: 'orders', done: { status: 'delivered' }, action: 'Bill job' },
};

export const BOOKING_HIGHLIGHTS = {
  clinic: 'Doctor day view and printable prescriptions', hospital: 'Bed board, day-wise bed charges and one-click discharge bill',
  hotel: 'Room calendar, folio billing at check-out and automatic housekeeping', salon: 'Stylist day view with no double booking',
  restaurant: 'Table reservations by day', fitness: 'Class timetable by trainer',
};
