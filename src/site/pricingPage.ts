/**
 * /pricing: the two price blocks, the whole Free vs Premium comparison with ticks, and how paying
 * works. The homepage shows only the price blocks and links here. Every fact comes from offer.ts.
 */
import { finalCall, pricePlans, TICK } from './homePage';
import { PLAN_FEATURES, PRICE, PRICE_NOTES, money, type Included } from './offer';
import { escapeHtml as esc, siteClimbs, siteRoutes } from './roadsView';
import { PLANS } from '../training/plans';

const NO = '<span class="no" aria-label="Not included">–</span>';

/** "Every climb" reads better with the number: "All 13 climbs". */
function withCounts(text: string): string {
  return text
    .replace('Every climb', `All ${siteClimbs().length} climbs`)
    .replace('Every route', `All ${siteRoutes().length} routes`)
    .replace('Every plan', `All ${PLANS.length} plans`);
}

function cell(value: Included, premium: boolean): string {
  if (value === true) return `<td class="yes${premium ? ' premium' : ''}">${TICK}<span class="sr-only">Included</span></td>`;
  if (value === false) return `<td>${NO}</td>`;
  return `<td class="part${premium ? ' premium' : ''}">${premium ? TICK : ''}<span>${esc(withCounts(value))}</span></td>`;
}

export function pricingMain(): string {
  const groups = PLAN_FEATURES.map((group) => `
    <tbody>
      <tr class="compare-group"><th scope="rowgroup" colspan="3">${esc(group.group)}</th></tr>
      ${group.rows.map((row) => `<tr><th scope="row">${esc(row.what)}</th>${cell(row.free, false)}${cell(row.premium, true)}</tr>`).join('')}
    </tbody>`).join('');
  return `
    <section class="page-intro pricing-intro">
      <p class="eyebrow">Pricing</p>
      <h1>Start free. Go Premium for the whole game.</h1>
      <p class="lede">The free plan stays free. Premium opens every real climb and route, every landscape, the whole Career season and every training plan, from ${money(PRICE.launchMonthly)} a month at launch.</p>
    </section>
    <section class="site-section pricing-plans-band">
      <div class="site-wrap">${pricePlans()}</div>
    </section>
    <section class="site-section site-section-alt" id="compare">
      <div class="site-wrap">
        <p class="eyebrow reveal">Compare</p>
        <h2 class="reveal">Free and Premium, side by side</h2>
        <table class="compare-table reveal">
          <thead><tr><th scope="col"><span class="sr-only">What</span></th><th scope="col">Free<small>${money(0)}</small></th><th scope="col">Premium<small>from ${money(PRICE.launchMonthly)} a month</small></th></tr></thead>
          ${groups}
        </table>
      </div>
    </section>
    <section class="site-section" id="paying">
      <div class="site-wrap">
        <p class="eyebrow reveal">Good to know</p>
        <h2 class="reveal">How paying works</h2>
        <ul class="price-notes">${PRICE_NOTES.map((note) => `<li class="reveal">${TICK}<div><b>${esc(note.title)}</b><p>${esc(note.text)}</p></div></li>`).join('')}</ul>
        <p class="price-legal reveal">The full terms: <a href="/terms">Terms</a>, <a href="/refunds">Refunds</a> and <a href="/privacy">Privacy</a>.</p>
      </div>
    </section>
    ${finalCall()}`;
}
