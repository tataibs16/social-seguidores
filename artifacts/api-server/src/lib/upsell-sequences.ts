import { logger } from "./logger";
import { sendCustomEmail } from "./email";
import { appendEmailLog } from "./email-store";
import {
  findUpsellLeadsEligibleForSequence,
  markUpsellConverted,
  unsubscribeUpsellByEmail,
  updateUpsellSequenceStep,
  upsertUpsellLead,
  type UpsellLead,
  type UpsellSequenceType,
} from "./upsell-leads-store";
import {
  findPaidFollowerOrderEmailsInWindow,
  findPaidLikesOrderEmailsInWindow,
  hasPaidLikesOrderForEmail,
  hasPaidViewsOrderForEmail,
  hasRefundedMainOrderForEmail,
} from "./orders-store";

// ─── Template definition ──────────────────────────────────────────────────────

interface UpsellTemplate {
  subject: string;
  body: string; // Plain text. Paragraphs separated by \n\n. {{name}} is replaced.
  cta: string;
}

// ─── Coupon helpers ───────────────────────────────────────────────────────────

function getCouponForStep(step: number): { code: string; pct: number } | null {
  if (step >= 1 && step <= 3) return null;
  if (step >= 4 && step <= 7) return { code: "25TODAY", pct: 25 };
  return { code: "INSTAPOP50", pct: 50 };
}

// ─── UP5 — Likes follow-up (60 days) ─────────────────────────────────────────

