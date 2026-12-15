import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { giftCardEmbedMode, giftCardEmbedUrl, giftCardEmbedCode, giftCardEmbedAccent, GIFT_CARD_EMBED_HEIGHT_EVENT } from '../src/app/core/gift-cards/gift-card-embed.ts';
const origin='https://app.opscend.app', slug='summit-phone-repair';
test('all three shop-specific URLs are deterministic',()=>{
  for(const mode of ['purchase','balance','both']){
    assert.equal(giftCardEmbedMode(mode),mode);
    assert.equal(giftCardEmbedUrl(origin,slug,mode),`${origin}/gift-cards/embed/${slug}/${mode}`);
  }
  assert.equal(giftCardEmbedMode('staff'),null);
});
test('unsafe origins and slug markup are rejected',()=>{
  assert.equal(giftCardEmbedUrl('javascript:alert(1)',slug,'both'),'');
  assert.equal(giftCardEmbedCode(origin,'x" onload="alert(1)','balance'),'');
  assert.equal(giftCardEmbedUrl('http://example.com',slug,'both'),'');
  assert.equal(giftCardEmbedUrl('http://localhost:4200',slug,'both'),`http://localhost:4200/gift-cards/embed/${slug}/both`);
});
test('snippet only carries the public URL and payment permission',()=>{
  const html=giftCardEmbedCode(origin,slug,'purchase');
  assert.match(html,/allow="payment"/);
  assert.match(html,/title="Buy a gift card"/);
  assert.doesNotMatch(html,/apiKey|clientSecret|requestId|accessToken/);
});
test('resize accepts only the iframe and exact expected origin',()=>{
  const html=giftCardEmbedCode(origin,slug,'both');
  const script=html.match(/<script>([\s\S]+)<\/script>/)[1];
  let listener; const source={}; const frame={tagName:'IFRAME',src:giftCardEmbedUrl(origin,slug,'both'),contentWindow:source,style:{height:'1100px'}};
  vm.runInNewContext(script,{URL,document:{currentScript:{previousElementSibling:frame}},window:{addEventListener:(name,fn)=>{assert.equal(name,'message');listener=fn;}}});
  const event={origin,source,data:{type:GIFT_CARD_EMBED_HEIGHT_EVENT,height:435.5}};
  listener({...event,origin:'https://evil.example'});assert.equal(frame.style.height,'1100px');
  listener({...event,source:{}});assert.equal(frame.style.height,'1100px');
  listener({...event,data:{type:'other',height:900}});assert.equal(frame.style.height,'1100px');
  listener({...event,data:{...event.data,height:NaN}});assert.equal(frame.style.height,'1100px');
  listener(event);assert.equal(frame.style.height,'436px');
  listener({...event,data:{...event.data,height:99999}});assert.equal(frame.style.height,'2000px');
  listener({...event,data:{...event.data,height:-5}});assert.equal(frame.style.height,'180px');
});
test('brand colors get readable text and safe fallback',()=>{
  assert.deepEqual(giftCardEmbedAccent('#fff'),{background:'#ffffff',foreground:'#000000'});
  assert.deepEqual(giftCardEmbedAccent('#000'),{background:'#000000',foreground:'#ffffff'});
  assert.deepEqual(giftCardEmbedAccent('url(evil)'),{background:'#172334',foreground:'#ffffff'});
});
