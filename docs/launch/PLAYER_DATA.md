# Player data: self-service and what happens when Premium ends

## What players can do themselves

Decided: players fix the simple things without writing to support.

| Action | Where (proposed) | Notes |
|---|---|---|
| Rename a ride | Analytics → Rides | |
| Hide a ride from records and analytics | Analytics → Rides | Reversible; the ride stays saved |
| Delete a ride | Analytics → Rides | Asks for confirmation; permanent |
| Change weight, height, FTP | Settings / profile | Applies from today. Past rides keep the value they were ridden with (proposed) |
| Export one ride as FIT | Analytics → Rides | Exists today |
| Export everything (backup) | Analytics → Rides → Export backup | Exists today |
| Withdraw heart-rate consent | Settings → Account | Stops storing HR; offers to delete stored HR |
| Delete the account | Settings → Account | Asks twice; cancels the Stripe subscription first, or tells the player to |
| See and manage the subscription | Settings → Account | Opens Stripe's management page, see [PAYMENTS.md](PAYMENTS.md) → Customer portal |

**Automatic power-spike filter while recording** (proposed): a sample far above what the rider
can do (e.g. over 3× FTP for one second when the seconds around it are normal) is flagged at
recording time and left out of bests and climb times. This prevents most correction requests.

Anything else (a wrong climb time, a ride that didn't save) goes to support, and the owner
fixes it in admin ([ADMIN.md](ADMIN.md) → Ride corrections).

## When Premium ends

Decided principle: **never take away what a player made.**

| Thing | After Premium ends |
|---|---|
| Rides and analytics history | Kept and visible; Premium-only analytics views lock |
| Career save | **Frozen where it stopped**, not reset. Riding on needs Premium again |
| Premium loops, climbs, routes | Locked; still listed with a lock, so the player sees what they'd get back |
| Training plan in progress | Paused, resumes on return |
| Climb times and bests on Premium climbs | Kept; visible in Analytics |
| Bike and kit | Kept |

Coming back after a break: everything continues where it stopped. Founding riders lose the
founder price only after a gap in the subscription (say so in the Terms and at cancel time).

## Inactive accounts

Proposed: after 3 years without a sign-in, email a warning; delete 30 days later unless the
player signs in. Written in the Privacy Policy ([LEGAL.md](LEGAL.md)).
