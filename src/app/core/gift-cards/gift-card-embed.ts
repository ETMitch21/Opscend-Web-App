export type GiftCardEmbedMode = 'purchase' | 'balance' | 'both';
export const GIFT_CARD_EMBED_HEIGHT_EVENT = 'opscend:gift-card:resize';

export function giftCardEmbedMode(value: string | null): GiftCardEmbedMode | null {
  return value === 'purchase' || value === 'balance' || value === 'both' ? value : null;
}

export function giftCardEmbedUrl(origin: string, slug: string, mode: GiftCardEmbedMode): string {
  if (!/^[a-z0-9-]{1,100}$/.test(slug) || !giftCardEmbedMode(mode)) return '';
  try {
    const base = new URL(origin);
    if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname))) return '';
    return new URL(`/gift-cards/embed/${encodeURIComponent(slug)}/${mode}`, base.origin).href;
  } catch { return ''; }
}

export function giftCardEmbedCode(origin: string, slug: string, mode: GiftCardEmbedMode): string {
  const url = giftCardEmbedUrl(origin, slug, mode);
  if (!url) return '';
  const title = mode === 'balance' ? 'Check gift card balance' : mode === 'purchase' ? 'Buy a gift card' : 'Gift cards';
  const height = mode === 'balance' ? 410 : mode === 'purchase' ? 760 : 1100;
  // Each snippet owns its own iframe. Only accept sizing messages from that frame
  // and its exact origin. No checkout data, card numbers or secrets cross this bridge.
  return `<iframe src="${url}" title="${title}" width="100%" height="${height}" style="display:block;width:100%;border:0;" allow="payment" loading="eager"></iframe>
<script>(function(){
  var frame=document.currentScript.previousElementSibling;
  if(!frame||frame.tagName!=='IFRAME')return;
  var origin=new URL(frame.src).origin;
  window.addEventListener('message',function(event){
    if(event.origin!==origin||event.source!==frame.contentWindow)return;
    var data=event.data;
    if(!data||data.type!=='${GIFT_CARD_EMBED_HEIGHT_EVENT}'||typeof data.height!=='number'||!Number.isFinite(data.height))return;
    frame.style.height=Math.min(2000,Math.max(180,Math.ceil(data.height)))+'px';
  });
})();</script>`;
}

export function giftCardEmbedAccent(value: string | null | undefined): { background: string; foreground: string } {
  let hex = value?.trim() ?? '';
  if (/^#[0-9a-f]{3}$/i.test(hex)) hex = '#' + [...hex.slice(1)].map(c => c + c).join('');
  if (!/^#[0-9a-f]{6}$/i.test(hex)) hex = '#172334';
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  const luminance = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  return { background: hex, foreground: luminance > .179 ? '#000000' : '#ffffff' };
}
