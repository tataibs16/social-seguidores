import { logger } from "./logger";
import { sendCustomEmail } from "./email";
import { appendEmailLog, hasCartRecoveryEmailBeenSent } from "./email-store";
import { findOrdersEligibleForCartRecovery } from "./orders-store";
import { hasPaidOrderForEmail } from "./orders-store";
import {
  findLeadsEligibleForRecovery,
  findLeadsEligibleForSequence,
  findLeadsForBackfill,
  markLeadConverted,
  markLeadRecoverySent,
  markLeadRecoverySentByEmail,
  updateLeadSequenceStep,
  type Lead,
} from "./leads-store";

// ─── Coupon mapping (initial cart recovery email) ─────────────────────────────
// 2k  Starter                → no coupon
// 6k  Growth / 10k Pro / 20k Authority → 25% off (25TODAY)
// 40k Influencer / 100k Scale / 200k Dominance / 400k Ultimate → 50% off (INSTAPOP50)

const COUPON_25: readonly string[] = ["6k", "10k", "20k"];
const COUPON_50: readonly string[] = ["40k", "100k", "200k", "400k"];

function getCoupon(
  planSlug: string | undefined,
): { code: string; pct: number } | null {
  if (!planSlug) return null;
  if ((COUPON_25 as string[]).includes(planSlug)) return { code: "25TODAY", pct: 25 };
  if ((COUPON_50 as string[]).includes(planSlug)) return { code: "INSTAPOP50", pct: 50 };
  return null; // Starter (2k) — no coupon
}

// ─── HTML helpers ─────────────────────────────────────────────────────────────