const UP5_TEMPLATES: UpsellTemplate[] = [
  // Day 1
  {
    subject: "Your followers are live — here's the next step",
    body: `Hey {{name}},

Your followers are already on the way thanks to Follow-me.

Now there's one more move that can make a real difference for your account.

Instagram's algorithm doesn't just count followers — it watches how people interact with your posts. Likes are one of the strongest signals the algorithm uses to decide who sees your content.

Without enough engagement, even good posts get buried and never leave your existing audience.

With the right likes boost, your posts can reach thousands of people who don't follow you yet.

If you want your content to go further, this is the next step:`,
    cta: "Boost my post likes",
  },
  // Day 2
  {
    subject: "The accounts growing fastest on Instagram all do this",
    body: `Hey {{name}},

Have you noticed that the accounts blowing up on Instagram right now all have one thing in common?

High like counts on their posts.

Not because they're luckier than you — but because likes signal quality to the algorithm. A post with strong engagement gets pushed to new audiences automatically.

Your followers are growing. Now it's time to make sure your posts are getting the reach they deserve.

Start boosting your likes today:`,
    cta: "Get more likes",
  },
  // Day 3
  {
    subject: "No likes = the algorithm ignores your posts",
    body: `Hey {{name}},

Here's something most people don't realize about Instagram.

The algorithm doesn't distribute content equally. It amplifies content that already shows signs of engagement — and likes are one of the clearest signals it tracks.

A post with 50 likes and 500 followers will outperform a post with 5 likes and 5,000 followers every time.

Your followers are building. Your likes need to keep up.

See your options here:`,
    cta: "Boost post likes now",
  },
  // Day 4 — 25% OFF
  {
    subject: "25% OFF — boost your Instagram likes today",
    body: `Hey {{name}},

To make it easier to take the next step, I've unlocked a 25% discount on Instagram likes for you.

Use this coupon at checkout:

__COUPON_25TODAY__

Likes are what tell the algorithm your content is worth pushing to non-followers. Without them, your posts stay inside your existing audience bubble — no matter how good they are.

With a boost, one post can start reaching thousands of new people.

Apply your discount here:`,
    cta: "Use my 25% discount",
  },
  // Day 5 — 25% OFF
  {
    subject: "Your likes discount is live — make your posts count",
    body: `Hey {{name}},

A reminder that your 25% OFF coupon is still available:

__COUPON_25TODAY__

Every day your posts go without likes is a day the algorithm decides they're not worth pushing. And once a post loses momentum, it rarely recovers.

The earlier you boost, the more reach you get. It's how the algorithm works.

Your discount is waiting:`,
    cta: "Apply 25% OFF now",
  },
  // Day 6 — 25% OFF
  {
    subject: "Engagement rate is what Instagram actually cares about",
    body: `Hey {{name}},

Follower count is what people see. Engagement rate is what Instagram watches.

Your engagement rate is calculated based on likes, comments, and saves relative to your followers. A high rate tells the algorithm your content is valuable — and it starts distributing your posts wider.

A low rate keeps you stuck inside your existing audience, no matter how much your follower count grows.

The fix is simple. Boost your likes with 25% OFF:

__COUPON_25TODAY__`,
    cta: "Improve my engagement now",
  },
  // Day 7 — 25% OFF
  {
    subject: "Last call for 25% OFF — this expires soon",
    body: `Hey {{name}},

A direct reminder: your 25% discount on likes is still available, but it won't last forever.

__COUPON_25TODAY__

You already took the first step with followers. Likes are what turn that investment into real reach — content that goes beyond your existing audience and lands in front of people who don't know you yet.

Don't leave the coupon unused:`,
    cta: "Use 25% OFF before it expires",
  },
  // Day 8 — INSTAPOP50
  {
    subject: "I upgraded your offer: 50% OFF Instagram likes",
    body: `Hey {{name}},

Since you haven't grabbed the likes boost yet, I'm upgrading your discount.

Use this coupon at checkout:

__COUPON_INSTAPOP50__

That's 50% OFF — half the price to start making your posts visible to new audiences.

Likes are what push content into Explore and into the feeds of non-followers. Without them, you're paying for followers who see posts that never leave your bubble.

Grab the 50% offer here:`,
    cta: "Use my 50% discount",
  },
  // Day 9 — INSTAPOP50
  {
    subject: "What 6,000 likes does to a post in 24 hours",
    body: `Hey {{name}},

When a post gets a sudden spike in likes, the algorithm treats it as a trending signal.

It starts showing the post to people outside your followers — first to friends of people who liked it, then to broader audiences based on your niche.

That's how posts go from 300 views to 30,000 views. Not because of luck, but because of early engagement signals.

With 50% OFF, this is the most accessible way to create that spike:

__COUPON_INSTAPOP50__`,
    cta: "Boost my post now",
  },
  // Day 10 — INSTAPOP50
  {
    subject: "Your posts are reaching less people than they should",
    body: `Hey {{name}},

You have followers. You're posting. But the reach is probably lower than you expected.

That's because reach on Instagram is tied to engagement signals — primarily likes. Without them, the algorithm caps how far your content travels.

The 50% OFF offer gives you a way to break through that cap:

__COUPON_INSTAPOP50__

More likes = more reach = more new followers who find you organically.`,
    cta: "Break through the reach cap",
  },
  // Day 11 — INSTAPOP50
  {
    subject: "The difference between trending and ignored on Instagram",
    body: `Hey {{name}},

Two posts. Same quality. Same hashtags. Same time posted.

One gets 200 likes in the first hour. The other gets 12.

The algorithm sees the first one as trending content and pushes it to thousands more people. The second one gets buried.

The difference isn't talent. It's the initial engagement signal.

50% OFF is your way to create that signal:

__COUPON_INSTAPOP50__`,
    cta: "Get the trending signal",
  },
  // Day 12 — INSTAPOP50
  {
    subject: "Profiles with high engagement get shown to new audiences",
    body: `Hey {{name}},

Instagram's Explore page doesn't pick content at random.

It uses engagement history — likes, saves, shares — to identify which profiles consistently produce content people interact with. Those profiles get pushed to new audiences repeatedly.

Right now, your engagement history might not be strong enough to trigger that push.

Boosting your likes changes that signal. 50% OFF is still here:

__COUPON_INSTAPOP50__`,
    cta: "Start building engagement history",
  },
  // Day 13 — INSTAPOP50
  {
    subject: "How one post with likes can change your whole account trajectory",
    body: `Hey {{name}},

A single post with strong engagement can create a compounding effect for your whole account.

When one post performs well — high likes, strong signals — Instagram begins testing your future posts with slightly larger audiences. Each strong post expands the next one's reach a little more.

That's how accounts break through plateaus. One well-performing post starts the chain.

50% OFF on likes — start the chain with your next post:

__COUPON_INSTAPOP50__`,
    cta: "Start the chain now",
  },
  // Day 14 — INSTAPOP50
  {
    subject: "Two weeks. Still coasting on follower count alone.",
    body: `Hey {{name}},

It's been two weeks since you boosted your followers. That's a great foundation.

But followers alone don't drive reach. The algorithm also wants to see engagement — and likes are the most visible engagement metric.

Without them, your posts are reaching your existing audience and stopping there.

The 50% OFF offer is still available. Use it to complete the picture:

__COUPON_INSTAPOP50__`,
    cta: "Complete the growth picture",
  },
  // Day 15 — INSTAPOP50
  {
    subject: "Every post without likes is a missed Explore opportunity",
    body: `Hey {{name}},

The Explore page has over 200 million daily visitors.

Every post with strong engagement has a chance to appear there. Every post without it doesn't.

You already have followers. You're already posting. The only missing piece is the engagement signal that tells Instagram your content deserves Explore placement.

50% OFF likes — don't miss another opportunity:

__COUPON_INSTAPOP50__`,
    cta: "Reach the Explore page",
  },
  // Day 16 — INSTAPOP50
  {
    subject: "Brands look at likes before they look at followers",
    body: `Hey {{name}},

Before a brand reaches out for a collab, they check engagement.

A profile with 10,000 followers and 800 likes per post looks far more attractive than one with 20,000 followers and 50 likes per post.

Engagement rate is the metric that opens DMs from sponsors and partners.

50% OFF is your move toward a profile that attracts opportunities:

__COUPON_INSTAPOP50__`,
    cta: "Boost my engagement rate",
  },
  // Day 17 — INSTAPOP50
  {
    subject: "The algorithm pushes what signals engagement — likes signal it",
    body: `Hey {{name}},

Instagram's algorithm is a distribution machine. It decides who sees what based on signals.

The strongest signals it watches: likes, saves, shares, comments.

Likes are the fastest signal to generate and the most visible. They tell the algorithm: this content is worth showing more people.

Without them, you're invisible to the algorithm's amplification system.

Still 50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Send the right signal",
  },
  // Day 18 — INSTAPOP50
  {
    subject: "You have followers. Now make them look active.",
    body: `Hey {{name}},

New visitors to your profile look at two things: follower count and engagement.

A profile with 5,000 followers and posts getting 400 likes looks healthy and credible.

A profile with 5,000 followers and posts getting 30 likes looks inactive, even if you post every day.

You've already handled the followers. Likes complete the picture.

50% OFF to make your profile look as active as it is:

__COUPON_INSTAPOP50__`,
    cta: "Make my profile look active",
  },
  // Day 19 — INSTAPOP50
  {
    subject: "Still no likes boost? Here's what that costs you.",
    body: `Hey {{name}},

Every day without an engagement boost is a day your posts reach less people than they could.

Reach means new followers. New followers mean more opportunities — whether that's sales, collabs, or personal growth.

The longer the gap, the more compounding growth you're missing.

50% OFF is still here. The cost of not using it is real:

__COUPON_INSTAPOP50__`,
    cta: "Stop leaving reach on the table",
  },
  // Day 20 — INSTAPOP50
  {
    subject: "Posts with high likes reach people you've never seen",
    body: `Hey {{name}},

When your post gets a strong likes count quickly, Instagram starts showing it to:

— Friends of people who liked it
— People in similar niches
— People who follow similar accounts to yours

That's organic reach you can't buy directly. But you can trigger it by creating the initial engagement signal.

50% OFF — trigger the organic chain reaction:

__COUPON_INSTAPOP50__`,
    cta: "Trigger organic reach",
  },
  // Day 21 — INSTAPOP50
  {
    subject: "Three weeks in. The gap between you and viral is still closeable.",
    body: `Hey {{name}},

You're three weeks into your growth journey. Your followers are building.

But viral reach on Instagram isn't about time — it's about the right signal at the right moment.

One post with a strong likes boost can perform now just as well as it would have on day one.

The 50% offer is still active. Three weeks in is still the right time:

__COUPON_INSTAPOP50__`,
    cta: "Boost my posts now",
  },
  // Day 22 — INSTAPOP50
  {
    subject: "Instagram rewards content that gets engagement — here's proof",
    body: `Hey {{name}},

Instagram's own Creator Academy states that "content that generates high engagement gets distributed more widely."

High engagement starts with likes. Likes come first, before saves and shares. They're the first thing the algorithm measures when deciding whether to push a post further.

Your posts deserve that push.

50% OFF to earn it:

__COUPON_INSTAPOP50__`,
    cta: "Earn more reach today",
  },
  // Day 23 — INSTAPOP50
  {
    subject: "Your post can go from 200 views to 200,000 with the right likes",
    body: `Hey {{name}},

This isn't an exaggeration. It's how the distribution algorithm works.

A post with strong early likes gets tested with slightly larger audiences. If those audiences also engage, it gets tested wider again. The cycle compounds.

200 views becomes 2,000 becomes 20,000 becomes 200,000. Each time the algorithm decides: "this is performing, let's show it to more people."

Likes are what start that cycle.

50% OFF — start the cycle:

__COUPON_INSTAPOP50__`,
    cta: "Start my growth cycle",
  },
  // Day 24 — INSTAPOP50
  {
    subject: "Other profiles in your niche just got 10,000 new likes",
    body: `Hey {{name}},

While your posts are building organic engagement slowly, other accounts in your space are triggering the algorithm with a likes boost.

Those accounts are getting pushed to new audiences right now.

You can do the same. The 50% OFF offer is still available.

Don't let the gap widen:

__COUPON_INSTAPOP50__`,
    cta: "Close the gap now",
  },
  // Day 25 — INSTAPOP50
  {
    subject: "The single fastest way to boost your reach this week",
    body: `Hey {{name}},

There are a lot of strategies for growing on Instagram. Most take months.

One that shows results within 24-48 hours: boosting your likes on a new post.

The increased engagement signal pushes the post to new audiences quickly. It's the fastest way to get your content in front of people outside your current followers.

50% OFF — fastest move you can make this week:

__COUPON_INSTAPOP50__`,
    cta: "Make my fastest move now",
  },
  // Day 26 — INSTAPOP50
  {
    subject: "You already invested in followers. Protect that investment.",
    body: `Hey {{name}},

When your profile has growing followers but low engagement, it creates a credibility gap.

New visitors see: lots of followers, few interactions. That signals to them that something is off — and they leave without following.

Protecting your follower investment means matching it with engagement. Likes close that gap and make your profile look as credible as it is.

50% OFF — protect what you've built:

__COUPON_INSTAPOP50__`,
    cta: "Protect my growth investment",
  },
  // Day 27 — INSTAPOP50
  {
    subject: "A page with followers but no likes looks inactive. Fix it.",
    body: `Hey {{name}},

Perception matters on Instagram. A profile that looks active grows faster than one that looks dormant.

If your posts consistently show low likes relative to your follower count, it signals inactivity — both to the algorithm and to real visitors.

Boosting your likes signals activity and credibility simultaneously.

50% OFF to fix the perception:

__COUPON_INSTAPOP50__`,
    cta: "Fix my profile perception",
  },
  // Day 28 — INSTAPOP50
  {
    subject: "Four weeks without a boost. Let's change that today.",
    body: `Hey {{name}},

A month in, and your follower count is growing.

But growth compounds faster when likes and followers work together. Each strong post signals to the algorithm that your account deserves wider distribution.

The longer you wait, the longer the compound effect is delayed.

50% OFF to accelerate right now:

__COUPON_INSTAPOP50__`,
    cta: "Accelerate my growth now",
  },
  // Day 29 — INSTAPOP50
  {
    subject: "Explore is full of posts with likes. Yours could be there.",
    body: `Hey {{name}},

Explore placement is the most powerful organic growth trigger on Instagram.

Accounts in your niche are appearing there right now because their posts hit the engagement thresholds the algorithm looks for. Likes are the biggest contributor to those thresholds.

You're one boost away from being in that conversation.

50% OFF — be in the Explore conversation:

__COUPON_INSTAPOP50__`,
    cta: "Get my posts on Explore",
  },
  // Day 30 — INSTAPOP50
  {
    subject: "One month. Here's how to break out of the growth plateau.",
    body: `Hey {{name}},

One month in. You've built a real foundation.

Now it's time to break through the plateau that every account hits when follower growth outpaces engagement growth.

The solution is simple: match your follower boost with a likes boost. Strong engagement signals from multiple posts tell the algorithm your account is worth distributing wider.

30 days is the perfect moment to make this move.

50% OFF — break the plateau today:

__COUPON_INSTAPOP50__`,
    cta: "Break my plateau",
  },
  // Day 31 — INSTAPOP50
  {
    subject: "Your account is stuck in a loop the algorithm created",
    body: `Hey {{name}},

Here's the loop most accounts get trapped in:

Low likes → algorithm limits reach → fewer new followers → fewer likes → algorithm limits reach further.

The only way to break it is an external signal — a likes boost that tells the algorithm your content is worth distributing.

Once you break the loop, organic growth starts compounding again.

50% OFF — break the loop:

__COUPON_INSTAPOP50__`,
    cta: "Break the algorithm loop",
  },
  // Day 32 — INSTAPOP50
  {
    subject: "Likes are the signal the algorithm uses to set your reach ceiling",
    body: `Hey {{name}},

Every Instagram account has a reach ceiling — a maximum audience size the algorithm is willing to push content to.

That ceiling is set by historical engagement data. Accounts with consistently high likes get a higher ceiling. Accounts with low likes get capped early.

Boosting your likes raises your ceiling permanently over time.

50% OFF to start raising it:

__COUPON_INSTAPOP50__`,
    cta: "Raise my reach ceiling",
  },
  // Day 33 — INSTAPOP50
  {
    subject: "50% OFF is still here. Your competition isn't waiting.",
    body: `Hey {{name}},

Other creators in your niche are boosting their engagement this week.

Their posts are getting pushed to new audiences. They're picking up followers you could have had.

The 50% OFF offer is still here. The question is how long you want to wait while others move.

Make the move today:

__COUPON_INSTAPOP50__`,
    cta: "Move now",
  },
  // Day 34 — INSTAPOP50
  {
    subject: "I'm not giving up on your growth — and you shouldn't either",
    body: `Hey {{name}},

I keep sending these because I genuinely believe your profile has more potential than it's currently reaching.

The likes boost isn't a magic trick. It's a strategic signal that gives the algorithm a reason to distribute your content wider.

Paired with the follower growth you've already started, it's the most impactful thing you can do for your account right now.

50% OFF — still here for you:

__COUPON_INSTAPOP50__`,
    cta: "Take the next step",
  },
  // Day 35 — INSTAPOP50
  {
    subject: "Every day without likes is a day you're not compounding",
    body: `Hey {{name}},

Instagram growth compounds. Each post with strong engagement makes the next one perform better.

But compounding only works when you have the signal. Without likes, the algorithm treats each post in isolation — no momentum, no carry-over reach.

With a boost, you start building a performance history that makes every future post reach further automatically.

50% OFF — start compounding:

__COUPON_INSTAPOP50__`,
    cta: "Start the compound effect",
  },
  // Day 36 — INSTAPOP50
  {
    subject: "The profiles that hit 100k followers all ran their engagement",
    body: `Hey {{name}},

Look at any account that grew from 1,000 to 100,000 followers in under a year.

Almost all of them talk about the period when their engagement suddenly "clicked" — when posts started getting much more visibility than before.

That click wasn't random. It was a signal shift. Their engagement crossed a threshold that told the algorithm they were worth amplifying.

You can trigger that shift.

50% OFF to do it:

__COUPON_INSTAPOP50__`,
    cta: "Trigger my signal shift",
  },
  // Day 37 — INSTAPOP50
  {
    subject: "Here's exactly what happens to your post after 10,000 likes",
    body: `Hey {{name}},

When a post hits strong like numbers quickly, Instagram's system does three things:

1. Shows it to followers of accounts that liked it
2. Tests it in niche-based hashtag feeds
3. Begins eligibility testing for Explore placement

Each of these steps brings new audiences. Each new audience that engages adds more momentum.

The likes are just the trigger. The reach that follows is organic.

50% OFF to pull the trigger:

__COUPON_INSTAPOP50__`,
    cta: "Pull the trigger on reach",
  },
  // Day 38 — INSTAPOP50
  {
    subject: "You're watching other accounts go viral. Yours could too.",
    body: `Hey {{name}},

Those accounts going viral in your niche aren't doing something you can't do.

They're creating the engagement signal that tells the algorithm their content is trending. That signal triggers amplification.

You can create the same signal. The 50% OFF offer makes it the most accessible it's ever been.

Stop watching. Start moving:

__COUPON_INSTAPOP50__`,
    cta: "Create my viral signal",
  },
  // Day 39 — INSTAPOP50
  {
    subject: "A strong profile needs more than followers — it needs proof",
    body: `Hey {{name}},

Followers are promise. Likes are proof.

Promise says: people chose to follow this account.
Proof says: people are actively engaging with this content.

Brands, collaborators, and new visitors look at both. A profile with proof converts them into followers, partners, and customers far more effectively.

You have the promise. Add the proof.

50% OFF to complete your profile story:

__COUPON_INSTAPOP50__`,
    cta: "Add proof to my profile",
  },
  // Day 40 — INSTAPOP50
  {
    subject: "40 days. Still no engagement boost. This is holding you back.",
    body: `Hey {{name}},

Forty days of growing followers without an engagement boost means you've been leaving reach on the table every single day.

Every post that could have gone further. Every new follower you could have gained organically through Explore. Every collab opportunity that went to a higher-engagement account.

The 50% OFF offer is still here. There's no better moment than right now to change this:

__COUPON_INSTAPOP50__`,
    cta: "Stop leaving reach behind",
  },
  // Day 41 — INSTAPOP50
  {
    subject: "Your posts deserve more reach than the algorithm gives them for free",
    body: `Hey {{name}},

The Instagram algorithm gives free organic reach to posts that already signal strong engagement.

For accounts that don't have that signal yet, organic reach is severely limited.

You can bridge that gap with a likes boost — a direct injection of engagement that tells the algorithm your content deserves wider distribution.

50% OFF — bridge the gap:

__COUPON_INSTAPOP50__`,
    cta: "Bridge my reach gap",
  },
  // Day 42 — INSTAPOP50
  {
    subject: "50% OFF — still the most impactful move for your account",
    body: `Hey {{name}},

Six weeks in, and the 50% OFF on likes is still available.

Of all the things you can do to accelerate your Instagram growth, boosting your post engagement is still the highest-impact move — because it directly influences the algorithm's distribution decisions for every post you make after.

Make the move. The offer is waiting:

__COUPON_INSTAPOP50__`,
    cta: "Make the highest-impact move",
  },
  // Day 43 — INSTAPOP50
  {
    subject: "The 5-minute strategy that can keep a post trending for weeks",
    body: `Hey {{name}},

Boosting your likes takes about 5 minutes: choose your plan, apply the coupon, confirm.

The post then receives the engagement signal and starts getting distributed to new audiences by the algorithm.

That distribution can continue for days or weeks after the initial boost — because the algorithm keeps testing the post with new audiences as long as it keeps performing.

Five minutes. Weeks of potential reach.

50% OFF to get started:

__COUPON_INSTAPOP50__`,
    cta: "Start my 5-minute boost",
  },
  // Day 44 — INSTAPOP50
  {
    subject: "Still hesitating? Let me remove the last reason.",
    body: `Hey {{name}},

If the price was the hesitation, 50% OFF should solve it.

If the effort was the concern — it's about 5 minutes to set up.

If you weren't sure it would work — likes are the most direct engagement signal available on Instagram, and the algorithm responds to them consistently.

The last reason to wait is gone. The offer is here:

__COUPON_INSTAPOP50__`,
    cta: "Remove my hesitation",
  },
  // Day 45 — INSTAPOP50
  {
    subject: "45 days in. I still believe in your profile's potential.",
    body: `Hey {{name}},

Forty-five days of growth. You've built something real.

I keep sending because I know what a likes boost can do for an account at your stage. It's not a small thing — it's the signal that unlocks the next tier of reach.

The 50% OFF offer is still here. Your potential hasn't changed.

Take the step:

__COUPON_INSTAPOP50__`,
    cta: "Unlock my next tier",
  },
  // Day 46 — INSTAPOP50
  {
    subject: "The honest truth about Instagram growth in 2025",
    body: `Hey {{name}},

Organic-only growth on Instagram is slower than it's ever been.

The platform now heavily filters which content gets distributed, and engagement signals like likes are the primary filter. Without them, most posts reach less than 10% of your own followers.

That's not pessimism — it's what the data shows.

The fastest way to beat that filter is the same as it's always been: show the algorithm that people want to engage with your content.

50% OFF — beat the filter:

__COUPON_INSTAPOP50__`,
    cta: "Beat the algorithm filter",
  },
  // Day 47 — INSTAPOP50
  {
    subject: "The window to grow fast is narrowing. Don't miss it.",
    body: `Hey {{name}},

Instagram periodically tightens its organic reach — making it harder and harder to grow without active engagement signals.

The accounts that grow fastest are the ones that act during windows of opportunity, when a likes boost can still create a significant reach spike.

That window is still open. The 50% OFF is still available.

Don't let the window close on you:

__COUPON_INSTAPOP50__`,
    cta: "Act before the window closes",
  },
  // Day 48 — INSTAPOP50
  {
    subject: "You spent on followers. Now make them worth something.",
    body: `Hey {{name}},

The followers you invested in are on your profile right now.

To make them count — to turn them from a number into real reach — you need engagement signals to match.

A likes boost on your posts tells the algorithm: these followers are real, engaged, and your content deserves to reach more people like them.

50% OFF — make your followers count:

__COUPON_INSTAPOP50__`,
    cta: "Make my followers count",
  },
  // Day 49 — INSTAPOP50
  {
    subject: "I keep sending because I know you want this for your profile",
    body: `Hey {{name}},

You chose to invest in your Instagram growth. That decision doesn't expire.

The likes boost is the natural next step after followers. It's how you turn a growing follower count into actual reach and engagement that compounds over time.

The 50% OFF offer is still here. Your goal hasn't changed.

One step forward:

__COUPON_INSTAPOP50__`,
    cta: "Take one step forward",
  },
  // Day 50 — INSTAPOP50
  {
    subject: "50 emails. One simple boost still available at half price.",
    body: `Hey {{name}},

This is email fifty. I've been showing up in your inbox every day because I believe this boost will genuinely help your account.

The 50% OFF offer hasn't changed. The impact on your reach hasn't changed.

What has changed is that there are fewer emails left in this sequence.

Make the move while it's still here:

__COUPON_INSTAPOP50__`,
    cta: "Make the move now",
  },
  // Day 51 — INSTAPOP50
  {
    subject: "Posts with likes get pushed. Posts without don't. It's that simple.",
    body: `Hey {{name}},

No algorithm complexity. No nuance needed.

Instagram shows content that gets liked to more people. That's the core mechanic.

Everything else — hashtags, captions, posting times — matters less than the engagement signal.

You have the tool to create that signal. 50% OFF is still here:

__COUPON_INSTAPOP50__`,
    cta: "Create the engagement signal",
  },
  // Day 52 — INSTAPOP50
  {
    subject: "The offer is still here. Your profile still deserves more reach.",
    body: `Hey {{name}},

More than seven weeks in. The 50% OFF offer hasn't moved.

Your profile's potential hasn't moved either. Every post you make is still an opportunity to reach new people — if the engagement signal is strong enough.

This offer is the tool that creates that signal.

It's still here. Use it:

__COUPON_INSTAPOP50__`,
    cta: "Use it now",
  },
  // Day 53 — INSTAPOP50
  {
    subject: "I'm not giving up on your reach — and you shouldn't either",
    body: `Hey {{name}},

53 days and I'm still here. Not because I'm required to be, but because accounts that boost their likes consistently see real results.

Your profile is at the stage where a boost now compounds into meaningful reach over the next month.

50% OFF. The math still works. The offer still works:

__COUPON_INSTAPOP50__`,
    cta: "Compound my reach now",
  },
  // Day 54 — INSTAPOP50
  {
    subject: "Still 50% OFF — still the best move for your posts",
    body: `Hey {{name}},

54 days. Half price on likes. Still available.

If you've been waiting for the right moment, this is as right as it gets.

A likes boost on your next post can shift the algorithm's treatment of your account — more reach, more visibility, more organic followers.

Don't wait for day 60:

__COUPON_INSTAPOP50__`,
    cta: "Don't wait — boost now",
  },
  // Day 55 — INSTAPOP50
  {
    subject: "One post. One boost. One shot at trending in your niche.",
    body: `Hey {{name}},

Pick your best post — or your next one. Apply the likes boost. Watch what the algorithm does with it.

A single well-boosted post can generate enough momentum to push you into your niche's trending content. From there, organic follows and engagement start compounding.

One post is all it takes to start.

50% OFF — your one-post opportunity:

__COUPON_INSTAPOP50__`,
    cta: "Boost my one post",
  },
  // Day 56 — INSTAPOP50
  {
    subject: "Instagram won't push what doesn't signal engagement first",
    body: `Hey {{name}},

The algorithm is not generous by default. It needs proof of engagement before it distributes your content to new audiences.

Likes are that proof. Without them, the algorithm's default is to limit your reach.

You can override the default. 50% OFF is still available:

__COUPON_INSTAPOP50__`,
    cta: "Override the default",
  },
  // Day 57 — INSTAPOP50
  {
    subject: "3 emails left — and the 50% OFF closes with this sequence",
    body: `Hey {{name}},

This follow-up sequence has 3 emails remaining, including this one.

When it ends, the 50% OFF offer ends with it. I won't be sending another round of discounts.

If you've been putting this off, now is genuinely the time to act:

__COUPON_INSTAPOP50__`,
    cta: "Use the last 50% OFF",
  },
  // Day 58 — INSTAPOP50
  {
    subject: "Second-to-last email — 50% OFF closes very soon",
    body: `Hey {{name}},

One email after this and this sequence is over.

The 50% OFF on Instagram likes closes when the sequence does.

I've been direct with you for 58 days: this boost matters for your reach, and this is your best chance to get it at half price.

Don't let it close without using it:

__COUPON_INSTAPOP50__`,
    cta: "Use 50% OFF now",
  },
  // Day 59 — INSTAPOP50
  {
    subject: "Last time: 50% OFF ends after the next email",
    body: `Hey {{name}},

After tomorrow's email, this sequence closes and so does the 50% OFF offer.

59 days of consistent reach for this offer. One final day.

Your Instagram profile still has more potential than it's currently reaching. A likes boost is still the fastest way to unlock it.

Last chance before it closes:

__COUPON_INSTAPOP50__`,
    cta: "Use it before it's gone",
  },
  // Day 60 — INSTAPOP50
  {
    subject: "Final email. The sequence ends. The offer ends. The choice is yours.",
    body: `Hey {{name}},

This is the last email in this sequence.

For 60 days I've been sharing why a likes boost matters for your Instagram reach, and offering 50% OFF to make it easy.

The offer closes after this email.

If you've been on the fence, this is the moment to decide.

Your profile's potential doesn't expire — but this offer does:

__COUPON_INSTAPOP50__`,
    cta: "Make my final decision",
  },
];

// ─── UP6 — Views follow-up (60 days) ─────────────────────────────────────────

const UP6_TEMPLATES: UpsellTemplate[] = [
  // Day 1
  {
    subject: "Your likes are live — here's what takes your reach even further",
    body: `Hey {{name}},

Your likes boost is working — great move.

Now there's one more thing that can dramatically expand your reach on Instagram: video views.

Reels are Instagram's most heavily distributed content format right now. The platform actively pushes Reels to non-followers — but only when the view count signals that people are watching.

Without views, your Reels stay in your existing audience bubble.

With a views boost, they can reach thousands of new people who have never heard of you.

Here's how to make your Reels count:`,
    cta: "Boost my video views",
  },
  // Day 2
  {
    subject: "Reels are Instagram's most-pushed format — here's how to use that",
    body: `Hey {{name}},

Instagram has made no secret of it: Reels get more distribution than any other content type.

The platform actively promotes Reels to non-followers — but only for content that already shows strong view metrics.

If your Reels aren't getting pushed to new audiences, views are the signal the algorithm needs to start.

See your options here:`,
    cta: "Get more Reel views",
  },
  // Day 3
  {
    subject: "No views = Reels get buried. Here's the fix.",
    body: `Hey {{name}},

Instagram's Reels algorithm works differently from the main feed.

It evaluates view count, watch time, and rewatches before deciding whether to push a Reel to a broader audience. A Reel that doesn't hit the initial view threshold gets deprioritized almost immediately.

That's why Reels from the same creator can get wildly different results — it comes down to early momentum.

A views boost creates that momentum.

See the options:`,
    cta: "Create my Reel momentum",
  },
  // Day 4 — 25% OFF
  {
    subject: "25% OFF — boost your video views today",
    body: `Hey {{name}},

To help you take the next step, I've unlocked a 25% discount on Instagram video views for you.

Use this coupon at checkout:

__COUPON_25TODAY__

Your Reels have the potential to reach thousands of non-followers — but only when the algorithm sees enough early views to justify distribution.

A views boost creates the signal. 25% OFF makes it easy to start:`,
    cta: "Use my 25% views discount",
  },
  // Day 5 — 25% OFF
  {
    subject: "Your views discount is live — make your Reels count",
    body: `Hey {{name}},

A reminder that your 25% OFF coupon on video views is still active:

__COUPON_25TODAY__

Every Reel you post without a views boost is a Reel the algorithm evaluates and potentially deprioritizes — before most of your followers even see it.

A boost changes that evaluation. 25% OFF makes it the most accessible it's been:`,
    cta: "Apply 25% OFF to views",
  },
  // Day 6 — 25% OFF
  {
    subject: "More views = more reach from people who don't follow you yet",
    body: `Hey {{name}},

Here's how the Reels distribution model works:

When a Reel gets strong early views, Instagram tests it with slightly larger audiences. If those audiences keep watching, it tests wider again.

At each stage, the content reaches people who don't follow you. Those people can become followers, customers, or collaborators.

The cycle starts with views.

25% OFF to start the cycle:

__COUPON_25TODAY__`,
    cta: "Start the distribution cycle",
  },
  // Day 7 — 25% OFF
  {
    subject: "Your 25% coupon on views expires soon",
    body: `Hey {{name}},

A final reminder on the 25% discount: it's still available, but I'll be upgrading to a different offer after this.

__COUPON_25TODAY__

If you've been meaning to boost your Reels, this is the moment. Your video content is already being posted — all it needs is the early views signal to unlock wider distribution.

Use it now:`,
    cta: "Use 25% OFF before it expires",
  },
  // Day 8 — INSTAPOP50
  {
    subject: "50% OFF — push your Reels into the algorithm's spotlight",
    body: `Hey {{name}},

Since you haven't grabbed the views boost yet, I'm upgrading your discount.

Use this coupon at checkout:

__COUPON_INSTAPOP50__

That's 50% OFF — half the price to give your Reels the early view count that tells the algorithm: this content is worth distributing.

Without that signal, your Reels compete against millions of other videos and mostly reach only your existing followers.

With it, you break into new audiences automatically.

Grab the 50% offer:`,
    cta: "Use 50% OFF on views",
  },
  // Day 9 — INSTAPOP50
  {
    subject: "What 6,000 views does to a Reel in 24 hours",
    body: `Hey {{name}},

When a Reel hits a strong view count early, Instagram's algorithm does three things:

1. Extends its reach to followers of viewers
2. Places it in niche-based Reels feeds
3. Tests it for Explore placement

Each stage adds new viewers. Each new viewer who watches adds more momentum.

6,000 views in 24 hours creates a compounding chain the algorithm keeps amplifying.

50% OFF to start the chain:

__COUPON_INSTAPOP50__`,
    cta: "Start my chain reaction",
  },
  // Day 10 — INSTAPOP50
  {
    subject: "Your Reels are reaching less people than they should",
    body: `Hey {{name}},

You're posting Reels. But the reach is probably lower than you expected.

That's because Instagram gates Reel distribution behind view thresholds. Without crossing those thresholds, your content doesn't leave your existing audience.

The 50% OFF offer gives you the views to cross those thresholds:

__COUPON_INSTAPOP50__`,
    cta: "Cross the view threshold",
  },
  // Day 11 — INSTAPOP50
  {
    subject: "The accounts with the most reach all have high view counts",
    body: `Hey {{name}},

Look at the creators dominating Instagram right now.

Their Reels don't just get likes — they rack up massive view counts that keep compounding. The algorithm rewards high view counts with more distribution, which creates more views, which creates more distribution.

It's a cycle. The cycle starts with the first strong view count.

50% OFF — start the cycle:

__COUPON_INSTAPOP50__`,
    cta: "Start my view cycle",
  },
  // Day 12 — INSTAPOP50
  {
    subject: "Instagram shows Reels with views to non-followers automatically",
    body: `Hey {{name}},

This is the key difference between Reels and regular posts.

Reels are actively distributed to non-followers by Instagram's algorithm — but only when the view count signals that people are actually watching and staying.

Short watch time and low views = the algorithm pulls back distribution.
Strong view count = the algorithm pushes wider automatically.

50% OFF to trigger the automatic push:

__COUPON_INSTAPOP50__`,
    cta: "Trigger automatic reach",
  },
  // Day 13 — INSTAPOP50
  {
    subject: "Views aren't vanity — they're the engine of reach on Instagram",
    body: `Hey {{name}},

A lot of people think of views as a vanity metric. They're not.

Views are what Instagram's algorithm uses to decide whether your Reel deserves to reach more people. High views = more distribution. Low views = less distribution.

Every Reel you post without a views boost is a Reel that may never break out of your current audience.

50% OFF to change that for your next Reel:

__COUPON_INSTAPOP50__`,
    cta: "Change my reach story",
  },
  // Day 14 — INSTAPOP50
  {
    subject: "Two weeks of Reels without a boost. Here's what it's costing you.",
    body: `Hey {{name}},

Two weeks of Reels posted without a views boost means two weeks of content that only reached your existing followers.

Every one of those Reels had the potential to reach non-followers — new people who could have become followers, customers, or fans.

That audience is still out there. The 50% OFF offer is still here.

Don't miss week three:

__COUPON_INSTAPOP50__`,
    cta: "Don't miss week three",
  },
  // Day 15 — INSTAPOP50
  {
    subject: "Every Reel without views is a missed discovery opportunity",
    body: `Hey {{name}},

When someone discovers an account through Reels, they often explore the whole profile — follow, watch older videos, and become a long-term fan.

That discovery only happens if your Reel reaches non-followers. And that only happens when the view count signals it's worth distributing.

50% OFF — create the discovery opportunity:

__COUPON_INSTAPOP50__`,
    cta: "Create discovery opportunities",
  },
  // Day 16 — INSTAPOP50
  {
    subject: "Brands count views before they count followers",
    body: `Hey {{name}},

Before a brand reaches out for a collab, they check your Reels view counts.

A creator with 5,000 followers and 20,000 average views per Reel looks far more attractive than one with 15,000 followers and 500 average views.

Views are the currency that attracts partnerships.

50% OFF to build that currency:

__COUPON_INSTAPOP50__`,
    cta: "Build my views currency",
  },
  // Day 17 — INSTAPOP50
  {
    subject: "The difference between a viral Reel and an ignored one",
    body: `Hey {{name}},

Two Reels. Same content quality. Same creator. Same day.

One gets 5,000 views in the first 6 hours. The other gets 400.

The first one gets pushed wider by the algorithm. The second gets deprioritized.

The difference: the initial view spike. The first Reel had it because of a boost.

50% OFF to create that spike:

__COUPON_INSTAPOP50__`,
    cta: "Create my view spike",
  },
  // Day 18 — INSTAPOP50
  {
    subject: "Your Reels are only reaching your current followers",
    body: `Hey {{name}},

Without a views boost, Instagram's Reel distribution algorithm keeps your content inside your existing audience.

You could have 50,000 followers, and your Reels would still mostly reach them — not the millions of people outside your bubble.

A views boost signals to the algorithm: test this content with new audiences.

50% OFF to break out of your bubble:

__COUPON_INSTAPOP50__`,
    cta: "Break out of my bubble",
  },
  // Day 19 — INSTAPOP50
  {
    subject: "What if your next Reel reached 50,000 new people?",
    body: `Hey {{name}},

That's not an unrealistic number for a Reel that hits the algorithm's distribution triggers.

The Reels algorithm can cascade a single piece of content to massive new audiences when the early view signal is strong enough.

50,000 new viewers. A fraction of them follow you. That's real organic growth from one Reel.

50% OFF to aim for that number:

__COUPON_INSTAPOP50__`,
    cta: "Aim for 50,000 new viewers",
  },
  // Day 20 — INSTAPOP50
  {
    subject: "A high-view Reel keeps gaining reach for weeks after it's posted",
    body: `Hey {{name}},

Unlike regular posts, Reels don't expire after 48 hours.

A Reel with strong view counts can stay in distribution for weeks — continuously reaching new people as the algorithm keeps testing it with fresh audiences.

One boosted Reel can be your best-performing piece of content for a month.

50% OFF to create that long-tail reach:

__COUPON_INSTAPOP50__`,
    cta: "Create long-tail reach",
  },
  // Day 21 — INSTAPOP50
  {
    subject: "Three weeks of Reels still in your existing bubble. Let's fix that.",
    body: `Hey {{name}},

Three weeks of video content posted. Three weeks of that content reaching primarily your existing followers.

The potential audience for each of those Reels was much larger — if only the view count had signaled it was worth distributing.

You can fix that starting with your next Reel.

50% OFF — fix the distribution:

__COUPON_INSTAPOP50__`,
    cta: "Fix my Reel distribution",
  },
  // Day 22 — INSTAPOP50
  {
    subject: "Views signal quality to Instagram. Boost the signal.",
    body: `Hey {{name}},

Instagram's algorithm can't watch your Reels and judge the quality itself.

It infers quality from signals — and view count is the primary signal for Reels. High views tell the algorithm: people are choosing to watch this. It must be worth distributing.

Low views tell the algorithm the opposite.

Boost the signal with 50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Boost the quality signal",
  },
  // Day 23 — INSTAPOP50
  {
    subject: "One boosted Reel can pull thousands of new followers",
    body: `Hey {{name}},

Here's how the discovery chain works for Reels:

Views boost → algorithm distributes wider → non-followers see the Reel → they visit your profile → they follow.

Each step multiplies the impact of the initial boost. One well-boosted Reel can bring more new followers than months of organic posting alone.

50% OFF to start the chain:

__COUPON_INSTAPOP50__`,
    cta: "Start my discovery chain",
  },
  // Day 24 — INSTAPOP50
  {
    subject: "Other creators in your niche are boosting views. You're not.",
    body: `Hey {{name}},

Right now, creators in your niche are boosting their Reel view counts and breaking into new audiences.

Their content is reaching people who haven't discovered you yet.

The 50% OFF offer is still here. The gap doesn't have to keep widening:

__COUPON_INSTAPOP50__`,
    cta: "Close the gap now",
  },
  // Day 25 — INSTAPOP50
  {
    subject: "The fastest way to get discovered on Instagram right now",
    body: `Hey {{name}},

Discovery on Instagram in 2025 happens primarily through Reels.

The fastest path to discovery: post a Reel, boost its views, trigger the algorithm's cascade distribution.

New people see your content → some follow → they tell the algorithm you're worth watching → more distribution.

50% OFF to take the fastest path:

__COUPON_INSTAPOP50__`,
    cta: "Take the fastest path",
  },
  // Day 26 — INSTAPOP50
  {
    subject: "You already have the content. Now give it the reach it deserves.",
    body: `Hey {{name}},

You're creating Reels. That's the hard part — and you're already doing it.

The easy part is giving those Reels the view count signal they need to get distributed to new audiences.

You've done the work. Let the boost do the rest.

50% OFF to give your content its reach:

__COUPON_INSTAPOP50__`,
    cta: "Give my content its reach",
  },
  // Day 27 — INSTAPOP50
  {
    subject: "A Reel with low views tells the algorithm to stop showing it",
    body: `Hey {{name}},

Instagram's algorithm makes a real-time decision about every Reel you post.

If early view counts are low, it interprets that as a signal that the content isn't worth distributing. It pulls back reach. The Reel stays small.

If early view counts are strong, it tests the content with wider audiences. Distribution grows.

The early signal decides everything.

50% OFF to send the right signal:

__COUPON_INSTAPOP50__`,
    cta: "Send the right early signal",
  },
  // Day 28 — INSTAPOP50
  {
    subject: "Four weeks of low view counts. Let's end the cycle today.",
    body: `Hey {{name}},

Low views → limited reach → fewer new followers → fewer organic views → low views.

That's the cycle most accounts get stuck in.

Breaking it requires an external signal — a views boost that tells the algorithm your Reels deserve wider distribution.

Break the cycle now. 50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Break the views cycle",
  },
  // Day 29 — INSTAPOP50
  {
    subject: "Explore is full of high-view Reels. Yours could be there.",
    body: `Hey {{name}},

The Reels that appear on Explore all have one thing in common: they hit strong view thresholds early enough for the algorithm to start testing them with broader audiences.

Explore placement means potentially millions of non-followers seeing your content.

You're one boost away from being in that conversation.

50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Get Explore-level reach",
  },
  // Day 30 — INSTAPOP50
  {
    subject: "One month of Reels. Let's make month two different.",
    body: `Hey {{name}},

You've been posting Reels for a month. That's a real content library building up.

Month two can look completely different if you give your videos the view signal they need to break out of your current audience.

50% OFF — make month two the one where your Reels actually reach people:

__COUPON_INSTAPOP50__`,
    cta: "Make month two different",
  },
  // Day 31 — INSTAPOP50
  {
    subject: "Your Reels are good. The algorithm just isn't seeing them.",
    body: `Hey {{name}},

The quality of your content isn't the problem.

The algorithm distributes based on signals, not based on actual quality judgment. And the primary signal it's looking for in Reels is view count.

Without that signal, even great Reels stay invisible to new audiences.

50% OFF to make the algorithm see your content:

__COUPON_INSTAPOP50__`,
    cta: "Make the algorithm notice me",
  },
  // Day 32 — INSTAPOP50
  {
    subject: "50% OFF is still here. Your Reels still need the push.",
    body: `Hey {{name}},

Over a month in. The offer is still here. Your Reels still have unexploited reach potential.

Every Reel you post is a piece of content that could reach new audiences — with the right views signal.

50% OFF on video views — still the most direct way to get that signal:

__COUPON_INSTAPOP50__`,
    cta: "Get the views signal",
  },
  // Day 33 — INSTAPOP50
  {
    subject: "Views unlock reach. Reach builds followers. Followers build your brand.",
    body: `Hey {{name}},

The chain is simple: views → reach → followers → brand.

Views are the first link in the chain. Without them, the rest of the chain doesn't start.

50% OFF — build the first link:

__COUPON_INSTAPOP50__`,
    cta: "Build the first link",
  },
  // Day 34 — INSTAPOP50
  {
    subject: "I'm not giving up on your Reels. Don't give up either.",
    body: `Hey {{name}},

I keep showing up in your inbox because I know what views can do for an account at your stage.

Your Reels have potential. That potential just needs a signal to unlock.

The 50% OFF offer is still here. The path forward is clear:

__COUPON_INSTAPOP50__`,
    cta: "Unlock my Reel potential",
  },
  // Day 35 — INSTAPOP50
  {
    subject: "Every day without views is a day your Reels go undiscovered",
    body: `Hey {{name}},

Every Reel you post without a views boost is a missed discovery opportunity.

New people who could have found your profile, followed you, and become long-term fans — they never saw your content because the algorithm didn't push it to them.

That's the real cost of waiting.

50% OFF — stop the discovery leak:

__COUPON_INSTAPOP50__`,
    cta: "Stop the discovery leak",
  },
  // Day 36 — INSTAPOP50
  {
    subject: "The creators hitting 1M views didn't rely on organic alone",
    body: `Hey {{name}},

The creators you see racking up millions of Reel views aren't doing it through pure organic reach.

They're creating the early momentum that triggers the algorithm's cascade — and a views boost is one of the most direct ways to create that momentum.

50% OFF — join the creators who create their own momentum:

__COUPON_INSTAPOP50__`,
    cta: "Create my own momentum",
  },
  // Day 37 — INSTAPOP50
  {
    subject: "Here's what happens to your Reel after 10,000 views in 48h",
    body: `Hey {{name}},

When a Reel hits 10,000 views within 48 hours, Instagram's system flags it as trending content.

It gets placed in niche-based Reels feeds, tested on Explore, and shown to followers of accounts that watched it.

Each stage multiplies the audience. The original 10,000 views can turn into 100,000+ as the cascade runs.

50% OFF to trigger that cascade:

__COUPON_INSTAPOP50__`,
    cta: "Trigger the views cascade",
  },
  // Day 38 — INSTAPOP50
  {
    subject: "You're watching other Reels go viral. Yours could too.",
    body: `Hey {{name}},

Those Reels you're seeing blow up in your niche — the creators behind them aren't luckier or more talented.

They're creating the engagement signal that tells the algorithm their content is trending.

You can create the same signal. 50% OFF is still available:

__COUPON_INSTAPOP50__`,
    cta: "Create my trending signal",
  },
  // Day 39 — INSTAPOP50
  {
    subject: "Followers see consistency. Algorithm sees views. Both need you.",
    body: `Hey {{name}},

Your followers are growing — that's consistency. Keep posting and they'll keep building.

But the algorithm distributes based on views — and views are what bring in followers you don't have yet.

Both sides matter. The views side is the one that's still missing.

50% OFF to complete the picture:

__COUPON_INSTAPOP50__`,
    cta: "Complete both sides",
  },
  // Day 40 — INSTAPOP50
  {
    subject: "40 days. Still no video boost. This is what's holding you back.",
    body: `Hey {{name}},

Forty days of Reels. Forty days of content reaching primarily your existing followers.

The reach potential of those Reels was much higher. Every one of them could have reached new audiences if the view count had signaled it to the algorithm.

The 50% OFF offer is still here. There's no better time than right now:

__COUPON_INSTAPOP50__`,
    cta: "Unlock 40 days of missed reach",
  },
  // Day 41 — INSTAPOP50
  {
    subject: "Your Reels deserve the views your content is worth",
    body: `Hey {{name}},

If your Reels are good — and they are, because you chose to invest in your Instagram growth — they deserve to be seen by more people.

The algorithm doesn't know they're good unless the view count tells it.

Give your content the views it's worth.

50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Give my content what it's worth",
  },
  // Day 42 — INSTAPOP50
  {
    subject: "50% OFF — still the most impactful move for your video reach",
    body: `Hey {{name}},

Six weeks in. The offer is still here. The impact is still real.

Of everything you can do for your Instagram growth, boosting your Reel views remains the highest-impact move for expanding your reach beyond your current audience.

Make the move:

__COUPON_INSTAPOP50__`,
    cta: "Make the high-impact move",
  },
  // Day 43 — INSTAPOP50
  {
    subject: "The 5-minute strategy that can keep a Reel trending for weeks",
    body: `Hey {{name}},

Boosting your Reel views takes about 5 minutes: choose your plan, apply the coupon, confirm.

The Reel then receives the view signal and starts getting distributed to new audiences by the algorithm.

That distribution can continue for weeks — because the algorithm keeps testing the Reel with new audiences as long as it keeps performing.

Five minutes. Weeks of potential reach.

50% OFF to get started:

__COUPON_INSTAPOP50__`,
    cta: "Start my 5-minute boost",
  },
  // Day 44 — INSTAPOP50
  {
    subject: "Still hesitating? Let me remove the last reason.",
    body: `Hey {{name}},

If price was the hesitation — 50% OFF should handle it.

If effort was the concern — it's 5 minutes to set up.

If you weren't sure it would work — views are the most direct signal Instagram's Reels algorithm responds to.

There's no reason left to wait.

50% OFF:

__COUPON_INSTAPOP50__`,
    cta: "Remove my hesitation",
  },
  // Day 45 — INSTAPOP50
  {
    subject: "45 days in. Your Reels still have reach potential. Let's unlock it.",
    body: `Hey {{name}},

45 days and I'm still here because I know your Reels have more reach than they're currently getting.

The views boost is the unlock. The 50% OFF makes it easy.

Your content is worth being seen. Let's make sure it is:

__COUPON_INSTAPOP50__`,
    cta: "Unlock my Reel reach",
  },
  // Day 46 — INSTAPOP50
  {
    subject: "Instagram favors Reels with early momentum. You can create it.",
    body: `Hey {{name}},

The Reels algorithm rewards early momentum disproportionately.

A Reel that hits strong views in its first 24 hours gets more distribution than the same Reel that builds slowly over a week.

Early momentum is the key. A views boost creates it on demand.

50% OFF to create early momentum on your next Reel:

__COUPON_INSTAPOP50__`,
    cta: "Create early momentum",
  },
  // Day 47 — INSTAPOP50
  {
    subject: "The window to go viral with Reels is still open. Barely.",
    body: `Hey {{name}},

As more creators discover that views drive distribution, the competition for Reels reach increases.

The accounts that act now — while the boost is still accessible and the algorithm still responds strongly — are the ones that build compounding reach before the window tightens further.

50% OFF — act while the window is open:

__COUPON_INSTAPOP50__`,
    cta: "Act before the window closes",
  },
  // Day 48 — INSTAPOP50
  {
    subject: "You invested in growth. Now push your content to match.",
    body: `Hey {{name}},

You've invested in followers and likes. That's a real foundation.

The final piece is making sure your video content — the format Instagram pushes hardest — is also getting the reach it deserves.

Views complete the growth trifecta: followers, engagement, reach.

50% OFF to complete it:

__COUPON_INSTAPOP50__`,
    cta: "Complete my growth trifecta",
  },
  // Day 49 — INSTAPOP50
  {
    subject: "I keep sending because I believe in your content",
    body: `Hey {{name}},

49 days of emails. Not because I'm required to — because I genuinely believe your Reels have more potential than they're currently reaching.

The 50% OFF offer is still here. Your content is still worth being seen.

One step forward:

__COUPON_INSTAPOP50__`,
    cta: "Take one step forward",
  },
  // Day 50 — INSTAPOP50
  {
    subject: "50 emails. One video boost still available at 50% OFF.",
    body: `Hey {{name}},

Email fifty. The offer hasn't changed. The opportunity hasn't changed.

A views boost on your Reels is still the fastest way to break your content out of your current audience bubble and reach new people.

50% OFF — still here after 50 days:

__COUPON_INSTAPOP50__`,
    cta: "Use the 50-day offer",
  },
  // Day 51 — INSTAPOP50
  {
    subject: "Reels with views get pushed. Reels without don't. Choose.",
    body: `Hey {{name}},

There's no complexity here.

Reels that hit view thresholds get distributed to non-followers. Reels that don't stay in your existing audience.

You choose which category your Reels fall into.

50% OFF to make the right choice:

__COUPON_INSTAPOP50__`,
    cta: "Make the right choice",
  },
  // Day 52 — INSTAPOP50
  {
    subject: "The offer is still here. Your videos still deserve more.",
    body: `Hey {{name}},

Seven and a half weeks. The 50% OFF on video views hasn't moved.

Your Reels are still being posted. Each one is still an opportunity to reach new audiences — if the view signal is strong enough.

The offer is still here. Your opportunity is still real:

__COUPON_INSTAPOP50__`,
    cta: "Use my opportunity",
  },
  // Day 53 — INSTAPOP50
  {
    subject: "I'm not giving up on your reach — and you shouldn't either",
    body: `Hey {{name}},

53 days. Still sending. Still believing in your account's potential.

Your Reels content is building. The reach it deserves is one views boost away.

50% OFF — I'm not giving up on this offer, and you shouldn't give up on your reach:

__COUPON_INSTAPOP50__`,
    cta: "Claim my reach",
  },
  // Day 54 — INSTAPOP50
  {
    subject: "Still 50% OFF — still the best move for your Reels reach",
    body: `Hey {{name}},

54 days. Half price. Still available.

If there was ever a right time to boost your Reel views, this is as right as it gets.

50% OFF — the offer that's waited 54 days for you:

__COUPON_INSTAPOP50__`,
    cta: "Use the 54-day offer",
  },
  // Day 55 — INSTAPOP50
  {
    subject: "One Reel. One boost. One shot at going viral in your niche.",
    body: `Hey {{name}},

Pick your best Reel — or your next one. Apply the views boost. Watch what happens.

One well-boosted Reel can create enough momentum to push you into your niche's trending content.

One shot. 50% OFF to take it:

__COUPON_INSTAPOP50__`,
    cta: "Take my one shot",
  },
  // Day 56 — INSTAPOP50
  {
    subject: "The algorithm won't push what doesn't have early view momentum",
    body: `Hey {{name}},

Instagram's Reels algorithm is not generous by default.

It needs to see early view momentum before it commits to distributing a Reel to new audiences. Without that momentum, the default is to limit reach to existing followers.

You can override the default. 50% OFF is still available:

__COUPON_INSTAPOP50__`,
    cta: "Override the default reach",
  },
  // Day 57 — INSTAPOP50
  {
    subject: "3 emails left — the 50% OFF closes with this sequence",
    body: `Hey {{name}},

This follow-up sequence has 3 emails remaining.

When the sequence ends, the 50% OFF offer on video views ends with it. I won't be sending another round of discounts.

If you've been putting this off, now is genuinely the time:

__COUPON_INSTAPOP50__`,
    cta: "Use the last 50% OFF",
  },
  // Day 58 — INSTAPOP50
  {
    subject: "Second-to-last email — 50% OFF on views closes very soon",
    body: `Hey {{name}},

One email left after this one. The 50% OFF on Reel views closes when the sequence does.

58 days of consistent outreach. One more chance after this.

Your Reels still deserve to reach new people. The offer to make it happen is still here:

__COUPON_INSTAPOP50__`,
    cta: "Use 50% OFF before it closes",
  },
  // Day 59 — INSTAPOP50
  {
    subject: "Last time: 50% OFF on video views — after this, it's gone",
    body: `Hey {{name}},

After tomorrow's final email, this sequence closes and so does the 50% OFF offer on Reel views.

59 days of showing up. One final email remains.

Your content has potential. The offer to help it reach more people is still available — for the last time:

__COUPON_INSTAPOP50__`,
    cta: "Use it before it's gone",
  },
  // Day 60 — INSTAPOP50
  {
    subject: "Final email. Sequence ends. Offer ends. Your call.",
    body: `Hey {{name}},

This is the last email in this sequence.

For 60 days I've shared why Reel views matter for your Instagram reach, and kept the 50% OFF available.

After this email, the offer closes.

If you want your Reels to reach people beyond your existing followers, this is the moment.

Your call:

__COUPON_INSTAPOP50__`,
    cta: "Make my final decision",
  },
];

