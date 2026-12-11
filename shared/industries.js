import { SPECIALIST } from './specialist.js';

// Industry packs. Add an entry here and it gets its own CRM, marketing page, SEO and sitemap entry.
// Field notation is documented in schema.js.
const BASE = {
  terms: {
    leads: ['Leads', 'Lead'], customers: ['Customers', 'Customer'], quotes: ['Quotations', 'Quotation'],
    orders: ['Orders', 'Order'], products: ['Products', 'Product'], tickets: ['Support tickets', 'Ticket'], interest: 'Interested in',
  },
  stages: ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'],
  orderStages: ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'],
  tax: 18, extend: {}, modules: [],
};

const pack = (slug, name, emoji, headline, pains, o = {}) => ({
  ...BASE, ...o, slug, name, emoji, headline, pains, terms: { ...BASE.terms, ...o.terms },
});
const mod = (key, label, one, fields, o = {}) => ({ key, label, one, fields, ...o });

const LIST = [
  pack('general', 'General business', '', 'The CRM that bends to the way you already work.',
    ['Enquiries scattered across phones and notebooks', 'No one knows who should follow up', 'Money owed is tracked in memory']),

  pack('clinic', 'Health clinics', '', 'Fewer missed appointments, calmer front desks.',
    ['Double-booked doctors', 'Patients who never return for follow-up', 'Paper files that cannot be found'], {
      terms: { leads: ['Enquiries', 'Enquiry'], customers: ['Patients', 'Patient'], quotes: ['Estimates', 'Estimate'], orders: ['Treatment plans', 'Treatment plan'], products: ['Medicines & services', 'Item'], interest: 'Concern' },
      stages: ['new', 'contacted', 'appointment-booked', 'visited', 'converted', 'lost'], tax: 0,
      extend: { customers: ['gender:female|male|other', 'bloodGroup:A+|A-|B+|B-|AB+|AB-|O+|O- Blood group', 'allergies:ta', 'emergencyContact:p Emergency contact'] },
      modules: [
        mod('appointments', 'Appointments', 'Appointment', ['customerId:>customers* Patient', 'doctor:t*', 'date:d*', 'start:tm*', 'end:tm*', 'status:booked|arrived|in-consult|done|no-show|cancelled=booked', 'reason', 'notes:ta'], { clash: { by: 'doctor', date: 'date', start: 'start', end: 'end' }, board: 'status' }),
        mod('visits', 'Visit notes', 'Visit note', ['customerId:>customers* Patient', 'date:d*', 'doctor', 'complaint:ta', 'diagnosis:ta', 'prescription:ta', 'followUp:d Follow-up date'], { alert: 'followUp', icon: 'file' }),
      ],
    }),

  pack('hospital', 'Hospitals', '', 'Admissions, beds and billing on one screen.',
    ['Bed status updated by shouting down corridors', 'Discharge held up by billing', 'Referring doctors never hear back'], {
      terms: { leads: ['Enquiries', 'Enquiry'], customers: ['Patients', 'Patient'], quotes: ['Estimates', 'Estimate'], orders: ['Care packages', 'Care package'], products: ['Pharmacy & consumables', 'Item'], tickets: ['Complaints', 'Complaint'], interest: 'Department / concern' },
      stages: ['new', 'contacted', 'opd-booked', 'consulted', 'admitted', 'lost'], tax: 0,
      extend: { customers: ['uhid UHID', 'bloodGroup:A+|A-|B+|B-|AB+|AB-|O+|O- Blood group', 'insurer Insurer / TPA', 'allergies:ta', 'emergencyContact:p Emergency contact'] },
      modules: [
        mod('appointments', 'OPD appointments', 'Appointment', ['customerId:>customers* Patient', 'doctor:t*', 'date:d*', 'start:tm*', 'end:tm*', 'status:booked|arrived|in-consult|done|no-show|cancelled=booked', 'department'], { clash: { by: 'doctor', date: 'date', start: 'start', end: 'end' }, board: 'status' }),
        mod('visits', 'OPD notes', 'OPD note', ['customerId:>customers* Patient', 'date:d*', 'doctor', 'complaint:ta', 'diagnosis:ta', 'prescription:ta', 'followUp:d Follow-up date'], { alert: 'followUp', icon: 'file' }),
        mod('admissions', 'Admissions & beds', 'Admission', ['customerId:>customers* Patient', 'bed:t* Bed / room', 'admitted:d*', 'discharged:d', 'status:admitted|discharge-pending|discharged=admitted', 'doctor', 'diagnosis:ta'], { board: 'status', number: 'IP', doc: { title: 'Discharge summary', show: ['admitted', 'discharged', 'doctor', 'diagnosis', 'procedures', 'treatment', 'investigations', 'condition', 'advice', 'medicinesAtDischarge', 'followUp'], items: [], sign: 'Treating doctor' } }),
        mod('claims', 'Insurance claims', 'Claim', ['customerId:>customers* Patient', 'insurer:t*', 'amount:m', 'status:pre-auth|submitted|queried|approved|settled|rejected=pre-auth', 'submitted:d', 'followUp:d Chase on'], { alert: 'followUp', board: 'status', icon: 'receipt' }),
      ],
    }),

  pack('retail', 'Local stores & retail', '', 'Know your regulars and never run out.',
    ['Stock runs out before anyone notices', 'Regular customers are not remembered', 'Credit given and forgotten'], {
      terms: { orders: ['Sales orders', 'Sales order'], products: ['Inventory', 'Item'] }, orderStages: ['pending', 'packed', 'delivered', 'cancelled'],
      extend: { customers: ['creditLimit:m Credit limit', 'loyaltyPoints:n Loyalty points'], products: ['mrp:m MRP'] },
      modules: [mod('stockmoves', 'Stock movements', 'Stock movement', ['note:t* Reason', 'productId:>products* Item', 'direction:in|out=in', 'qty:n*', 'date:d*'], { icon: 'truck', write: 'ops' })],
    }),

  pack('restaurant', 'Restaurants & cafés', '', 'Full tables, fewer surprises in the kitchen.',
    ['Reservations lost on busy nights', 'Food cost creeping up unnoticed', 'Catering enquiries nobody chases'], {
      terms: { leads: ['Catering enquiries', 'Enquiry'], customers: ['Guests', 'Guest'], orders: ['Catering orders', 'Catering order'], products: ['Menu & ingredients', 'Item'], tickets: ['Guest feedback', 'Feedback'] }, tax: 5,
      extend: { customers: ['preferences:ta Likes & allergies'], products: ['veg:veg|non-veg|egg|vegan'] },
      modules: [
        mod('reservations', 'Reservations', 'Reservation', ['name:t* Guest name', 'table:t*', 'date:d*', 'start:tm*', 'end:tm*', 'guests:n', 'phone:p', 'status:waitlist|booked|seated|done|no-show|cancelled=booked', 'occasion:none|birthday|anniversary|business|other=none', 'notes:ta Requests'], { clash: { by: 'table', date: 'date', start: 'start', end: 'end' }, board: 'status' }),
        mod('wastage', 'Wastage log', 'Wastage entry', ['item:t*', 'date:d*', 'qty:n', 'cost:m', 'reason:spoiled|returned|over-production|breakage|other'], { icon: 'wallet' }),
      ],
    }),

  pack('hotel', 'Hotels & stays', '', 'Every room, guest and folio in order.',
    ['Overbooked rooms', 'Housekeeping unsure which rooms are ready', 'Repeat guests treated like strangers'], {
      terms: { leads: ['Enquiries', 'Enquiry'], customers: ['Guests', 'Guest'], orders: ['Folios', 'Folio'], products: ['Services & stock', 'Item'] }, tax: 12,
      extend: { customers: ['idType:aadhaar|passport|driving-licence|voter-id ID type', 'idNumber ID number', 'preferences:ta'] },
      modules: [
        mod('stays', 'Reservations', 'Reservation', ['customerId:>customers* Guest', 'room:t*', 'checkIn:d* Check-in', 'checkOut:d* Check-out', 'status:booked|in-house|checked-out|cancelled=booked', 'rate:m Nightly rate', 'channel:direct|ota|agent|walk-in'], { clash: { by: 'room', date: 'checkIn', endDate: 'checkOut' }, board: 'status', number: 'RS', doc: { title: 'Guest registration card', show: ['room', 'checkIn', 'checkOut', 'adults', 'children', 'mealPlan', 'rate', 'advance', 'purpose', 'arrivingFrom', 'nextDestination', 'channel', 'otaRef'], items: [], footer: 'I agree to the hotel’s terms, check-out time and house rules. Foreign nationals: details are reported in Form C as required by law.', sign: 'Guest signature' } }),
        mod('housekeeping', 'Housekeeping', 'Room task', ['room:t*', 'status:dirty|cleaning|ready|maintenance=dirty', 'date:d', 'assignee:u', 'notes:ta'], { board: 'status', icon: 'check' }),
      ],
    }),

  pack('manufacturing', 'Factories & manufacturing', '', 'From enquiry to dispatch without the guesswork.',
    ['Orders promised without checking capacity', 'Raw material shortages stop the line', 'Quality issues traced too late'], {
      terms: { leads: ['RFQs', 'RFQ'], orders: ['Sales orders', 'Sales order'], products: ['Materials & finished goods', 'Item'], tickets: ['Quality complaints', 'Complaint'], interest: 'Product required' },
      stages: ['new', 'feasibility', 'sampling', 'quoted', 'won', 'lost'], orderStages: ['pending', 'in-production', 'quality-check', 'dispatched', 'cancelled'],
      extend: { products: ['kind:raw-material|work-in-progress|finished'] },
      modules: [
        mod('workorders', 'Work orders', 'Work order', ['title:t*', 'orderId:>orders Sales order', 'quantity:n*', 'status:planned|running|on-hold|done=planned', 'due:d', 'line Line / machine', 'rejected:n Rejected qty'], { board: 'status', alert: 'due', icon: 'check' }),
        mod('machines', 'Machines & maintenance', 'Machine', ['name:t*', 'location', 'status:running|idle|breakdown=running', 'nextService:d Next service'], { alert: 'nextService', icon: 'gear' }),
        mod('stockmoves', 'Stock movements', 'Stock movement', ['note:t* Reason', 'productId:>products* Item', 'direction:in|out=in', 'qty:n*', 'date:d*'], { icon: 'truck', write: 'ops' }),
      ],
    }),

  pack('msme', 'MSMEs & distributors', '', 'Dealers, credit and collections under control.',
    ['Outstanding payments grow quietly', 'Field visits go unrecorded', 'Dealers order over WhatsApp and get missed'], {
      terms: { customers: ['Parties', 'Party'], orders: ['Sales orders', 'Sales order'], products: ['Stock items', 'Item'] }, orderStages: ['pending', 'approved', 'dispatched', 'delivered', 'cancelled'],
      extend: { customers: ['type:dealer|distributor|retailer|direct', 'creditDays:n Credit days', 'creditLimit:m Credit limit'] },
      modules: [mod('visits', 'Field visits', 'Visit', ['customerId:>customers* Party', 'date:d*', 'assignee:u Sales rep', 'outcome:ta', 'nextVisit:d Next visit'], { alert: 'nextVisit', icon: 'map' })],
    }),

  pack('startup', 'Startups & SaaS', '', 'Pipeline, product feedback and renewals together.',
    ['Founders keep the pipeline in their heads', 'Renewals noticed after they lapse', 'Feedback lost between chat tools'], {
      terms: { leads: ['Pipeline', 'Deal'], customers: ['Accounts', 'Account'], quotes: ['Proposals', 'Proposal'], orders: ['Projects', 'Project'], products: ['Plans & products', 'Product'] },
      stages: ['new', 'discovery', 'demo', 'proposal', 'won', 'lost'],
      modules: [
        mod('subscriptions', 'Subscriptions', 'Subscription', ['title:t*', 'customerId:>customers* Account', 'mrr:m Monthly value', 'status:trial|active|past-due|churned=trial', 'renewal:d Renewal date'], { alert: 'renewal', board: 'status', icon: 'rupee' }),
        mod('feedback', 'Product feedback', 'Feedback', ['title:t*', 'customerId:>customers Account', 'status:new|planned|building|shipped|declined=new', 'impact:high|medium|low', 'details:ta'], { board: 'status', icon: 'chat' }),
      ],
    }),

  pack('travel', 'Travel & tour operators', '', 'Quote faster, run every trip without a miss.',
    ['Itineraries rebuilt from scratch', 'Passports expiring just before travel', 'Supplier confirmations lost'], {
      terms: { leads: ['Enquiries', 'Enquiry'], customers: ['Travellers', 'Traveller'], orders: ['Bookings', 'Booking'], products: ['Packages', 'Package'], interest: 'Destination' },
      stages: ['new', 'contacted', 'qualified', 'quoted', 'negotiation', 'won', 'lost'], tax: 5,
      extend: { customers: ['passportNo Passport number', 'passportExpiry:d Passport expiry'] },
      modules: [
        mod('itineraries', 'Itineraries', 'Itinerary', ['title:t*', 'customerId:>customers Traveller', 'destination', 'startDate:d Start date', 'plan:ta Day-by-day plan', 'inclusions:l', 'exclusions:l'], { icon: 'map', doc: { title: 'Your itinerary', show: ['destination', 'startDate', 'endDate', 'travellers', 'plan', 'inclusions', 'exclusions', 'price'], items: ['days'], footer: 'Prices are per the itinerary above and subject to availability at the time of booking.', sign: false } }),
        mod('departures', 'Fixed departures', 'Departure', ['title:t* Tour', 'startDate:d*', 'seats:n', 'price:m Price per person', 'status:open|filling|full|departed=open'], { alert: 'startDate' }),
      ],
    }),

  pack('education', 'Schools & coaching', '', 'Admissions to fee collection, handled.',
    ['Admission enquiries cool off', 'Fee reminders sent by hand', 'Attendance buried in registers'], {
      terms: { leads: ['Admission enquiries', 'Enquiry'], customers: ['Students', 'Student'], orders: ['Enrolments', 'Enrolment'], products: ['Courses & fees', 'Course'], interest: 'Course' },
      stages: ['new', 'counselled', 'campus-visit', 'applied', 'enrolled', 'lost'], tax: 0,
      extend: { customers: ['guardian Parent / guardian', 'guardianPhone:p Guardian phone', 'batch Class / section'] },
      modules: [
        mod('batches', 'Batches', 'Batch', ['name:t*', 'teacher', 'room', 'startDate:d', 'capacity:n']),
        mod('attendance', 'Attendance', 'Attendance entry', ['customerId:>customers* Student', 'date:d*', 'status:present|absent|late|leave=present', 'batchId:>batches'], { icon: 'check' }),
      ],
    }),

  pack('college', 'Colleges & universities', '', 'Admissions, classes, exams and fees in one register.',
    ['Admission applications lost between counsellors', 'Marks compiled by hand each term', 'Fee defaulters found too late'], {
      terms: { leads: ['Applications', 'Application'], customers: ['Students', 'Student'], orders: ['Enrolments', 'Enrolment'], products: ['Courses & store items', 'Item'], interest: 'Programme' },
      stages: ['new', 'counselled', 'applied', 'offered', 'enrolled', 'lost'], tax: 0,
      extend: { customers: ['guardian Parent / guardian', 'guardianPhone:p Guardian phone', 'batch Programme & year'] },
      modules: [mod('attendance', 'Attendance', 'Attendance entry', ['customerId:>customers* Student', 'date:d*', 'status:present|absent|late|leave=present'], { icon: 'check' })],
    }),

  pack('fieldsales', 'Field sales teams', '', 'Know where the team went and what they brought back.',
    ['Visits reported from memory', 'Orders reach the office late', 'Targets checked only at month end'], {
      terms: { customers: ['Outlets', 'Outlet'], orders: ['Sales orders', 'Sales order'], products: ['Products', 'Product'] },
      orderStages: ['pending', 'approved', 'dispatched', 'delivered', 'cancelled'],
    }),

  pack('realestate', 'Real estate', '', 'Match buyers to inventory before they drift.',
    ['Site visits not followed up', 'Brokers quoting sold units', 'Token money tracked on paper'], {
      terms: { customers: ['Clients', 'Client'], orders: ['Deals', 'Deal'], quotes: ['Offers', 'Offer'], interest: 'Requirement' }, noProducts: true,
      stages: ['new', 'qualified', 'site-visit', 'negotiation', 'booked', 'lost'], tax: 5,
      modules: [
        mod('properties', 'Properties', 'Property', ['title:t*', 'kind:apartment|villa|plot|commercial', 'location', 'price:m', 'status:available|held|sold|rented=available', 'area:n Area (sq ft)'], { board: 'status', icon: 'map' }),
        mod('sitevisits', 'Site visits', 'Site visit', ['title:t*', 'leadId:>leads', 'propertyId:>properties', 'date:d*', 'status:planned|done|cancelled=planned', 'feedback:ta'], { alert: 'date' }),
      ],
    }),

  pack('salon', 'Salons & spas', '', 'A full chair and a client who comes back.',
    ['Clashing appointments', 'Packages and visits miscounted', 'Clients drift to the salon next door'], {
      terms: { customers: ['Clients', 'Client'], orders: ['Packages', 'Package'], products: ['Services & retail', 'Item'] },
      modules: [mod('appointments', 'Appointments', 'Appointment', ['customerId:>customers* Client', 'stylist:t*', 'date:d*', 'start:tm*', 'end:tm*', 'service', 'status:booked|done|no-show|cancelled=booked'], { clash: { by: 'stylist', date: 'date', start: 'start', end: 'end' }, board: 'status' })],
    }),

  pack('fitness', 'Gyms & fitness studios', '', 'Renewals on time, classes full.',
    ['Memberships lapse unnoticed', 'Trial visitors never return', 'Trainer schedules clash'], {
      terms: { customers: ['Members', 'Member'], orders: ['Memberships', 'Membership'], products: ['Plans', 'Plan'] },
      stages: ['new', 'contacted', 'trial', 'joined', 'lost'],
      extend: { customers: ['membershipEnds:d Membership ends', 'goal:ta'], orders: ['renewal:d Renewal date'] },
      modules: [mod('classes', 'Classes', 'Class', ['title:t*', 'trainer:t*', 'date:d*', 'start:tm*', 'end:tm*', 'capacity:n'], { clash: { by: 'trainer', date: 'date', start: 'start', end: 'end' } })],
    }),

  pack('professional', 'CA, legal & consulting', '', 'Matters, deadlines and billable work in view.',
    ['Statutory deadlines missed', 'Client documents chased repeatedly', 'Hours worked but never billed'], {
      terms: { customers: ['Clients', 'Client'], orders: ['Engagements', 'Engagement'], quotes: ['Proposals', 'Proposal'] }, noProducts: true,
      extend: { customers: ['pan:pan PAN'] },
      modules: [
        mod('deadlines', 'Deadlines', 'Deadline', ['title:t*', 'customerId:>customers Client', 'due:d*', 'status:open|filed|done=open', 'assignee:u', 'notes:ta'], { alert: 'due', board: 'status' }),
        mod('timelog', 'Time log', 'Time entry', ['work:t*', 'orderId:>orders Engagement', 'date:d*', 'hours:n*', 'billable:b', 'billed:b'], { icon: 'clock' }),
      ],
    }),

  pack('agency', 'Marketing & creative agencies', '', 'Pitches, deliverables and retainers, orderly.',
    ['Scope grows without anyone billing it', 'Approvals buried in threads', 'Retainers renewed late'], {
      terms: { customers: ['Clients', 'Client'], orders: ['Projects', 'Project'], quotes: ['Proposals', 'Proposal'] }, noProducts: true,
      modules: [mod('deliverables', 'Deliverables', 'Deliverable', ['title:t*', 'orderId:>orders Project', 'status:brief|in-progress|review|approved=brief', 'due:d', 'assignee:u'], { board: 'status', alert: 'due', icon: 'check' })],
    }),

  pack('construction', 'Construction & interiors', '', 'Sites, materials and milestones on schedule.',
    ['Milestone payments not raised', 'Material wasted or missing', 'Site updates arrive too late'], {
      terms: { customers: ['Clients', 'Client'], orders: ['Projects', 'Project'], quotes: ['Estimates', 'Estimate'], products: ['Materials', 'Material'] },
      stages: ['new', 'site-survey', 'design', 'estimate', 'won', 'lost'],
      modules: [
        mod('milestones', 'Milestones', 'Milestone', ['title:t*', 'orderId:>orders Project', 'due:d', 'amount:m', 'status:pending|in-progress|done|billed=pending'], { board: 'status', alert: 'due', icon: 'check' }),
        mod('siteupdates', 'Site updates', 'Site update', ['title:t*', 'orderId:>orders Project', 'date:d*', 'workers:n', 'notes:ta'], { icon: 'file' }),
      ],
    }),

  pack('logistics', 'Logistics & transport', '', 'Every consignment and vehicle accounted for.',
    ['Customers calling to ask where goods are', 'Permits and insurance lapsing', 'Proof of delivery lost'], {
      terms: { orders: ['Consignments', 'Consignment'], tickets: ['Delivery issues', 'Issue'] }, noProducts: true,
      orderStages: ['booked', 'picked-up', 'in-transit', 'delivered', 'cancelled'],
      extend: { orders: ['origin', 'destination', 'lrNumber LR number'] },
      modules: [mod('vehicles', 'Vehicles', 'Vehicle', ['plate:t* Registration', 'driver', 'status:available|on-trip|service=available', 'insuranceExpiry:d Insurance expiry', 'permitExpiry:d Permit expiry'], { alert: 'insuranceExpiry', board: 'status', icon: 'truck' })],
    }),

  pack('automotive', 'Auto service & dealers', '', 'Job cards, reminders and parts in one lane.',
    ['Service reminders never sent', 'Job status asked again and again', 'Parts billed from memory'], {
      terms: { orders: ['Job orders', 'Job order'], quotes: ['Estimates', 'Estimate'], products: ['Parts & labour', 'Item'] },
      orderStages: ['received', 'diagnosing', 'repairing', 'ready', 'delivered', 'cancelled'],
      modules: [mod('vehicles', 'Customer vehicles', 'Vehicle', ['plate:t* Registration', 'customerId:>customers*', 'model', 'odometer:n', 'nextService:d Next service'], { alert: 'nextService', icon: 'truck' })],
    }),

  pack('events', 'Events & weddings', '', 'Run-sheets, vendors and payments without panic.',
    ['Vendors unconfirmed days before', 'Client changes not recorded', 'Advance and balance confused'], {
      terms: { customers: ['Clients', 'Client'], orders: ['Events', 'Event'], quotes: ['Proposals', 'Proposal'], products: ['Services', 'Service'] },
      extend: { orders: ['venue', 'guests:n'] },
      modules: [mod('runsheet', 'Run sheet', 'Run-sheet item', ['title:t*', 'orderId:>orders Event', 'date:d', 'start:tm', 'vendorId:>vendors', 'status:planned|confirmed|done=planned'], { board: 'status' })],
    }),

  pack('nonprofit', 'NGOs & trusts', '', 'Donors, programmes and receipts with integrity.',
    ['Donors never thanked', 'Programme spend hard to report', 'Volunteer lists out of date'], {
      terms: { leads: ['Prospective donors', 'Prospect'], customers: ['Donors & volunteers', 'Supporter'], orders: ['Pledges', 'Pledge'], quotes: ['Funding proposals', 'Proposal'] }, noProducts: true, tax: 0,
      modules: [mod('programmes', 'Programmes', 'Programme', ['title:t*', 'status:planned|active|complete=planned', 'budget:m', 'startDate:d', 'beneficiaries:n', 'report:ta'], { board: 'status', icon: 'globe' })],
    }),
];

