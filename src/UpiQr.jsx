// A UPI "scan to pay" code. Free and needs no gateway; the money goes straight to the UPI ID.
// Nothing confirms payment automatically: whoever receives it must check their bank or UPI app.
import qrcode from 'qrcode-generator';

export const upiLink = ({ upiId, name, amount, note }) =>
  `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name || '')}${amount ? `&am=${Number(amount).toFixed(2)}` : ''}&cu=INR${note ? `&tn=${encodeURIComponent(note)}` : ''}`;

export default function UpiQr(props) {
  if (!props.upiId) return null;
  const qr = qrcode(0, 'M');
  qr.addData(upiLink(props));
  qr.make();
  return (
    <figure style={{ textAlign: 'center', margin: '10px auto' }}>
      <img src={qr.createDataURL(4, 8)} alt={`UPI payment code for ${props.upiId}`} width="170" height="170" style={{ imageRendering: 'pixelated' }} />
      <figcaption style={{ fontSize: 12, overflowWrap: 'anywhere' }}>Scan with any UPI app · {props.upiId}<br /><a href={upiLink(props)}>Open UPI app</a></figcaption>
    </figure>
  );
}