// ─── Coupon HTML block ────────────────────────────────────────────────────────

function buildCouponBlock(coupon: { code: string; pct: number }): string {
  return `
    <div style="background:linear-gradient(135deg,#1a0833,#2d1166);border:1px solid rgba(139,92,246,0.4);border-radius:12px;padding:20px 24px;text-align:center;margin:24px 0;">
      <p style="margin:0 0 6px;color:#a78bfa;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Exclusive offer</p>
      <p style="margin:0 0 12px;color:#fff;font-size:22px;font-weight:900;line-height:1.2;">${coupon.pct}% OFF</p>
      <p style="margin:0 0 14px;color:#e2e8f0;font-size:14px;">Use this code at checkout:</p>
      <div style="display:inline-block;background:rgba(139,92,246,0.2);border:2px dashed #8B5CF6;border-radius:8px;padding:10px 28px;font-family:monospace;font-size:22px;font-weight:900;color:#fff;letter-spacing:4px;">${coupon.code}</div>
    </div>`;
}

// ─── Email builder ────────────────────────────────────────────────────────────

function escapeHtml(v: string): string {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstName(email: string): string {
  return email.split("@")[0]?.split(".")[0] ?? "";
}

export function buildUpsellEmail(
  step: number,
  sequenceType: UpsellSequenceType,
  vars: { email: string; instagramUsername: string; leadId: string },
): { subject: string; htmlBody: string } {
  const templates = sequenceType === "up5" ? UP5_TEMPLATES : UP6_TEMPLATES;
  const template = templates[step - 1];
  if (!template) throw new Error(`No template for ${sequenceType} step ${step}`);

  const coupon = getCouponForStep(step);
  const name = escapeHtml(firstName(vars.email));
  const handle = escapeHtml(vars.instagramUsername.replace(/^@+/, ""));
  const displayName = name || `@${handle}`;

  const pageUrl =
    sequenceType === "up5"
      ? `https://follow-me.chat/v1/up5?utm_source=email&utm_medium=upsell_sequence&utm_campaign=up5&utm_term=step${step}&lid=${vars.leadId}`
      : `https://follow-me.chat/v1/up6?utm_source=email&utm_medium=upsell_sequence&utm_campaign=up6&utm_term=step${step}&lid=${vars.leadId}`;

  // Replace {{name}} in body, then build HTML paragraphs
  let bodyText = template.body.replace(/\{\{name\}\}/g, displayName);

  // Extract coupon placeholder if present and replace with actual coupon block
  const hasCouponPlaceholder =
    bodyText.includes("__COUPON_25TODAY__") || bodyText.includes("__COUPON_INSTAPOP50__");

  let couponHtml = "";
  if (hasCouponPlaceholder && coupon) {
    couponHtml = buildCouponBlock(coupon);
    bodyText = bodyText
      .replace(/__COUPON_25TODAY__/g, "")
      .replace(/__COUPON_INSTAPOP50__/g, "");
  }

  // Convert plain-text paragraphs to HTML
  const paragraphs = bodyText
    .split("\n\n")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (p === "") return "";
      // Check if this paragraph is where the coupon should go (it was replaced by empty string)
      return `<p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`;
    });

  // Insert coupon block after the paragraph that had the placeholder
  // Since we removed the placeholder, insert the coupon block after the last paragraph before the CTA
  const bodyHtml = paragraphs.join("\n") + (couponHtml ? `\n${couponHtml}` : "");

  const htmlBody = `
    <p style="margin:0 0 20px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hey, <strong>${displayName}</strong> 👋</p>
    ${bodyHtml}
    <p style="text-align:center;margin:28px 0;">
      <a href="${pageUrl}"
         style="background:linear-gradient(135deg,#8B5CF6,#EC4899,#F97316);color:#fff;text-decoration:none;padding:14px 32px;border-radius:50px;font-weight:700;font-size:15px;display:inline-block;">
        ${escapeHtml(template.cta)} →
      </a>
    </p>
    <p style="margin:0;color:#666;font-size:13px;line-height:1.6;">Got any questions? Just reply to this email — we're here to help.</p>
  `;

  return { subject: template.subject, htmlBody };
}

