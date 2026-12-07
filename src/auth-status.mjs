// This is deliberately a conservative UI detector, not an authentication API.
// Executed in the supplier page; returns booleans only, never account details.
export function inspectSupplierPage() {
  const visible = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  const text = el => (el?.textContent || '').replace(/\s+/g,' ').trim();
  const label = el => [el.getAttribute('aria-label'),el.getAttribute('title'),text(el)].filter(Boolean).join(' ').trim();
  const controls = [...document.querySelectorAll('a[href],button,[role="button"],input[type="submit"],option,label,[role="option"],select')];
  const active = controls.filter(visible);
  const loginText = /^(?:log\s*in|sign\s*in|login|log in to your account|sign in to your account)$/i;
  const logoutText = /^(?:log\s*out|sign\s*out|logout)$/i;
  const accountLogout = controls.some(el=>{
    // Account menu links can be collapsed; don't require visibility for a genuine logout link.
    if(el.tagName==='A') {try {const u=new URL(el.href,location.href);if(u.origin===location.origin&&/(?:^|\/)(?:logout|log-out|signout|sign-out)(?:\/|$)|[?&]action=logout(?:&|$)/i.test(u.pathname+u.search))return true;}catch{}}
    return visible(el)&&logoutText.test(text(el)||label(el));
  });
  const headings=[...document.querySelectorAll('h1,h2,h3,[role="heading"]')].filter(visible).map(text);
  const bodyText=(document.body?.innerText||'').slice(0,16000);
  const challenge=/just a moment|attention required|checking your browser|verify you are human|security verification|access denied/i.test(document.title)||!!document.querySelector('#challenge-form,#cf-challenge-running,iframe[src*="challenges.cloudflare.com"]')||headings.some(t=>/verify you are human|access denied|security verification/i.test(t));
  const password=[...document.querySelectorAll('input[type="password"]')].some(visible);
  const loginControl=active.some(el=>loginText.test(text(el)||el.value||label(el)));
  const loginHeading=headings.some(t=>/^(?:log\s*in|sign\s*in|welcome back|login)(?: to (?:your account|loot studios))?$/i.test(t));
  const myLootsHeading=headings.some(t=>/^my loots$/i.test(t))||/\bmy loots\b/i.test(document.title);
  const ownedControl=active.some(el=>/^owned(?: bundles| loots)?$/i.test(text(el)||label(el))||el.tagName==='SELECT'&&[...el.options].some(o=>/^owned$/i.test(text(o))));
  const bundleControl=active.some(el=>/^bundles$/i.test(text(el)||label(el)));
  const bundleLink=active.some(el=>{if(el.tagName!=='A')return false;try {const u=new URL(el.href);return u.origin===location.origin&&/^\/bundle\/[^/]+\/?$/.test(u.pathname);}catch{return false;}});
  const emptyCatalogue=/\b(?:no (?:owned )?(?:bundles|loots) (?:found|yet)|you (?:do not|don't) own any (?:bundles|loots))\b/i.test(bodyText);
  return {challenge,password,loginControl,loginHeading,accountLogout,myLootsHeading,ownedControl,bundleControl,bundleLink,emptyCatalogue};
}
export const AUTH_PROBE=`(${inspectSupplierPage.toString()})()`;
export function classifyAuth(raw,evidence={}) {
  let url;try{url=new URL(raw);}catch{return 'checking';}
  if(url.protocol!=='https:'||url.hostname!=='app.lootstudios.com'||url.port||url.username||url.password)return 'checking';
  if(evidence.challenge)return 'unverified';
  const loginPath=/(?:^|\/)(?:login|log-in|sign-in|signin|wp-login\.php|register)(?:\/|$)/i.test(url.pathname);
  if(loginPath||evidence.password||(evidence.loginHeading&&evidence.loginControl))return 'sign-in-required';
  if(evidence.accountLogout&&!evidence.loginControl)return 'connected';
  const catalogue=/^\/my-loots(?:\/|$)/i.test(url.pathname)&&evidence.myLootsHeading&&evidence.ownedControl&&evidence.bundleControl&&(evidence.bundleLink||evidence.emptyCatalogue);
  if(catalogue&&!evidence.loginControl)return 'connected';
  return 'checking';
}

// A supplier navigation can reset connection state before the next operation.
// Wait for positive evidence; never infer login from a successful preceding scan.
export async function awaitRoutineConnection({state,probe,wait,attempts=30,interval=400,purpose='routine'}) {
  const update=purpose==='supplier-update';
  const changed=update?'Supplier update check stopped or another operation started during authentication handoff.':'Supplier operation changed during routine handoff.';
  const unverified=update?'Loot Studios session could not be verified after ownership refresh. Open the supplier browser to check your sign-in, then retry Check for Updates.':'Loot Studios session could not be verified after plan generation. Open the supplier browser to check your sign-in, then preview the routine queue again.';
  const timedOut=update?'Loot Studios authentication check did not finish after ownership refresh. Check the connection and retry Check for Updates.':'Loot Studios authentication check did not finish after plan generation. Check the connection and preview the routine queue again.';
  const verified=()=>{
    const current=state();
    if(current.busy||current.quitting)throw Error(changed);
    if(current.auth==='connected')return true;
    if(current.auth!=='checking')throw Error(unverified);
    return false;
  };
  for(let i=0;i<=attempts;i++) {
    if(verified())return;
    if(i===attempts)break;
    await probe();
    if(verified())return;
    await wait(interval);
  }
  throw Error(timedOut);
}
