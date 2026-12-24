import crypto from 'node:crypto';
export const random=()=>crypto.randomBytes(32).toString('base64url');
export const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
export const hmac=(key,value)=>crypto.createHmac('sha256',key).update(value).digest('hex');
export function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)}
export function verifySignature(key,body,signature){return equal(hmac(key,body),signature)}
export class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
export const assert=(condition,status,message)=>{if(!condition)throw new HttpError(status,message)};
export const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
export function priceCart(products,lines,coupon,method,config){
 let subtotal=0,discount=0;const items=lines.map(line=>{const p=products.find(x=>String(x._id)===line.product);assert(p&&p.active&&p.stock>=line.quantity,409,'Item unavailable or insufficient stock');subtotal+=p.price*line.quantity;return {product:p._id,name:p.name,price:p.price,quantity:line.quantity,gstRate:p.gstRate??config.GST_PERCENT}});
 if(coupon){assert(coupon.active&&new Date(coupon.expires)>new Date()&&subtotal>=coupon.minSubtotal,400,'Coupon unavailable');discount=Math.min(Math.floor(subtotal*coupon.percent/100),coupon.maxDiscount,subtotal)}
 // Display prices include GST. Allocate the discount proportionally; GST is reported, not added twice.
 let remainingDiscount=discount;const gst=items.reduce((acc,x,i)=>{const gross=x.price*x.quantity;const allocated=i===items.length-1?remainingDiscount:Math.floor(discount*gross/subtotal);remainingDiscount-=allocated;return acc+Math.round((gross-allocated)*x.gstRate/(100+x.gstRate))},0);
 const shipping=subtotal-discount>=config.FREE_SHIPPING_PAISE?0:config.SHIPPING_PAISE,codFee=0; // COD_FEE_PAISE is only shown, crossed out, as the waived trust fee
 return {items,subtotal,discount,gst,shipping,codFee,total:subtotal-discount+shipping+codFee}
}
// Public product shape: never reveal real inventory. Stock becomes units available to buy, capped at 10.
export function shopView(p){const o=typeof p?.toObject==='function'?p.toObject():{...p};o.stock=Math.max(0,Math.min(10,(o.stock??0)-(o.held??0)));delete o.held;return o}
export function owns(order,userId){return String(order.user)===String(userId)}
export function acceptWebhook(existingEvent,signatureValid){return signatureValid&&!existingEvent}
// Most recent Monday 8:00 am in India.
const INDIA = 5.5 * 3600000;
export function weekEnd(now = new Date()) {
  const local = now.getTime() + INDIA - 8 * 3600000;
  const day = Math.floor(local / 86400000);
  // 1 January 1970 was a Thursday, so Monday is day 4.
  const monday = day - ((((day - 4) % 7) + 7) % 7);
  return new Date(monday * 86400000 + 8 * 3600000 - INDIA);
}
