// White-label settings: rename the product here and it changes everywhere.
/** False while the address is still a placeholder, so visitors never see a dead one. */
export const hasEmail = () => !BRAND.email.endsWith('.example');

export const BRAND = {
  name: 'Orvanta',
  tagline: 'Know your next move',
  description: 'Orvanta is a CRM and operations platform with ready-made editions for clinics, hospitals, shops, restaurants, hotels, factories, travel companies, startups and more.',
  email: 'hello@orvanta.example',
  siteUrl: 'http://localhost:4000',
  country: 'IN',
  // Where subscribers pay us. Settings → UPI ID (in our own account) overrides this.
  upiId: '9818383499@ptyes',
};
