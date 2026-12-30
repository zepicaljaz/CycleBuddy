// Who has Premium. The server decides it from the stored account, never from what a browser sends.

/** An account given Premium by us (owner, testers): no payment and no end date. */
export function hasPremium(user) {
  return user?.premiumGrant?.active === true;
}

/** Gives (`on`) or takes back a free Premium account. False when no account has that email. */
export async function grantPremium(db, email, on, now = new Date()) {
  const result = await db.collection('users').updateOne(
    { email: String(email ?? '').trim().toLowerCase() },
    { $set: { premiumGrant: { active: on, at: now } } },
  );
  return result.matchedCount === 1;
}
