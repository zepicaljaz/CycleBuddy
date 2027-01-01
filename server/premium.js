// Who has Premium. The server decides it from the stored account, never from what a browser sends.

/** Premium: a live grant, a live Stripe subscription, a past-due grace period, or an old hand grant. */
export function hasPremium(user, now = new Date()) {
  if (!user || user.disabled) return false;
  if (user.grant?.until && new Date(user.grant.until) > now) return true;
  const stripe = user.stripe;
  if (stripe?.currentPeriodEnd && new Date(stripe.currentPeriodEnd) > now) {
    if (stripe.status === 'active' || stripe.status === 'trialing') return true;
  }
  if (stripe?.status === 'past_due' && stripe.graceUntil && new Date(stripe.graceUntil) > now) return true;
  return user.premiumGrant?.active === true;
}

/** Gives (`on`) or takes back a free Premium account. False when no account has that email. */
export async function grantPremium(db, email, on, now = new Date()) {
  const until = on ? new Date('2099-12-31T00:00:00.000Z') : now;
  const result = await db.collection('users').updateOne(
    { email: String(email ?? '').trim().toLowerCase() },
    {
      $set: {
        premiumGrant: { active: on, at: now },
        grant: on
          ? { until, kind: 'test', reason: 'Hand grant from the premium command', at: now }
          : { until: now, kind: 'test', reason: 'Hand grant removed', at: now },
      },
    },
  );
  return result.matchedCount === 1;
}