function escapeHtml(v: string): string {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstName(full: string): string {
  return (full || "").split(" ")[0];
}

// ─── Initial cart recovery email (immediate / 15-min) ─────────────────────────

function buildEmail(vars: {
  customerName?: string;
  instagramUsername: string;
  planSlug?: string;
}): { subject: string; htmlBody: string } {
  const coupon = getCoupon(vars.planSlug);
  const name = escapeHtml(firstName(vars.customerName || ""));
  const handle = escapeHtml(vars.instagramUsername.replace(/^@+/, ""));
  const displayName = name || `@${handle}`;

  const couponBlock = coupon
    ? `
      <div style="background:linear-gradient(135deg,#1a0833,#2d1166);border:1px solid rgba(139,92,246,0.4);border-radius:12px;padding:20px 24px;text-align:center;margin:24px 0;">
        <p style="margin:0 0 6px;color:#a78bfa;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Exclusive offer for you</p>
        <p style="margin:0 0 12px;color:#fff;font-size:22px;font-weight:900;line-height:1.2;">${coupon.pct}% OFF your order</p>
        <p style="margin:0 0 14px;color:#e2e8f0;font-size:14px;">Use this code at checkout:</p>
        <div style="display:inline-block;background:rgba(139,92,246,0.2);border:2px dashed #8B5CF6;border-radius:8px;padding:10px 28px;font-family:monospace;font-size:22px;font-weight:900;color:#fff;letter-spacing:4px;">${coupon.code}</div>
      </div>`
    : "";

  const subject = coupon
    ? `🎁 You're almost there — ${coupon.pct}% OFF just for you, @${handle}`
    : `👀 You almost finished, @${handle}`;

  const htmlBody = `
    <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hey, <strong>${displayName}</strong>! 👋</p>
    <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">You were just a few clicks away from growing your Instagram. Your order for <strong>@${handle}</strong> is still waiting for you.</p>
    ${couponBlock}
    <p style="text-align:center;margin:28px 0;">
      <a href="https://follow-me.chat/v1/?utm_source=email&utm_medium=cart_recovery&utm_campaign=abandoned#planos-grid"
         style="background:linear-gradient(135deg,#8B5CF6,#EC4899,#F97316);color:#fff;text-decoration:none;padding:14px 32px;border-radius:50px;font-weight:700;font-size:15px;display:inline-block;">
        Complete my order →
      </a>
    </p>
    <p style="margin:0;color:#666;font-size:13px;line-height:1.6;">Got any questions? Just reply to this email — we're here to help.</p>
  `;

  return { subject, htmlBody };
}

// ─── 90-day follow-up sequence templates ──────────────────────────────────────

interface SequenceTemplate {
  subject: string;
  body: string; // Plain text with optional {{name}}. Paragraphs separated by \n\n.
  cta: string;  // CTA button label
}

const SEQUENCE_TEMPLATES: SequenceTemplate[] = [
  // Day 1
  {
    subject: "You left your Instagram growth behind",
    body: `Hey {{name}},

I saw you checked out Follow-me but didn't finish your order.

Maybe you just got distracted. It happens.

But if your goal is to grow your Instagram with more consistency, real followers, and a stronger profile presence, this is a good moment to start.

Follow-me was created to help profiles stop looking stuck and start gaining more movement.

Continue where you left off:`,
    cta: "Continue my order now",
  },
  // Day 2
  {
    subject: "A quiet profile creates doubt",
    body: `Hey {{name}},

A quiet Instagram profile can have good content, but still create the wrong impression.

Low followers, low activity, and little movement can make people leave before they even understand what you offer.

Follow-me helps your profile look stronger with real followers, safe growth, and a simple process.

No complicated setup.

Just choose your plan and start growing.`,
    cta: "Start growing my Instagram",
  },
  // Day 3
  {
    subject: "I unlocked 25% OFF for you",
    body: `Hey {{name}},

To help you start today, I unlocked a special 25% discount for Follow-me.

Use this coupon at checkout:

__COUPON_25TODAY__

If you were still thinking about it, this is a better way to test Follow-me and start giving your profile more movement.

Real followers. Safer growth. Simple process.`,
    cta: "Use my 25% discount",
  },
  // Day 4
  {
    subject: "Still not sure if it's worth it?",
    body: `Hey {{name}},

It's normal to hesitate before trying something new.

But Follow-me was built to be simple: you choose a plan, apply your coupon, and start strengthening your profile with real followers.

You don't need to start big.

You can choose a smaller plan, test the process, and then decide if you want to keep growing.

Your 25% coupon is still available:

__COUPON_25TODAY__`,
    cta: "Start with 25% OFF",
  },
  // Day 5
  {
    subject: "Your 25% coupon may disappear soon",
    body: `Hey {{name}},

This is a direct reminder.

You can still use your 25% discount on Follow-me:

__COUPON_25TODAY__

But I wouldn't leave it for later.

The longer your profile stays quiet, the more chances you lose to look bigger, more active, and more trustworthy.

If you want to grow your Instagram with more consistency, now is a good time.`,
    cta: "Apply 25% now",
  },
  // Day 6
  {
    subject: "Okay, I improved the offer: 50% OFF",
    body: `Hey {{name}},

I'll be direct.

If 25% off wasn't enough, I unlocked a stronger offer for you:

__COUPON_INSTAPOP50__

That's half the price to start putting your Instagram profile in motion with Follow-me.

If you were waiting for a sign to start, this is it.`,
    cta: "Use my 50% discount",
  },
  // Day 7
  {
    subject: "Half the price to grow your Instagram",
    body: `Hey {{name}},

You now have access to the strongest Follow-me coupon:

__COUPON_INSTAPOP50__

With it, you start with 50% OFF.

If your profile feels stuck, small, or doesn't show the authority you want, waiting longer won't change that.

Follow-me was created to help you create that first wave of movement.

You don't need the perfect moment.

You can start now.`,
    cta: "Grow with 50% OFF",
  },
  // Day 8
  {
    subject: "You're delaying a simple decision",
    body: `Hey {{name}},

Maybe you're thinking:

"I'll check this later."

But "later" is exactly what keeps most profiles in the same place.

If you want more followers, more movement, and a stronger Instagram presence, you need to make a simple decision:

Start.

Your 50% coupon is still active:

__COUPON_INSTAPOP50__`,
    cta: "Stop delaying and start",
  },
  // Day 9
  {
    subject: "While you think, other profiles grow",
    body: `Hey {{name}},

On Instagram, perception matters.

When someone lands on a profile with more followers, more activity, and more presence, trust usually increases.

While you keep waiting, other profiles keep positioning themselves better.

The good news is that you can still start with 50% OFF.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Start before you fall behind",
  },
  // Day 10
  {
    subject: "Your Instagram needs to look alive",
    body: `Hey {{name}},

A profile with no movement sends the wrong message.

Even if your content is good.

Even if your offer is good.

Even if you have real potential.

First impressions matter.

Follow-me helps you strengthen that first impression with real followers, more presence, and more consistency.

And with INSTAPOP50, you start for half the price.`,
    cta: "Activate growth with 50% OFF",
  },
  // Day 11
  {
    subject: "Growth doesn't have to feel risky",
    body: `Hey {{name}},

Maybe your biggest doubt is safety.

And that makes sense.

Nobody wants to put their Instagram profile in the hands of a sketchy tool.

That's why Follow-me was built with a clear purpose: helping your profile grow with real followers through a verified, 100% protected tool designed to keep your process safe from start to finish.

No weird methods.

No confusing setup.

No shady feeling.

You choose your plan, use your coupon, and start with confidence.

__COUPON_INSTAPOP50__`,
    cta: "Start safely with Follow-me",
  },
  // Day 12
  {
    subject: "A small profile can hurt trust",
    body: `Hey {{name}},

Let's be honest.

A profile that looks too small can make people hesitate before clicking your link, sending a DM, or buying from you.

That doesn't mean your work is bad.

It means your profile perception may not be helping you enough.

Follow-me helps improve that first impression.

And today, you can still use:

__COUPON_INSTAPOP50__`,
    cta: "Strengthen my profile now",
  },
  // Day 13
  {
    subject: "You already know you need to grow",
    body: `Hey {{name}},

You probably didn't find Follow-me by accident.

You know your Instagram could be stronger.

You know more followers help with perception.

You know a profile with more movement gets more attention.

So maybe the decision isn't "if" you should grow.

It's "when."

And today, you can still start with 50% OFF.

__COUPON_INSTAPOP50__`,
    cta: "Start today",
  },
  // Day 14
  {
    subject: "50% OFF is still available",
    body: `Hey {{name}},

Just a reminder:

Your 50% discount is still available for now.

__COUPON_INSTAPOP50__

This is the kind of offer that makes sense if you were waiting for a better chance to start.

You pay less, test Follow-me, and start giving your profile more movement.

Simple.`,
    cta: "Use 50% OFF now",
  },
  // Day 15
  {
    subject: "You made it this far and still haven't started",
    body: `Hey {{name}},

You've already received reminders, explanations, 25% OFF, and now 50% OFF.

If you still haven't started, maybe the problem isn't the price.

Maybe it's just the habit of leaving everything for later.

But Instagram doesn't wait.

If you want to grow, you need to move.

Use the coupon:

__COUPON_INSTAPOP50__`,
    cta: "Start without overthinking",
  },
  // Day 16
  {
    subject: "Your competitor isn't waiting for you",
    body: `Hey {{name}},

While you're thinking about whether it's worth it, other profiles are growing.

They look more active.

They look more credible.

They look stronger.

That doesn't happen by accident.

It happens because they move.

Follow-me is a simple way to start moving your profile forward.

And with INSTAPOP50, you start for half the price.`,
    cta: "Grow before it gets harder",
  },
  // Day 17
  {
    subject: "Nobody wants to follow a profile that looks abandoned",
    body: `Hey {{name}},

Think like a regular Instagram user.

When you land on a profile with low movement, low followers, and little social proof, do you trust it immediately?

Probably not.

Now think about how many people may be doing the same thing with your profile.

Follow-me helps improve that first impression.

Use your 50% coupon:

__COUPON_INSTAPOP50__`,
    cta: "Improve my profile perception",
  },
  // Day 18
  {
    subject: "Don't let this coupon go to waste",
    body: `Hey {{name}},

This is a strong coupon to leave unused.

__COUPON_INSTAPOP50__

You can use it now and start with 50% OFF.

If you decide to grow later, you may ask yourself why you didn't start earlier when you had a better deal.

So if strengthening your Instagram makes sense for you, use the coupon while it's still available.`,
    cta: "Claim my discount",
  },
  // Day 19
  {
    subject: "You may be losing followers every day",
    body: `Hey {{name}},

Sometimes people do visit your profile.

But they leave without following.

Not because your content is bad.

But because the profile doesn't feel strong enough at first glance.

Low movement, low followers, and low activity can reduce trust.

Follow-me helps change that first impression.

And you still have 50% OFF with:

__COUPON_INSTAPOP50__`,
    cta: "Make my profile look stronger",
  },
  // Day 20
  {
    subject: "With 50% OFF, the excuse gets smaller",
    body: `Hey {{name}},

I'll be honest.

With 50% OFF, the barrier is much lower.

You don't need to start with the biggest plan.

You don't need to wait for the perfect month.

You just need to decide that your profile deserves more movement.

Use:

__COUPON_INSTAPOP50__

And start today.`,
    cta: "Start for half the price",
  },
  // Day 21
  {
    subject: "A weak profile sends a weak message",
    body: `Hey {{name}},

It may sound harsh, but it's true.

A weak-looking profile sends a weak message.

Even when there's a good product behind it.

Even when there's a good service behind it.

Even when there's real potential behind it.

On Instagram, perception comes before explanation.

Follow-me helps your profile look more active, more trusted, and more prepared to receive new people.

Use the coupon:

__COUPON_INSTAPOP50__`,
    cta: "Strengthen my Instagram now",
  },
  // Day 22
  {
    subject: "You've already lost enough time",
    body: `Hey {{name}},

If you've made it this far, you've probably thought about starting more than once.

But thinking doesn't increase your followers.

Thinking doesn't create movement.

Thinking doesn't improve your profile perception.

Action does.

Follow-me is here for that.

Use INSTAPOP50 and start with 50% OFF.`,
    cta: "Put my profile in motion",
  },
  // Day 23
  {
    subject: "The first step is what unlocks growth",
    body: `Hey {{name}},

A lot of people don't grow because they never take the first step.

They keep waiting for the perfect moment.

The perfect content.

The perfect strategy.

Meanwhile, the profile stays stuck.

Follow-me can be that first move to strengthen your presence and improve your Instagram perception.

And with 50% OFF, it's easier to start.

__COUPON_INSTAPOP50__`,
    cta: "Take the first step",
  },
  // Day 24
  {
    subject: "Is your profile smaller than it should be?",
    body: `Hey {{name}},

If your Instagram is smaller than it should be, that's not just a small detail.

It affects authority.

It affects trust.

It affects the way people see you or your brand.

Follow-me was created to help you grow with more consistency and real followers.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Fix this now",
  },
  // Day 25
  {
    subject: "Not growing has a cost too",
    body: `Hey {{name}},

Most people only think about the cost of buying.

Almost nobody thinks about the cost of staying stuck.

How many people don't follow you?

How many people don't trust you?

How many opportunities pass because your profile looks smaller than it should?

Follow-me is not just about followers.

It's about perception, movement, and presence.

Use INSTAPOP50.`,
    cta: "Grow with 50% OFF",
  },
  // Day 26
  {
    subject: "I'm warning you while you still can use it",
    body: `Hey {{name}},

This is one of the last reminders about your 50% coupon.

__COUPON_INSTAPOP50__

If you want to try Follow-me for half the price, this is the moment.

You may decide to buy later.

But maybe not with this offer.

So use it while it still makes sense.`,
    cta: "Use the coupon now",
  },
  // Day 27
  {
    subject: "Either you grow, or you stay invisible",
    body: `Hey {{name}},

Let's be direct.

On Instagram, staying still is also a choice.

You can keep waiting for your profile to grow by itself.

Or you can take action and start building more presence now.

Follow-me helps you get out of invisibility with real followers, verified growth, and a 100% protected process.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Stop being invisible",
  },
  // Day 28
  {
    subject: "Last call to use 50% OFF",
    body: `Hey {{name}},

This is one of the final emails you'll receive about this offer.

Your 50% coupon is still available:

__COUPON_INSTAPOP50__

If you want to strengthen your profile, look more trustworthy, and start getting more movement on Instagram, this is the time.

After this, you may continue in the same place wondering why you didn't start earlier.`,
    cta: "Activate my final discount",
  },
  // Day 29
  {
    subject: "Tomorrow I stop reminding you",
    body: `Hey {{name}},

Tomorrow is the last email in this sequence.

After that, I'll understand that now isn't your moment.

But before that, I need to remind you:

You can still start with Follow-me using 50% OFF.

Use:

__COUPON_INSTAPOP50__

If you want to grow your Instagram, improve your presence, and give your profile more strength, don't let this die because of distraction.`,
    cta: "Start before the final reminder",
  },
  // Day 30
  {
    subject: "Final reminder: your 50% coupon ends here",
    body: `Hey {{name}},

This is the final email in this sequence.

You had the chance to start.

You received 25% OFF.

Then you received the best offer: 50% OFF.

If it still makes sense for you to grow your Instagram, strengthen your profile, and gain more presence with real followers, this is the moment.

Use your final coupon:

__COUPON_INSTAPOP50__

After this, this condition may no longer be available for you.`,
    cta: "Use my final 50% coupon",
  },
  // Day 31
  {
    subject: "You've been stuck at the same number long enough",
    body: `Hey {{name}},

Real talk.

How long has your follower count been sitting in the same place?

A week? A month? Longer?

Staying stuck doesn't just feel bad.

It silently kills the momentum your profile should have.

Real followers create visible movement. Movement creates trust. Trust creates growth.

You can start today with 50% OFF using:

__COUPON_INSTAPOP50__`,
    cta: "Break out of the plateau",
  },
  // Day 32
  {
    subject: "What do big Instagram profiles all have in common?",
    body: `Hey {{name}},

Social proof.

It doesn't matter if you're a business, a creator, a personal brand, or just someone building a presence.

The profiles that attract attention, followers, and opportunities all look like they already have traction.

That's not an accident.

That's strategy.

Follow-me helps your profile build that first layer of social proof — real followers, visible movement, and more credibility.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Build my social proof now",
  },
  // Day 33
  {
    subject: "Brands don't work with small profiles",
    body: `Hey {{name}},

If your goal includes brand deals, collaborations, or monetizing your audience — here's the truth.

Brands look at follower count first.

They may not admit it, but they do.

A profile with 500 followers gets ignored.

A profile with 10,000 followers gets opportunities.

Follow-me helps you reach those numbers faster.

And today, you can still use 50% OFF.

__COUPON_INSTAPOP50__`,
    cta: "Get my profile noticed",
  },
  // Day 34
  {
    subject: "You have great content. You just need more eyes on it.",
    body: `Hey {{name}},

Here's what frustrates a lot of creators.

They put out great content.

They're consistent.

They have a good message.

And still — nothing seems to move.

The problem isn't the content.

It's that not enough people are seeing it.

Follow-me helps change that with real followers who add momentum to your profile.

Start with 50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Get more eyes on my content",
  },
  // Day 35
  {
    subject: "The Instagram algorithm doesn't favor small profiles",
    body: `Hey {{name}},

The algorithm shows content to more people when it already has engagement.

That means if your profile starts small and stagnant, the algorithm has no reason to push you further.

More followers and more movement signal to the algorithm that your profile is worth showing.

Follow-me gives you that initial push — with real followers and safe growth.

Use your 50% coupon:

__COUPON_INSTAPOP50__`,
    cta: "Signal growth to the algorithm",
  },
  // Day 36
  {
    subject: "A simple truth about Instagram that nobody talks about",
    body: `Hey {{name}},

Numbers matter.

Not because they define your worth.

But because they influence how people perceive you before they even read your bio.

A profile with more followers looks more established.

A profile that looks more established gets taken more seriously.

Getting taken seriously opens more doors.

That's the simple truth.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Look more established now",
  },
  // Day 37
  {
    subject: "Your Instagram profile is still the same",
    body: `Hey {{name}},

I noticed.

Your profile hasn't moved.

Same number.

Same position.

Same starting point.

Here's the thing.

If you keep doing the same thing, you'll get the same result.

Follow-me is a simple change.

One action.

Real followers.

More movement.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Change something today",
  },
  // Day 38
  {
    subject: "People buy from who they trust. Followers build trust.",
    body: `Hey {{name}},

Trust is the most valuable thing online.

And on Instagram, trust is built in seconds — through perception.

Before someone reads your caption, checks your stories, or clicks your link — they see your follower count.

A strong number signals that others already trust you.

That changes how people behave on your profile.

Follow-me helps you build that trust signal faster.

50% OFF with:

__COUPON_INSTAPOP50__`,
    cta: "Build trust with more followers",
  },
  // Day 39
  {
    subject: "Every day without growth is costing you",
    body: `Hey {{name}},

There's a cost most people never calculate.

The cost of staying stuck.

Every day your profile looks small:

— Someone doesn't follow you
— Someone doesn't trust you
— Someone doesn't buy from you
— Someone goes to a competitor instead

You may never notice these losses individually. But they add up.

Follow-me is less expensive than staying invisible.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Stop the silent losses",
  },
  // Day 40
  {
    subject: "Stop blaming the algorithm. Fix your profile.",
    body: `Hey {{name}},

The algorithm isn't the main problem.

The problem is that a small, stagnant profile gives the algorithm nothing to work with.

You need to meet it halfway.

More followers → more engagement signals → more reach → more organic growth.

Follow-me gets you to that starting point faster.

And with 50% OFF, it's easier than ever to begin.

__COUPON_INSTAPOP50__`,
    cta: "Fix the root of the problem",
  },
  // Day 41
  {
    subject: "The ugly truth about 'organic-only' growth",
    body: `Hey {{name}},

People who tell you to grow 100% organically rarely tell you the full story.

Organic growth is slow.

Very slow.

It takes months — sometimes years — to build real momentum without any initial boost.

And in that time, your competitors are growing.

Your audience is following other profiles.

Your window is closing.

Follow-me gives you the boost to get the ball rolling — so your organic content actually has a chance to shine.

50% OFF with INSTAPOP50.`,
    cta: "Get the momentum I've been missing",
  },
  // Day 42
  {
    subject: "Your content deserves to be seen",
    body: `Hey {{name}},

If you're creating content and nobody's seeing it, that's not a content problem.

That's a distribution problem.

More followers means more people in your audience who can engage, share, and amplify your content.

Don't let good content die on a small profile.

Give it the audience it deserves.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Get my content the attention it deserves",
  },
  // Day 43
  {
    subject: "Most profiles give up right here. Will you?",
    body: `Hey {{name}},

The majority of people who start thinking about growing their Instagram never do anything about it.

They get excited.

They look at options.

They get distracted.

And then life moves on.

Months later, same profile. Same small number.

You're still here. That means something.

Don't be one of the ones who gave up.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Be different — start today",
  },
  // Day 44
  {
    subject: "Instagram is a numbers game. Start playing.",
    body: `Hey {{name}},

Whether you like it or not, Instagram is partly a numbers game.

More followers.
More credibility.
More reach.
More impact.

You don't need to love that reality.

You just need to work with it.

Follow-me helps you build that numerical foundation quickly and safely.

Use your 50% coupon:

__COUPON_INSTAPOP50__`,
    cta: "Play the game to win",
  },
  // Day 45
  {
    subject: "You're losing more by not growing than by starting",
    body: `Hey {{name}},

Think about what a bigger Instagram profile could mean for you.

More followers → More trust → More clicks → More sales.

Or: More collaborations. More partnerships. More opportunities.

The revenue potential of a stronger profile far exceeds the cost of getting there.

And with 50% OFF, the investment is even smaller.

Don't think about what you spend. Think about what you gain.

__COUPON_INSTAPOP50__`,
    cta: "Turn followers into opportunity",
  },
  // Day 46
  {
    subject: "You said you wanted to grow. Prove it.",
    body: `Hey {{name}},

You looked at Follow-me.

You thought about it.

You considered it.

At some point, you decided you wanted a bigger Instagram presence.

That decision is still valid.

The only thing missing is the action.

Prove to yourself that you're serious about your growth.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Prove I'm serious about growth",
  },
  // Day 47
  {
    subject: "3 reasons your Instagram hasn't grown yet",
    body: `Hey {{name}},

1. You're waiting for the perfect moment (it doesn't exist)

2. You're scared it won't work (it will)

3. You keep leaving it for tomorrow (tomorrow is today)

None of these are real barriers.

They're just habits of hesitation.

Break the pattern.

Use Follow-me with 50% OFF today.

__COUPON_INSTAPOP50__`,
    cta: "Break the habit of waiting",
  },
  // Day 48
  {
    subject: "Half price. Still here. Still waiting for you.",
    body: `Hey {{name}},

Your 50% coupon hasn't expired.

__COUPON_INSTAPOP50__

You can still start with half the price.

I'm not sure how long offers like this stay active.

But right now, today, at this moment — it's still valid.

The decision is yours.`,
    cta: "Use it before it's gone",
  },
  // Day 49
  {
    subject: "Someone else is getting the followers you're not",
    body: `Hey {{name}},

On Instagram, followers are a finite resource of attention.

Every person that could follow you but doesn't... follows someone else.

Some of those people are in your exact niche.

Some of them are competitors who are growing because they took action when they had the chance.

You still have that chance.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Claim followers before someone else does",
  },
  // Day 50
  {
    subject: "50 days. Still the same profile. Let's change that.",
    body: `Hey {{name}},

You've been getting these emails for a while now.

And your profile is probably still in the same place it was when this started.

I don't say that to make you feel bad.

I say it because you clearly want more for your Instagram — otherwise you wouldn't have looked at Follow-me in the first place.

The offer is still here.

50% OFF.

__COUPON_INSTAPOP50__

The question is whether today is finally the day you do something about it.`,
    cta: "Day 50 — make it count",
  },
  // Day 51
  {
    subject: "Let's cut to the chase",
    body: `Hey {{name}},

No long story today.

You know what Follow-me does.

You know what your coupon is worth.

You know your profile needs more movement.

50% OFF with INSTAPOP50.

What are you waiting for?`,
    cta: "Get it done",
  },
  // Day 52
  {
    subject: "The gap between you and bigger profiles isn't talent",
    body: `Hey {{name}},

It's not that other profiles are more talented.

It's not that they have better content.

It's that they took action earlier.

They built their follower base.

They built social proof.

And now the algorithm rewards them with more reach.

You can start closing that gap today.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Start closing the gap",
  },
  // Day 53
  {
    subject: "You want growth but you won't take the step",
    body: `Hey {{name}},

This is an honest observation.

You clearly want a bigger Instagram presence.

Everything about your behavior shows that.

But there's a disconnect between wanting and doing.

That disconnect is the only thing standing between you and a stronger profile.

One step.

That's all it takes.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Take the one step that matters",
  },
  // Day 54
  {
    subject: "What if this email is your turning point?",
    body: `Hey {{name}},

Some decisions seem small in the moment.

But they end up being pivotal.

Getting the first 10,000 followers could be the moment your Instagram starts actually working for you.

It could be the moment a brand notices you.

It could be the start of a real following.

What if starting today is that moment?

Use:

__COUPON_INSTAPOP50__`,
    cta: "Make this my turning point",
  },
  // Day 55
  {
    subject: "Do you know what 10,000 followers does to a profile?",
    body: `Hey {{name}},

It changes how people perceive you the moment they land.

It signals authority in your niche.

It makes organic followers more likely to click Follow because they see you already have an audience.

It attracts brand inquiries.

10,000 is the first real milestone.

Follow-me helps you get there faster.

50% OFF with INSTAPOP50.`,
    cta: "Hit 10K faster",
  },
  // Day 56
  {
    subject: "Still 50% OFF. Still waiting for you to grab it.",
    body: `Hey {{name}},

This offer isn't going anywhere right now.

__COUPON_INSTAPOP50__

But that's exactly what makes it dangerous.

When something is always available, we stop feeling the urgency to act.

Don't let "it'll be there tomorrow" become your reason to never start.

Use the coupon today.`,
    cta: "Don't use 'tomorrow' as an excuse",
  },
  // Day 57
  {
    subject: "Other profiles in your niche are using this right now",
    body: `Hey {{name}},

Profiles in your exact space are growing right now.

Some of them are investing in their social proof while you're still deciding.

By the time you feel ready to grow, the gap may already be too big to close easily.

Don't let that happen.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Grow before the gap widens",
  },
  // Day 58
  {
    subject: "Your small profile is costing you right now",
    body: `Hey {{name}},

Every day your profile is small, you're paying a price you can't see.

— Lost followers who didn't click Follow
— Lost clients who went to a bigger profile
— Lost deals because you didn't look serious enough
— Lost credibility in the eyes of people who might have trusted you

The invisible cost of staying small is real.

Follow-me is the visible investment that stops those invisible losses.

50% OFF with:

__COUPON_INSTAPOP50__`,
    cta: "Stop the invisible losses",
  },
  // Day 59
  {
    subject: "The hardest part is starting. Everything else is easier.",
    body: `Hey {{name}},

The first step is the heaviest.

After that, it gets easier.

Once your profile starts showing movement, the algorithm kicks in.

Organic followers start coming.

Engagement increases.

Opportunities appear.

But none of it starts without that first move.

Follow-me is that first move.

50% OFF with INSTAPOP50.`,
    cta: "Take the hardest step",
  },
  // Day 60
  {
    subject: "Two months. Zero action. It's time.",
    body: `Hey {{name}},

Two months of emails.

Two months of offers.

Two months of the same profile.

I'm not here to judge.

I'm here to remind you that your window is still open.

Your 50% discount is still valid.

Your profile still has potential.

But windows don't stay open forever.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Use my window while it's open",
  },
  // Day 61
  {
    subject: "New day. Same choice in front of you.",
    body: `Hey {{name}},

Every day you wake up, the choice is the same.

Stay where you are.

Or take a step forward.

Most days we choose comfort.

But comfort doesn't grow Instagram profiles.

Action does.

Today, the action is simple.

One coupon. One click. One decision.

__COUPON_INSTAPOP50__`,
    cta: "Choose action today",
  },
  // Day 62
  {
    subject: "One decision separates you from a stronger profile",
    body: `Hey {{name}},

On one side: a profile that looks small, stagnant, and forgettable.

On the other side: a profile with more presence, more authority, and more movement.

The only thing between you and the second option is a decision.

You've been circling that decision for a while.

Time to land.

__COUPON_INSTAPOP50__`,
    cta: "Land the decision",
  },
  // Day 63
  {
    subject: "You're leaving real opportunities on the table",
    body: `Hey {{name}},

A bigger Instagram profile doesn't just feel better.

It works better.

Better conversion rates. More DMs. More brand awareness. More sales.

Every day your profile stays small is a day those opportunities go somewhere else.

The math is simple.

More followers = more potential.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Unlock my profile's potential",
  },
  // Day 64
  {
    subject: "Why are you still waiting?",
    body: `Hey {{name}},

I genuinely want to understand.

What's holding you back?

If it's the price — you have 50% OFF.

If it's safety concerns — Follow-me is trusted and tested.

If it's doubt about results — real followers, real movement, real growth.

If it's just habit — that's the easiest thing to change.

Whatever the reason, the coupon handles most of them.

__COUPON_INSTAPOP50__`,
    cta: "Remove the last barrier",
  },
  // Day 65
  {
    subject: "This could be the email that changes your Instagram",
    body: `Hey {{name}},

Bold? Maybe.

But consider this.

You've been here before.

You've been close before.

What if this is the moment you finally decide to act?

What if this email — not the next one, not next week — is the one that changes everything?

You have 50% OFF.

You have a working tool.

You have a profile that needs this.

__COUPON_INSTAPOP50__`,
    cta: "Make this the moment",
  },
  // Day 66
  {
    subject: "While you hesitate, your competition moves forward",
    body: `Hey {{name}},

There are people in your exact space.

Same niche. Same audience. Same goals.

Some of them hesitate like you.

But some of them act.

Right now, the ones who acted have more followers, more credibility, and more reach.

The gap grows every single day.

Close it.

__COUPON_INSTAPOP50__`,
    cta: "Close the gap today",
  },
  // Day 67
  {
    subject: "Confidence on Instagram starts with followers",
    body: `Hey {{name}},

There's a psychological effect most people ignore.

When you have more followers, you post with more confidence.

When you post with more confidence, your content gets better.

Better content gets more engagement.

More engagement gets more organic followers.

It's a positive spiral.

But it starts with that first boost.

Follow-me is that boost.

50% OFF with INSTAPOP50.`,
    cta: "Start the positive spiral",
  },
  // Day 68
  {
    subject: "Is 50% OFF still not enough to make you move?",
    body: `Hey {{name}},

I'm asking seriously.

You have half the price.

You have a working tool.

You have a clear problem on your profile.

What would need to be different for you to act?

Because from where I'm standing, the offer couldn't be much better.

__COUPON_INSTAPOP50__

Use it.`,
    cta: "Use the offer already",
  },
  // Day 69
  {
    subject: "What would a bigger profile actually mean for you?",
    body: `Hey {{name}},

Take 30 seconds and think about this.

What would your life look like with 10,000 real followers on Instagram?

More credibility? More clients? More collaborations?

Whatever your answer is — that's what you're leaving on the table every day you don't start.

Follow-me is the first step toward that version of your profile.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Step toward that version of my profile",
  },
  // Day 70
  {
    subject: "You've read every email. Now act on them.",
    body: `Hey {{name}},

You've seen the messages.

You've read the arguments.

You understand why Instagram growth matters.

You know the coupon. You know the price.

There's nothing left to explain.

The only thing left is for you to decide.

__COUPON_INSTAPOP50__

Do it.`,
    cta: "Do it now",
  },
  // Day 71
  {
    subject: "This is getting serious now",
    body: `Hey {{name}},

We're past the gentle reminders.

Past the explanations.

Past the long persuasion.

Your profile needs more followers.

You have 50% OFF.

This offer won't last forever.

And neither can the gap between where you are and where you want to be.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Get serious about my growth",
  },
  // Day 72
  {
    subject: "I'm running low on patience for this offer",
    body: `Hey {{name}},

Let me be honest.

I've given you 50% OFF for a long time now.

That's not something I keep open indefinitely.

If you want to lock in the best price to start growing your Instagram, now is a better time than later.

No drama. Just logic.

__COUPON_INSTAPOP50__`,
    cta: "Lock it in before it's gone",
  },
  // Day 73
  {
    subject: "Last time I'll push this hard on the price",
    body: `Hey {{name}},

After this, I'll accept that the price wasn't the main barrier.

So let me say it clearly one more time.

You can start with Follow-me at 50% OFF right now.

__COUPON_INSTAPOP50__

That's the best offer I have.

If you want a bigger, stronger, more credible Instagram profile, this is the moment to use it.`,
    cta: "Use the best offer available",
  },
  // Day 74
  {
    subject: "What happens to profiles that never grow",
    body: `Hey {{name}},

They don't just stay small.

They become invisible.

In a world where everyone is fighting for attention on Instagram, standing still means falling behind.

Profiles without momentum get buried.

Content without social proof gets ignored.

Don't let your profile become one of the forgotten ones.

Use:

__COUPON_INSTAPOP50__`,
    cta: "Don't become invisible",
  },
  // Day 75
  {
    subject: "75 days in. Your profile deserves better than this.",
    body: `Hey {{name}},

You've been going back and forth on this for a long time.

And I get it.

But your profile is still waiting for you to do something.

It's still the same number.

It still doesn't have the movement it could have.

You deserve a stronger Instagram presence.

Start with 50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Give my profile what it deserves",
  },
  // Day 76
  {
    subject: "I've been patient. Now it's your turn to move.",
    body: `Hey {{name}},

I've sent emails.

I've offered discounts.

I've explained the benefits.

I've given you time.

Now I need something from you.

A decision.

One way or the other.

If you're ready to grow, use:

__COUPON_INSTAPOP50__`,
    cta: "Make the decision now",
  },
  // Day 77
  {
    subject: "Do you actually want to stay where you are?",
    body: `Hey {{name}},

Because that's what not acting means.

It means you're choosing to stay where you are.

And maybe that's fine for you.

But if there's any part of you that knows your profile could be bigger, stronger, and more respected — and you're just not doing anything about it —

That's a problem worth fixing.

Use:

__COUPON_INSTAPOP50__`,
    cta: "I don't want to stay stuck",
  },
  // Day 78
  {
    subject: "The offer is strong. My patience isn't infinite.",
    body: `Hey {{name}},

At some point, the 50% OFF coupon stops making sense for me to keep offering.

We're getting close to that point.

If you want the best deal to start growing your Instagram, use it now.

__COUPON_INSTAPOP50__

Simple.`,
    cta: "Use it now",
  },
  // Day 79
  {
    subject: "Final stretch. Don't let this opportunity die.",
    body: `Hey {{name}},

We're in the final stretch of this email sequence.

You've had weeks of messages, offers, and reasons to start.

If you still haven't moved, you're close to losing this window completely.

50% OFF.

Real followers.

A stronger profile.

Don't let this one die.

__COUPON_INSTAPOP50__`,
    cta: "Grab it before it's gone",
  },
  // Day 80
  {
    subject: "10 more emails. Then this offer disappears.",
    body: `Hey {{name}},

After this, there are 10 emails left in this sequence.

After that, this conversation — and this offer — is over.

If you've been thinking about starting, this countdown is real.

__COUPON_INSTAPOP50__

Use it while the door is still open.`,
    cta: "Start before the door closes",
  },
  // Day 81
  {
    subject: "9 emails left. Still 50% OFF.",
    body: `Hey {{name}},

9 more chances after today.

Then this sequence ends and the offer closes with it.

Your Instagram profile doesn't have to stay where it is.

But the window to change that at 50% OFF is narrowing fast.

__COUPON_INSTAPOP50__`,
    cta: "Don't waste another day",
  },
  // Day 82
  {
    subject: "8 days left — and your profile still needs this",
    body: `Hey {{name}},

8 emails left.

Your follower count is still the same.

Your profile still doesn't have the movement it could have.

The good news: there's still time.

Use INSTAPOP50 before this sequence runs out.

__COUPON_INSTAPOP50__`,
    cta: "Use it while there's still time",
  },
  // Day 83
  {
    subject: "7 days left. The final week of this offer.",
    body: `Hey {{name}},

One week left in this sequence.

One week to use your 50% coupon.

__COUPON_INSTAPOP50__

After that, this offer is done.

Your profile still needs real followers, more movement, and a stronger presence.

This is the last week to get it at half the price.`,
    cta: "Start in the final week",
  },
  // Day 84
  {
    subject: "6 days left. The clock is ticking.",
    body: `Hey {{name}},

6 days remaining.

Every day you wait is a day fewer with this deal.

There's no good reason to wait until the last minute when the offer is exactly the same right now.

Start today with 50% OFF.

__COUPON_INSTAPOP50__`,
    cta: "Don't wait for the last day",
  },
  // Day 85
  {
    subject: "5 days left. This isn't a bluff.",
    body: `Hey {{name}},

5 emails left after this one.

Then this sequence ends.

Then the 50% offer for your account is gone.

I've been consistent about this.

I haven't pulled the deal early.

But when this sequence ends — it ends.

__COUPON_INSTAPOP50__`,
    cta: "Lock it in with 5 days left",
  },
  // Day 86
  {
    subject: "4 days remaining. Think carefully.",
    body: `Hey {{name}},

4 emails left after today.

You've had months to think about this.

You know Follow-me works.

You know your profile needs it.

You know 50% OFF is a strong deal.

4 days left to act on that knowledge.

__COUPON_INSTAPOP50__`,
    cta: "Act on what I know",
  },
  // Day 87
  {
    subject: "3 days left. Still 50% OFF.",
    body: `Hey {{name}},

3 emails left in this sequence.

Including this one.

If you want to start with half the price, it's now or in the next 2 messages.

After that, this offer expires for your account.

__COUPON_INSTAPOP50__

Don't let it expire.`,
    cta: "Use it with 3 days left",
  },
  // Day 88
  {
    subject: "48 hours. Two emails left.",
    body: `Hey {{name}},

Two emails after this.

Then it's done.

If you want real followers, a stronger profile, and the best deal I can offer —

You have 48 hours.

__COUPON_INSTAPOP50__

Last chance to use it at full discount.`,
    cta: "Use it in the next 48 hours",
  },
  // Day 89
  {
    subject: "Tomorrow is the last email. Use this before then.",
    body: `Hey {{name}},

Tomorrow is the final email in this sequence.

After that, this 50% offer closes.

If you've been waiting for the right moment, let me be clear:

This is it.

Tomorrow, the deal expires.

Today, it's still yours.

__COUPON_INSTAPOP50__

Use it now.`,
    cta: "Use it before tomorrow",
  },
  // Day 90
  {
    subject: "Final email. This is goodbye — unless you act.",
    body: `Hey {{name}},

This is the last email in this sequence.

After this, I won't be sending more follow-ups.

You had 90 days.

You had 25% OFF and then 50% OFF.

You had every reason to start.

If there's still a version of you that wants a bigger, stronger Instagram profile — this is the moment.

Right now.

__COUPON_INSTAPOP50__

If you use this coupon today, you start. If you don't, this closes.

The choice was always yours.`,
    cta: "Start right now. Final chance.",
  },
];

// ─── Sequence email HTML builder ─────────────────────────────────────────────

const COUPON_PLACEHOLDERS: Record<string, string> = {
  "__COUPON_25TODAY__": "25TODAY",
  "__COUPON_INSTAPOP50__": "INSTAPOP50",
};

function couponBox(code: string): string {
  return `<div style="background:linear-gradient(135deg,#1a0833,#2d1166);border:1px solid rgba(139,92,246,0.4);border-radius:12px;padding:20px 24px;text-align:center;margin:24px 0;">
    <p style="margin:0 0 6px;color:#a78bfa;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Your exclusive coupon</p>
    <div style="display:inline-block;background:rgba(139,92,246,0.2);border:2px dashed #8B5CF6;border-radius:8px;padding:10px 28px;font-family:monospace;font-size:22px;font-weight:900;color:#fff;letter-spacing:4px;">${code}</div>
  </div>`;
}

function renderSequenceBodyToHtml(body: string, displayName: string): string {
  let resolved = body.replace(/\{\{name\}\}/g, displayName);

  // Replace coupon placeholder tokens with styled HTML boxes
  for (const [token, code] of Object.entries(COUPON_PLACEHOLDERS)) {
    resolved = resolved.replace(new RegExp(token, "g"), `\x00COUPON:${code}\x00`);
  }

  const paragraphs = resolved.split(/\n\n+/).map(p => p.trim()).filter(Boolean);
  const parts: string[] = [];

  for (const para of paragraphs) {
    if (para.startsWith("\x00COUPON:") && para.endsWith("\x00")) {
      const code = para.slice("\x00COUPON:".length, -1);
      parts.push(couponBox(code));
      continue;
    }

    // Inline-bold any coupon codes that weren't in a standalone block
    const htmlContent = para
      .replace(/INSTAPOP50/g, '<strong style="color:#7C3AED;font-family:monospace;">INSTAPOP50</strong>')
      .replace(/25TODAY/g, '<strong style="color:#7C3AED;font-family:monospace;">25TODAY</strong>')
      .replace(/\n/g, "<br>");

    parts.push(`<p style="margin:0 0 14px;color:#1F1B2E;font-size:15px;line-height:1.6;">${htmlContent}</p>`);
  }

  return parts.join("\n");
}

function buildSequenceEmail(
  step: number,
  vars: { email: string; instagramUsername: string; sentAt: Date; leadId: string },
): { subject: string; htmlBody: string } {
  const template = SEQUENCE_TEMPLATES[step - 1];
  if (!template) throw new Error(`No template for sequence step ${step}`);

  const handle = vars.instagramUsername.replace(/^@+/, "");
  const displayName = `@${escapeHtml(handle)}`;

  const date = vars.sentAt.toISOString().slice(0, 10);
  const checkoutUrl =
    `https://follow-me.chat/v1/?utm_source=email&utm_medium=sequence` +
    `&utm_campaign=day_${step}` +
    `&utm_content=${encodeURIComponent(vars.email)}` +
    `&utm_term=${date}` +
    `#planos-grid`;

  const bodyHtml = renderSequenceBodyToHtml(template.body, displayName);

  const ctaButton = `<p style="text-align:center;margin:28px 0;">
    <a href="${escapeHtml(checkoutUrl)}"
       style="background:linear-gradient(135deg,#8B5CF6,#EC4899,#F97316);color:#fff;text-decoration:none;padding:14px 32px;border-radius:50px;font-weight:700;font-size:15px;display:inline-block;">
      ${escapeHtml(template.cta)} →
    </a>
  </p>`;

  const footer = `<p style="margin:8px 0 0;color:#999;font-size:12px;line-height:1.5;">Got any questions? Just reply to this email — we're here to help.</p>`;

  const htmlBody = `${bodyHtml}\n${ctaButton}\n${footer}`;

  return { subject: template.subject, htmlBody };
}

// ─── Scheduler ────────────────────────────────────────────────────────────────

export async function runCartRecoveryEmails(): Promise<void> {
  // ── Awaiting-payment orders (the original flow) ──
  try {
    const orders = await findOrdersEligibleForCartRecovery();

    if (orders.length > 0) {
      logger.info({ count: orders.length }, "Cart recovery: checking eligible orders");
    }

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const order of orders) {
      const alreadySent = await hasCartRecoveryEmailBeenSent(order.id);
      if (alreadySent) {
        skipped++;
        continue;
      }

      const { subject, htmlBody } = buildEmail({
        customerName: order.customerName,
        instagramUsername: order.instagramUsername,
        planSlug: order.planSlug,
      });

      const result = await sendCustomEmail(
        order.customerEmail,
        subject,
        htmlBody,
        { orderId: order.id },
      );

      try {
        await appendEmailLog({
          orderId: order.id,
          customerEmail: order.customerEmail,
          subject,
          htmlBody,
          templateId: "cart_recovery",
          source: "auto",
          status: result.success ? "sent" : "failed",
          errorMessage: result.error,
        });
      } catch (logErr) {
        logger.error({ err: logErr, orderId: order.id }, "Cart recovery: failed to persist email log");
      }

      if (result.success) {
        sent++;
        // Sync the leads table so the 90-day sequence can start for this email
        // (V3 creates a lead + a preorder; this prevents a duplicate recovery email
        // from the leads section while still unlocking the sequence).
        void markLeadRecoverySentByEmail(order.customerEmail).catch(() => {});
        logger.info(
          { orderId: order.id, handle: order.instagramUsername, planSlug: order.planSlug },
          "Cart recovery email sent",
        );
      } else {
        failed++;
        logger.warn(
          { orderId: order.id, error: result.error },
          "Cart recovery email failed",
        );
      }
    }

    if (sent > 0 || failed > 0) {
      logger.info({ sent, skipped, failed }, "Cart recovery pass complete");
    }
  } catch (err) {
    logger.error({ err }, "Cart recovery scheduler error");
  }

  // ── Leads that entered email but never clicked checkout (initial 15-min email) ──
  try {
    const leads = await findLeadsEligibleForRecovery();

    if (leads.length === 0) return;

    logger.info({ count: leads.length }, "Lead recovery: checking eligible leads");

    let sent = 0;
    let failed = 0;

    for (const lead of leads) {
      const { subject, htmlBody } = buildEmail({
        instagramUsername: lead.instagramUsername,
        planSlug: lead.planSlug,
      });

      const result = await sendCustomEmail(lead.email, subject, htmlBody, { orderId: "" });

      await markLeadRecoverySent(lead.id);

      if (result.success) {
        sent++;
        logger.info(
          { leadId: lead.id, handle: lead.instagramUsername, planSlug: lead.planSlug },
          "Lead recovery email sent",
        );
      } else {
        failed++;
        logger.warn({ leadId: lead.id, error: result.error }, "Lead recovery email failed");
      }
    }

    if (sent > 0 || failed > 0) {
      logger.info({ sent, failed }, "Lead recovery pass complete");
    }
  } catch (err) {
    logger.error({ err }, "Lead recovery scheduler error");
  }
}