// ─── Send a single step ───────────────────────────────────────────────────────

async function sendNextUpsellStep(
  lead: UpsellLead,
  source: "scheduler" | "backfill",
): Promise<"sent" | "skipped" | "refunded" | "failed"> {
  const nextStep = lead.sequenceStep + 1;

  if (nextStep > 60) {
    return "skipped";
  }

  // Refund check: if the customer requested a refund (paid order now cancelled), unsubscribe
  const refunded = await hasRefundedMainOrderForEmail(lead.email);
  if (refunded) {
    await unsubscribeUpsellByEmail(lead.email);
    logger.info(
      { leadId: lead.id, email: lead.email, sequenceType: lead.sequenceType },
      "Upsell sequence: unsubscribed — refunded order detected",
    );
    return "refunded";
  }

  // Conversion check: if they already bought the upsell product, mark converted and stop
  const alreadyBought =
    lead.sequenceType === "up5"
      ? await hasPaidLikesOrderForEmail(lead.email)
      : await hasPaidViewsOrderForEmail(lead.email);

  if (alreadyBought) {
    await markUpsellConverted(lead.email, lead.sequenceType);
    logger.info(
      { leadId: lead.id, email: lead.email, sequenceType: lead.sequenceType },
      "Upsell sequence: skipped — customer already purchased",
    );
    return "skipped";
  }

  const { subject, htmlBody } = buildUpsellEmail(nextStep, lead.sequenceType, {
    email: lead.email,
    instagramUsername: lead.instagramUsername,
    leadId: lead.id,
  });

  const result = await sendCustomEmail(lead.email, subject, htmlBody, { orderId: lead.id });

  await updateUpsellSequenceStep(lead.id, nextStep);

  try {
    await appendEmailLog({
      orderId: lead.id,
      customerEmail: lead.email,
      subject,
      htmlBody,
      templateId: `upsell_${lead.sequenceType}_day_${nextStep}`,
      source: "auto",
      status: result.success ? "sent" : "failed",
      errorMessage: result.error,
    });
  } catch {
    // Non-critical — don't let a log failure abort the send
  }

  if (result.success) {
    logger.info(
      { leadId: lead.id, handle: lead.instagramUsername, sequenceType: lead.sequenceType, step: nextStep, source },
      "Upsell sequence email sent",
    );
    return "sent";
  } else {
    logger.warn(
      { leadId: lead.id, sequenceType: lead.sequenceType, step: nextStep, error: result.error },
      "Upsell sequence email failed",
    );
    return "failed";
  }
}