// Pipeline stages in each trade's own words, where the generic sales stages do not fit.
const STAGES = {
  hotel: ['new', 'contacted', 'quoted', 'tentative', 'confirmed', 'lost'],
  restaurant: ['new', 'contacted', 'tasting', 'quoted', 'confirmed', 'lost'],
  salon: ['new', 'contacted', 'consultation', 'booked', 'regular', 'lost'],
  professional: ['new', 'contacted', 'scoping', 'proposal', 'engaged', 'lost'],
  agency: ['new', 'discovery', 'pitch', 'proposal', 'won', 'lost'],
  logistics: ['new', 'contacted', 'rate-quoted', 'trial-load', 'won', 'lost'],
  events: ['new', 'contacted', 'venue-visit', 'proposal', 'booked', 'lost'],
  nonprofit: ['new', 'contacted', 'met', 'proposal-sent', 'pledged', 'declined'],
  automotive: ['new', 'contacted', 'estimate-given', 'test-drive', 'won', 'lost'],
};

/** Stages that end a lead, won or lost, across every trade. */
export const CLOSED_STAGES = ['won', 'lost', 'converted', 'enrolled', 'joined', 'booked', 'admitted', 'confirmed', 'regular', 'engaged', 'pledged', 'declined'];

for (const p of LIST) {
  if (STAGES[p.slug]) p.stages = STAGES[p.slug];
  const extra = SPECIALIST[p.slug] || {};
  p.apps = extra.apps || [];
  p.modules = [...p.modules, ...(extra.modules || [])];
  p.extend = { ...p.extend };
  p.docs = { ...p.docs, ...extra.docs };
  for (const [key, fields] of Object.entries(extra.extend || {})) p.extend[key] = [...(p.extend[key] || []), ...fields];
}

export const INDUSTRIES = Object.fromEntries(LIST.map((p) => [p.slug, p]));
export const INDUSTRY_LIST = LIST;
