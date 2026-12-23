// A "scan to pay" code. In India it is a UPI code; elsewhere it opens the business's own payment page
// (Stripe, PayPal, Mollie, Mercado Pago and the like). Either way the money goes straight to the business.
// Nothing confirms payment automatically: whoever receives it must check their bank or app.
import qrcode from 'qrcode-generator';

export const upiLink = ({ upiId, name, amount, note }) =>
  `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name || '')}${amount ? `&am=${Number(amount).toFixed(2)}` : ''}&cu=INR${note ? `&tn=${encodeURIComponent(note)}` : ''}`;

export default function PayQr({ payLink, ...props }) {
  const link = props.upiId ? upiLink(props) : /^https:\/\//.test(payLink || '') ? payLink : '';
  if (!link) return null;
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  return (
    <figure className="payqr">
      <img src={qr.createDataURL(4, 8)} alt={props.upiId ? `UPI payment code for ${props.upiId}` : 'Payment code'} width="170" height="170" />
      <figcaption>{props.upiId ? <>Scan with any UPI app · {props.upiId}<br /><a href={link}>Open UPI app</a></> : <>Scan to pay, or <a href={link} target="_blank" rel="noopener noreferrer">open the payment page</a></>}</figcaption>
    </figure>
  );
}