// ─── Scheduler ───────────────────────────────────────────────────────────────

/**
 * Advances all eligible upsell leads one step. Runs every 5 minutes.
 */
export async function runUpsellSequences(): Promise<void> {
  for (const seqType of ["up5", "up6"] as UpsellSequenceType[]) {
    try {
      const leads = await findUpsellLeadsEligibleForSequence(seqType);
      if (leads.length === 0) continue;

      logger.info({ sequenceType: seqType, count: leads.length }, "Upsell sequence: eligible leads found");

      for (const lead of leads) {
        await sendNextUpsellStep(lead, "scheduler");
      }

      logger.info({ sequenceType: seqType, count: leads.length }, "Upsell sequence pass complete");
    } catch (err) {
      logger.error({ err, sequenceType: seqType }, "Upsell sequence scheduler error");
    }
  }
}

// ─── Retroactive backfill ─────────────────────────────────────────────────────

/**
 * Retroactively creates upsell leads for customers who bought the main plan or
 * likes plan within the last `daysBack` days but don't yet have an upsell lead.
 *
 * - up5 backfill: main follower buyers → create up5 lead (if no likes order yet)
 * - up6 backfill: likes buyers → create up6 lead (if no views order yet)
 */
export async function runUpsellBackfill(
  daysBack = 30,
  delayMs = 200,
): Promise<{ up5: { total: number; created: number; skipped: number }; up6: { total: number; created: number; skipped: number } }> {
  logger.info({ daysBack }, "Upsell backfill: starting");

  const up5Result = { total: 0, created: 0, skipped: 0 };
  const up6Result = { total: 0, created: 0, skipped: 0 };

  // ── UP5: main followers buyers who haven't bought likes yet ───────────────
  try {
    const followerBuyers = await findPaidFollowerOrderEmailsInWindow(daysBack);
    up5Result.total = followerBuyers.length;

    for (const buyer of followerBuyers) {
      // Skip refunded customers
      const refunded = await hasRefundedMainOrderForEmail(buyer.email);
      if (refunded) {
        up5Result.skipped++;
        continue;
      }

      // Skip if they already bought likes (already converted)
      const alreadyBoughtLikes = await hasPaidLikesOrderForEmail(buyer.email);
      if (alreadyBoughtLikes) {
        up5Result.skipped++;
        continue;
      }

      await upsertUpsellLead(buyer.email, buyer.instagramUsername, "up5");
      up5Result.created++;

      if (delayMs > 0) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }
  } catch (err) {
    logger.error({ err }, "Upsell backfill: up5 error");
  }

  // ── UP6: likes buyers who haven't bought views yet ───────────────────────
  try {
    const likesBuyers = await findPaidLikesOrderEmailsInWindow(daysBack);
    up6Result.total = likesBuyers.length;

    for (const buyer of likesBuyers) {
      const refunded = await hasRefundedMainOrderForEmail(buyer.email);
      if (refunded) {
        up6Result.skipped++;
        continue;
      }

      const alreadyBoughtViews = await hasPaidViewsOrderForEmail(buyer.email);
      if (alreadyBoughtViews) {
        up6Result.skipped++;
        continue;
      }

      await upsertUpsellLead(buyer.email, buyer.instagramUsername, "up6");
      up6Result.created++;

      if (delayMs > 0) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }
  } catch (err) {
    logger.error({ err }, "Upsell backfill: up6 error");
  }

  logger.info({ up5: up5Result, up6: up6Result }, "Upsell backfill complete");
  return { up5: up5Result, up6: up6Result };
}

// Re-export for external use
export { upsertUpsellLead, markUpsellConverted };

// ─── Test helper ─────────────────────────────────────────────────────────────

/**
 * Sends a single upsell sequence email for QA/preview.
 * Does NOT touch the database — purely for testing.
 * Prefixes subject with "[TEST up5/up6 Day N]".
 */
export async function sendUpsellTestEmail(
  sequenceType: UpsellSequenceType,
  step: number,
  email: string,
  handle?: string,
): Promise<{ success: boolean; subject?: string; error?: string }> {
  const templates = sequenceType === "up5" ? UP5_TEMPLATES : UP6_TEMPLATES;
  if (step < 1 || step > templates.length) {
    return { success: false, error: `Invalid step ${step} for ${sequenceType}` };
  }
  const { subject, htmlBody } = buildUpsellEmail(step, sequenceType, {
    email,
    instagramUsername: handle ?? email.split("@")[0],
    leadId: "test",
  });
  const testSubject = `[TEST ${sequenceType} Day ${step}] ${subject}`;
  const result = await sendCustomEmail(email, testSubject, htmlBody, { orderId: "" });
  return { success: result.success, subject: testSubject, error: result.error };
}