/**
 * Sends the next email in the 90-day follow-up sequence to eligible leads.
 * A lead is eligible when:
 *   - not yet converted
 *   - got the initial recovery email >24h ago (for step 0)
 *   - or last sequence email was sent >24h ago (for step > 0)
 *   - step < 30
 * Runs every 5 minutes alongside runCartRecoveryEmails.
 */
export async function runLeadSequenceEmails(): Promise<void> {
  try {
    const leads = await findLeadsEligibleForSequence();
    if (leads.length === 0) return;

    logger.info({ count: leads.length }, "Lead sequence: eligible leads found");

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const lead of leads) {
      await sendNextSequenceStep(lead, "scheduler");
      // Results are counted inside but we just log aggregate here
    }

    void sent; void skipped; void failed;
    logger.info({ count: leads.length }, "Lead sequence pass complete");
  } catch (err) {
    logger.error({ err }, "Lead sequence scheduler error");
  }
}

/**
 * Sends the next sequence step for a single lead.
 * Returns "sent" | "skipped" | "failed".
 */
export async function sendNextSequenceStep(
  lead: Lead,
  source: "scheduler" | "backfill",
): Promise<"sent" | "skipped" | "failed"> {
  const nextStep = lead.sequenceStep + 1;

  if (nextStep > SEQUENCE_TEMPLATES.length) {
    return "skipped";
  }

  // Safety check: stop if this email has already converted
  const hasPaid = await hasPaidOrderForEmail(lead.email);
  if (hasPaid) {
    await markLeadConverted(lead.email);
    logger.info(
      { leadId: lead.id, email: lead.email },
      "Lead sequence: skipped — lead already has a paid order",
    );
    return "skipped";
  }

  const { subject, htmlBody } = buildSequenceEmail(nextStep, {
    email: lead.email,
    instagramUsername: lead.instagramUsername,
    sentAt: new Date(),
    leadId: lead.id,
  });

  const result = await sendCustomEmail(lead.email, subject, htmlBody, { orderId: lead.id });

  await updateLeadSequenceStep(lead.id, nextStep);

  try {
    await appendEmailLog({
      orderId: lead.id,
      customerEmail: lead.email,
      subject,
      htmlBody,
      templateId: `sequence_day_${nextStep}`,
      source: "auto",
      status: result.success ? "sent" : "failed",
      errorMessage: result.error,
    });
  } catch (_logErr) {
    // Non-critical — don't let a log failure abort the send
  }

  if (result.success) {
    logger.info(
      { leadId: lead.id, handle: lead.instagramUsername, step: nextStep, source },
      "Sequence email sent",
    );
    return "sent";
  } else {
    logger.warn(
      { leadId: lead.id, step: nextStep, error: result.error },
      "Sequence email failed",
    );
    return "failed";
  }
}

/**
 * Sends a single sequence step email to any email address for testing.
 * Does NOT update the database — purely for QA/preview.
 * Prefixes the subject with "[TEST Day N]" to distinguish from real sends.
 */
export async function sendSequenceTestEmail(
  step: number,
  email: string,
  handle: string,
): Promise<{ success: boolean; subject?: string; error?: string }> {
  if (step < 1 || step > SEQUENCE_TEMPLATES.length) {
    return { success: false, error: `Invalid step ${step}` };
  }
  const { subject, htmlBody } = buildSequenceEmail(step, {
    email,
    instagramUsername: handle || email.split("@")[0],
    sentAt: new Date(),
    leadId: "test",
  });
  const testSubject = `[TEST Day ${step}] ${subject}`;
  const result = await sendCustomEmail(email, testSubject, htmlBody, { orderId: "" });
  return { success: result.success, subject: testSubject, error: result.error };
}

/**
 * Backfill runner: sends sequence day 1 to ALL unconverted leads with
 * sequence_step = 0 that are older than 24h. Includes a configurable delay
 * between sends to avoid rate-limiting.
 */
export async function runSequenceBackfill(
  delayMs = 400,
): Promise<{ total: number; sent: number; skipped: number; failed: number }> {
  const leads = await findLeadsForBackfill();

  logger.info({ count: leads.length }, "Sequence backfill: starting");

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const lead of leads) {
    const outcome = await sendNextSequenceStep(lead, "backfill");
    if (outcome === "sent") sent++;
    else if (outcome === "skipped") skipped++;
    else failed++;

    if (delayMs > 0 && lead !== leads[leads.length - 1]) {
      await new Promise(r => setTimeout(r, delayMs));
    }
  }

  logger.info(
    { total: leads.length, sent, skipped, failed },
    "Sequence backfill complete",
  );

  return { total: leads.length, sent, skipped, failed };
}
