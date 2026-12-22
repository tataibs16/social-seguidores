import { useEffect, useRef, useState, useCallback } from "react";
import { track } from "./lib/tracking";
import { appendUtmsToUrl, getStoredUtms } from "./lib/utm-storage";
import { usePageTracking } from "./hooks/use-page-tracking";
import { useUtmLocation } from "./hooks/use-utm-location";
import { detectAndSetLang, t as tr } from "./lib/lang";

interface UserGeo {
  country: string;
  countryCode: string;
  flag: string;
}

function getFlagEmoji(code: string): string {
  try {
    const pts = [...code.toUpperCase()].map(c => 127397 + c.charCodeAt(0));
    return String.fromCodePoint(...pts);
  } catch { return "🌍"; }
}

function useUserGeo(): UserGeo {
  const [geo, setGeo] = useState<UserGeo>({ country: "your country", countryCode: "", flag: "🌍" });
  useEffect(() => {
    fetch("https://ipapi.co/json/")
      .then(r => r.json())
      .then(d => {
        const code = d.country_code || "";
        const country = d.country_name || "seu país";
        setGeo({ country, countryCode: code, flag: code ? getFlagEmoji(code) : "🌍" });
      })
      .catch(() => {});
  }, []);
  return geo;
}

export const plans = [
  { name: "Starter", followers: "1,000", bonus: "1,000", total: "2,000", oldPrice: "$28.90", price: "$14.90", wasPrice: "$7.90", couponSoldOut: true, couponLabel: undefined as string | undefined, features: ["100% real followers", "Instant delivery", "No password required", "100% safe & secure"], hidden: true, checkoutLink: "https://go.centerpag.com/PPU38CQB5DL", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E0", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Growth", followers: "3,000", bonus: "3,000", total: "6,000", oldPrice: "$59.90", price: "$29.90", wasPrice: "$14.90", couponSoldOut: true, couponLabel: undefined as string | undefined, features: ["100% real followers", "Instant delivery", "No password required", "100% safe & secure"], checkoutLink: "https://go.centerpag.com/PPU38CQB5DP", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E2", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Pro", followers: "5,000", bonus: "500", total: "10,000", oldPrice: "$79.90", price: "$39.90", wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "8 COUPONS LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], isComparison: true, checkoutLink: "https://go.centerpag.com/PPU38CQB5DQ", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E3", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Authority", followers: "10,000", bonus: "1,000", total: "20,000", oldPrice: "$139.90", price: "$69.90", wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "5 COUPONS LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], isPopular: true, checkoutLink: "https://go.centerpag.com/PPU38CQB5DR", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E5", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Influencer", followers: "20,000", bonus: "2,500", total: "40,000", oldPrice: "$239.90", price: "$119.90", wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "ONLY 3 COUPONS LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], checkoutLink: "https://go.centerpag.com/PPU38CQB383", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E6", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Scale", followers: "50,000", bonus: "5,000", total: "100,000", oldPrice: "$399.90", price: "$199.90", nichadoPrice: "$299.85" as string | undefined, nichadoOldPrice: "$599.85" as string | undefined, wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "ONLY 2 COUPONS LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], bestOffer: true, checkoutLink: "https://go.centerpag.com/PPU38CQB5DS", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E8", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Dominance", followers: "100,000", bonus: "15,000", total: "200,000", oldPrice: "$599.90", price: "$299.90", nichadoPrice: "$449.85" as string | undefined, nichadoOldPrice: "$899.85" as string | undefined, wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "LAST COUPON LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], checkoutLink: "https://go.centerpag.com/PPU38CQB5DT", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5EA", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "Ultimate", followers: "200,000", bonus: "25,000", total: "400,000", oldPrice: "$999.90", price: "$499.90", nichadoPrice: "$749.85" as string | undefined, nichadoOldPrice: "$1,499.85" as string | undefined, wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "LAST COUPON LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], checkoutLink: "https://go.centerpag.com/PPU38CQB5DU", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5EB", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
  { name: "DEFINITIVE", followers: "500,000", bonus: "50,000", total: "1,000,000", oldPrice: "$1,999.90", price: "$999.90", nichadoPrice: "$1,499.85" as string | undefined, nichadoOldPrice: "$2,999.85" as string | undefined, wasPrice: undefined as string | undefined, couponSoldOut: false, couponLabel: "LAST COUPON LEFT" as string | undefined, features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], hidden: false, nichadoHidden: undefined as boolean | undefined, checkoutLink: "https://go.centerpag.com/PPU38CQC361", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQC365", adjText: undefined as string | undefined, buttonText: undefined as string | undefined },
];

type Plan = typeof plans[0];

interface InstagramProfile {
  username: string;
  full_name: string;
  profile_pic_url: string;
  follower_count: number;
  following_count: number;
  media_count: number;
  biography: string;
  is_verified: boolean;
  is_private: boolean;
  external_url?: string;
}

interface UserCtx {
  type: "aleatorio" | "nichado";
  niche?: string;
  profile?: InstagramProfile | null;
}

type NicheMeta = {
  emoji: string;
  heroHook: string;
  heroSub: string;
  ctaLabel: string;
  benefits: Array<{ icon: string; title: string; desc: string }>;
};

const NICHE_METAS: Record<string, NicheMeta> = {
  Fashion: {
    emoji: "👗",
    heroHook: "Build a Fashion Audience That Engages and Buys From You",
    heroSub: "Fashion-obsessed followers will like, comment and want what you sell. Brands will notice you. Collabs will come. It all starts with the right audience.",
    ctaLabel: "🎯 Get My Fashion Audience",
    benefits: [
      { icon: "🔥", title: "3x More Engagement", desc: "Your fashion photos reach way more niche users on Explore" },
      { icon: "🤝", title: "Brands Come to You", desc: "With the right audience, brand collabs and partnerships arrive naturally" },
      { icon: "🛍️", title: "More Profile Sales", desc: "Qualified fashion followers convert — they want what you sell" },
      { icon: "📈", title: "Algorithm Works for You", desc: "Instagram rewards engagement — your niche will explode" },
    ],
  },
  Fitness: {
    emoji: "💪",
    heroHook: "Attract Fitness Followers Who Pay for Your Services",
    heroSub: "People who love fitness will follow, like and DM you asking for coaching, workouts and diet plans. Your authority in the niche will skyrocket.",
    ctaLabel: "💪 Get My Fitness Audience",
    benefits: [
      { icon: "👤", title: "Clients Sliding Into Your DMs", desc: "Engaged fitness followers arrive ready to hire you" },
      { icon: "🏆", title: "Niche Authority", desc: "More followers = more credibility as a coach or athlete" },
      { icon: "🤝", title: "Brand Sponsorships", desc: "Supplement and gym brands find you when you grow" },
      { icon: "📈", title: "Fitness Explore Reach", desc: "The algorithm delivers your content to those who care most" },
    ],
  },
  Food: {
    emoji: "🍕",
    heroHook: "Attract Food Lovers Who Book, Order and Recommend You",
    heroSub: "Food niche followers like every recipe, share your dishes and recommend your restaurant or channel. You become the go-to name in food.",
    ctaLabel: "🍕 Get My Foodie Audience",
    benefits: [
      { icon: "🍽️", title: "Always Fully Booked", desc: "Food followers visit, recommend and keep coming back" },
      { icon: "❤️", title: "Explosive Engagement", desc: "Food content engages hard — your niche will amplify that" },
      { icon: "🎥", title: "Chef Collabs", desc: "With a qualified audience, industry partnerships find you" },
      { icon: "📈", title: "Viral in Your Niche", desc: "The algorithm loves food content with real engagement" },
    ],
  },
  Business: {
    emoji: "💼",
    heroHook: "Build Business Authority and Attract High-Paying Clients",
    heroSub: "Professionals and entrepreneurs will follow your content, trust your expertise and hire your services. Your personal brand will be worth far more.",
    ctaLabel: "💼 Get My Business Audience",
    benefits: [
      { icon: "💰", title: "Premium Clients", desc: "Business niche followers have purchasing power and convert" },
      { icon: "🏆", title: "Market Authority", desc: "More qualified followers = more professional credibility" },
      { icon: "📣", title: "Speaking & Partnership Invites", desc: "Talks, podcasts and mentorship gigs come when you're a reference" },
      { icon: "📈", title: "Greater Organic Reach", desc: "Business content with real engagement dominates the feed" },
    ],
  },
  "Art & Design": {
    emoji: "🎨",
    heroHook: "Show Your Art to People Who Pay for It",
    heroSub: "Collectors, clients and art enthusiasts will discover your work. Commissions, artwork sales and collabs come with the right audience.",
    ctaLabel: "🎨 Get My Creative Audience",
    benefits: [
      { icon: "🖼️", title: "More Commissions", desc: "Art & design followers pay for creative work and services" },
      { icon: "🔥", title: "Viral on Art Explore", desc: "Your creations reach collectors and art enthusiasts" },
      { icon: "🤝", title: "Creative Partnerships", desc: "Brands and agencies find you when your audience is qualified" },
      { icon: "💰", title: "Real Monetization", desc: "An engaged audience turns your art into income" },
    ],
  },
  Music: {
    emoji: "🎵",
    heroHook: "Grow Your Music Audience and Live Off Your Music",
    heroSub: "Real fans will listen, share and buy tickets to your shows and releases. A real fanbase is the difference between being discovered and not.",
    ctaLabel: "🎵 Get My Fanbase",
    benefits: [
      { icon: "🎧", title: "Fans Who Listen and Share", desc: "Music followers spread your releases organically" },
      { icon: "🎤", title: "Sold-Out Shows and Events", desc: "A real audience fills your venues and buys tickets" },
      { icon: "🤝", title: "Artist Partnerships", desc: "Collabs and features come easier with an engaged audience" },
      { icon: "📈", title: "Grows Across Platforms", desc: "More Instagram followers drive more streams on Spotify" },
    ],
  },
};

const DEFAULT_NICHE_META: NicheMeta = {
  emoji: "🎯",
  heroHook: "Build a Niche Audience That Actually Engages With You",
  heroSub: "Qualified niche followers will like, comment and buy. Your engagement will triple and Instagram will show you to way more people.",
  ctaLabel: "🎯 Get My Niche Audience",
  benefits: [
    { icon: "🔥", title: "3x More Engagement", desc: "Niche followers interact far more with your content" },
    { icon: "💸", title: "Audience That Buys", desc: "People who follow your niche are ready to become clients or partners" },
    { icon: "📊", title: "More Explore Reach", desc: "With real engagement, Instagram shows you to more people" },
    { icon: "📈", title: "Snowball Growth", desc: "Niche followers attract even more followers from the same niche" },
  ],
};

function getNicheMeta(niche?: string): NicheMeta {
  if (!niche) return DEFAULT_NICHE_META;
  return NICHE_METAS[niche] ?? { ...DEFAULT_NICHE_META, emoji: "🎯", heroHook: `Build a ${niche} Audience That Really Engages`, heroSub: `${niche} lovers will like, comment and buy from you. Your niche engagement will skyrocket.`, ctaLabel: `🎯 Get My ${niche} Audience` };
}

async function fetchInstagramProfile(username: string): Promise<InstagramProfile | null> {
  try {
    const res = await fetch(`/api/instagram/profile?username=${encodeURIComponent(username)}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function ProfileAvatar({ username, picUrl }: { username: string; picUrl?: string }) {
  const [failed, setFailed] = useState(false);
  const initial = (username?.[0] ?? "S").toUpperCase();
  const proxied = picUrl ? `/api/instagram/image-proxy?url=${encodeURIComponent(picUrl)}` : "";
  if (proxied && !failed) {
    return (
      <img
        src={proxied}
        alt={username}
        className="modal__profile-pic"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className="modal__profile-pic modal__profile-pic--fallback">
      {initial}
    </div>
  );
}

function buildCheckoutUrl(baseUrl: string, username: string, name?: string, email?: string, preorderId?: string | null) {
  try {
    // Mescla UTMs persistidas (localStorage) + qualquer query atual da URL.
    // appendUtmsToUrl não sobrescreve params já presentes em baseUrl.
    const withUtms = appendUtmsToUrl(baseUrl);
    const url = new URL(withUtms);
    const params = new URLSearchParams(window.location.search);
    params.forEach((val, key) => {
      if (!url.searchParams.has(key)) url.searchParams.set(key, val);
    });
    url.searchParams.set("template", "9");
    if (username) url.searchParams.set("instagram_username", username);
    if (name)  url.searchParams.set("name", name);
    if (email) url.searchParams.set("email", email);
    // Pass our pre-order ID so Perfect Pay echoes it back in the webhook
    // as product.external_reference. The webhook then matches the payment
    // to THIS exact order (no email/plan/price guessing) — eliminates the
    // bug where a small purchase activated an old high-value pre-order.
    if (preorderId) url.searchParams.set("external_reference", preorderId);
    return url.toString();
  } catch {
    return baseUrl;
  }
}

function useRevealObserver() {
  useEffect(() => {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.setAttribute("data-revealed", "true");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    document.querySelectorAll(".reveal:not([data-revealed])").forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  });
}

function formatCount(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "k";
  return n?.toLocaleString("en-US") ?? "0";
}

function parseBRPrice(s: string): number {
  return parseFloat(s.replace("$", "").replace(",", "."));
}
function formatBRPrice(n: number): string {
  return `$${n.toFixed(2)}`;
}
function triplePrice(s: string): string {
  return formatBRPrice(parseBRPrice(s) * 1.5);
}

interface NicheTestimonial {
  name: string; username: string; avatar: string; badge: string;
  text: string; likes: string; comments: string; followers: string; date: string;
}
interface NichePageConfig {
  images: string[];
  testimonials: NicheTestimonial[];
  socialProofNames: string[];
  accentColor: string;
  galleryTitle: string;
  featuresLabel: string;
}

const UNS = (id: string) => `https://images.unsplash.com/photo-${id}?w=300&h=300&fit=crop&crop=entropy&auto=format`;

const NICHE_PAGE_CONFIGS: Record<string, NichePageConfig> = {
  "Fitness": {
    accentColor: "#22c55e",
    galleryTitle: "Top Fitness Profiles Blowing Up Worldwide",
    featuresLabel: "Followers Who Love Fitness",
    images: [
      UNS("1571019613454-1cb2f99b2d8b"), UNS("1534438327276-14e5300c3a48"),
      UNS("1517836357463-d25dfeac3438"), UNS("1549476464-37392f717541"),
      UNS("1576678927484-cc907957088c"), UNS("1526506118085-60ce8714f8c5"),
    ],
    socialProofNames: ["Diego Personal", "Camila Fitness", "Rafael Workout", "Fernanda Health", "Bruno Strong"],
    testimonials: [
      { name: "Diego Moraes", username: "@diego.personal", avatar: UNS("1571019613454-1cb2f99b2d8b"), badge: "Personal Trainer", text: "In 2 weeks I got 10k fitness followers. My coaching calendar FILLED UP. I have a waitlist now! I never thought it would work this fast. Highly recommend! 💪🔥", likes: "3.2k", comments: "567", followers: "+10,000 followers", date: "4 days ago" },
      { name: "Camila Rodrigues", username: "@camila.fit.life", avatar: UNS("1549476464-37392f717541"), badge: "Nutritionist", text: "I bought 5k fitness niche followers and in less than 24h they all arrived! My healthy eating content started going viral. Supplement brands reached out for collabs! 🥗✨", likes: "1.8k", comments: "312", followers: "+5,000 followers", date: "1 week ago" },
      { name: "Rafael Campos", username: "@rafael.malhado", avatar: UNS("1526506118085-60ce8714f8c5"), badge: "Athlete", text: "I wanted to grow my bodybuilding profile and in 48h I already had 20k engaged followers. Likes and comments exploded! A supplement store approached me for a sponsorship deal! 🏋️", likes: "2.9k", comments: "489", followers: "+20,000 followers", date: "2 days ago" },
    ],
  },
  "Fashion": {
    accentColor: "#EC4899",
    galleryTitle: "Top Fashion Influencers in the Spotlight",
    featuresLabel: "Followers Who Love Fashion",
    images: [
      UNS("1558618666-fcd25c85cd64"), UNS("1483985988355-763728e1935b"),
      UNS("1490481651871-ab68de25d43d"), UNS("1539109136881-3be0616acf4b"),
      UNS("1515886657613-9f3515b0c78f"), UNS("1503342217505-b0a15ec3261c"),
    ],
    socialProofNames: ["Bianca Style", "Amanda Fashion", "Leticia Looks", "Isabela Trend", "Mariana Chic"],
    testimonials: [
      { name: "Bianca Ferreira", username: "@bianca.style.official", avatar: UNS("1558618666-fcd25c85cd64"), badge: "Fashion Influencer", text: "I had 2k followers and was stuck for months. I bought 10k fashion niche followers and it EXPLODED. Got 3 brand collab proposals the same week! My profile has never engaged this much! 👗🔥", likes: "4.1k", comments: "892", followers: "+10,000 followers", date: "3 days ago" },
      { name: "Amanda Lopes", username: "@amanda.fashion", avatar: UNS("1539109136881-3be0616acf4b"), badge: "Stylist", text: "I've worked in fashion for years and never took off on Instagram. After 5k niche followers my outfit photos started appearing on Fashion Explore. Now I have 15k organic followers! ✨", likes: "2.3k", comments: "456", followers: "+5,000 followers", date: "6 days ago" },
      { name: "Leticia Nunes", username: "@leh.trends", avatar: UNS("1483985988355-763728e1935b"), badge: "Online Boutique", text: "I run an online clothing store and needed credibility. I bought 20k fashion niche followers and my sales tripled in 30 days! The followers are real and they actually buy! 🛍️💰", likes: "3.7k", comments: "623", followers: "+20,000 followers", date: "5 days ago" },
    ],
  },
  "Food": {
    accentColor: "#F97316",
    galleryTitle: "Top Chefs and Foodies on Instagram",
    featuresLabel: "Followers Who Love Food",
    images: [
      UNS("1565299624946-b28f40a0ae38"), UNS("1567620905732-2d1ec7ab7445"),
      UNS("1540189549336-e6e99c3679fe"), UNS("1546069901-ba9599a7e63c"),
      UNS("1565958011703-44f9829ba187"), UNS("1484723091739-30a097e8f929"),
    ],
    socialProofNames: ["Chef Bruno", "Tati Gourmet", "Lucas Foodie", "Carol Recipes", "Marcos Kitchen"],
    testimonials: [
      { name: "Bruno Santana", username: "@brunosantana.chef", avatar: UNS("1567620905732-2d1ec7ab7445"), badge: "Professional Chef", text: "I have a restaurant and wanted to grow on Instagram. I bought 10k food niche followers and my reservation table sold out! The followers actually visit the restaurant! 🍕🔥", likes: "3.8k", comments: "712", followers: "+10,000 followers", date: "4 days ago" },
      { name: "Tatiana Gomes", username: "@tati.recipes", avatar: UNS("1540189549336-e6e99c3679fe"), badge: "Food Blogger", text: "My recipe channel exploded after 5k niche followers! Food photos went viral on Explore and a kitchenware brand hired me as brand ambassador! 🍳✨", likes: "2.1k", comments: "389", followers: "+5,000 followers", date: "1 week ago" },
      { name: "Marcos Oliveira", username: "@marcosfoodie", avatar: UNS("1565299624946-b28f40a0ae38"), badge: "Foodie Influencer", text: "I'm passionate about food and wanted to make a living from it. After 20k niche followers, restaurants pay me to visit and post! The investment paid for itself in 2 weeks! 🍽️💰", likes: "4.5k", comments: "834", followers: "+20,000 followers", date: "2 days ago" },
    ],
  },
  "Business": {
    accentColor: "#6366f1",
    galleryTitle: "Top Entrepreneurs and Leaders in the Spotlight",
    featuresLabel: "Followers from the Business World",
    images: [
      UNS("1611532736597-de2d4265fba3"), UNS("1507679799987-c73779587ccf"),
      UNS("1454165804606-c3d57bc86b40"), UNS("1494790108377-be9c29b29330"),
      UNS("1600880292203-757bb62b4baf"), UNS("1553877522-43269d4ea984"),
    ],
    socialProofNames: ["Andre CEO", "Renata Entrepreneur", "Felipe Coach", "Daniela Mentor", "Roberto Investor"],
    testimonials: [
      { name: "Andre Souza", username: "@andre.ceo.digital", avatar: UNS("1507679799987-c73779587ccf"), badge: "CEO & Mentor", text: "I'm a business coach and needed online authority. I bought 10k business niche followers and in 2 weeks closed 3 premium mentorship contracts! Insane ROI! 💼🚀", likes: "2.9k", comments: "521", followers: "+10,000 followers", date: "5 days ago" },
      { name: "Renata Carvalho", username: "@renata.entrepreneur", avatar: UNS("1494790108377-be9c29b29330"), badge: "Business Owner", text: "I have an HR consulting firm and wanted to attract corporate clients. After 5k business niche followers, I received 12 quote requests in one week! Best marketing I've ever done! 📊✨", likes: "1.6k", comments: "287", followers: "+5,000 followers", date: "6 days ago" },
      { name: "Felipe Martins", username: "@felipe.investor", avatar: UNS("1553877522-43269d4ea984"), badge: "Investor", text: "I use Instagram to teach about investing. With 20k niche followers, my podcast downloads exploded and I landed a sponsorship from a brokerage! Best decision of the year! 📈💰", likes: "3.4k", comments: "612", followers: "+20,000 followers", date: "3 days ago" },
    ],
  },
  "Gaming": {
    accentColor: "#8B5CF6",
    galleryTitle: "Top Gamers and Streamers Trending Worldwide",
    featuresLabel: "Followers Who Love Gaming",
    images: [
      UNS("1542751371-adc38448a05e"), UNS("1500648767791-00dcc994a43e"),
      UNS("1560419015-7c427e8ae5ba"), UNS("1511512578047-dfb367046420"),
      UNS("1587202372775-e229f172b9d7"), UNS("1463453091185-61582044d556"),
    ],
    socialProofNames: ["GamerXxX", "StreamerPro", "ProPlayer99", "NightGamer", "EliteGaming"],
    testimonials: [
      { name: "Rodrigo 'RodZera' Lima", username: "@rodzera.gaming", avatar: UNS("1542751371-adc38448a05e"), badge: "Pro Gamer", text: "I stream Free Fire and bought 10k gaming niche followers. My livestreams exploded! Was invited to a national tournament and a headset brand sent me gear to review! 🎮🔥", likes: "5.2k", comments: "1.1k", followers: "+10,000 followers", date: "2 days ago" },
      { name: "Lucas 'LucasPlay' Alves", username: "@lucasplay", avatar: UNS("1500648767791-00dcc994a43e"), badge: "Streamer", text: "I stream Valorant and was struggling to grow. After 5k gaming followers, my streams are always packed! Channel monetized in 3 weeks. What a glow-up! 🎯✨", likes: "3.1k", comments: "678", followers: "+5,000 followers", date: "5 days ago" },
      { name: "Juliana 'JuGamer' Costa", username: "@jugamer.official", avatar: UNS("1560419015-7c427e8ae5ba"), badge: "Content Creator", text: "I'm a girl gamer and was growing super slowly. With 20k gaming niche followers, I received two gaming company sponsorship contracts! My dream became reality! 🎮💜", likes: "4.8k", comments: "956", followers: "+20,000 followers", date: "1 day ago" },
    ],
  },
  "Music": {
    accentColor: "#EC4899",
    galleryTitle: "Top Artists and Musicians on the Rise Worldwide",
    featuresLabel: "Fans and Music Lovers",
    images: [
      UNS("1544005313-94ddf0286df2"), UNS("1493225457124-a3eb161ffa5f"),
      UNS("1459749411175-04bf5292ceea"), UNS("1463453091185-61582044d556"),
      UNS("1598488035139-bdbb2231ce04"), UNS("1502685104226-ee32379fefbe"),
    ],
    socialProofNames: ["MC Talent", "DJ Studio", "Indie Artist", "New Band", "Singer Pro"],
    testimonials: [
      { name: "Thiago 'ThaFlow' Silva", username: "@thaflow.music", avatar: UNS("1544005313-94ddf0286df2"), badge: "MC & Rapper", text: "I dropped a single and needed exposure. Bought 10k music niche followers and the music video went viral on Instagram! Show bookings came through DMs. Now I'm fully booked! 🎵🔥", likes: "4.2k", comments: "891", followers: "+10,000 followers", date: "3 days ago" },
      { name: "Ana Clara Rocha", username: "@anaclara.vocal", avatar: UNS("1502685104226-ee32379fefbe"), badge: "Singer", text: "I do covers and wanted visibility. With 5k music niche followers, a recording studio reached out! Now I have a contract and I'm recording my EP! 🎤✨", likes: "2.4k", comments: "432", followers: "+5,000 followers", date: "1 week ago" },
      { name: "DJ Henrique Beats", username: "@henrique.dj.beats", avatar: UNS("1463453091185-61582044d556"), badge: "DJ & Producer", text: "I produce beats and needed recognition. With 20k music niche fans, my beats hit 100k streams! Now I produce for big artists. Best investment ever! 🎧💰", likes: "3.6k", comments: "745", followers: "+20,000 followers", date: "4 days ago" },
    ],
  },
  "Travel": {
    accentColor: "#06b6d4",
    galleryTitle: "Top Travelers and Travel Bloggers in the Spotlight",
    featuresLabel: "Followers Who Love Travel",
    images: [
      UNS("1488646953014-85cb44e25828"), UNS("1506929562872-bb421503ef21"),
      UNS("1503185912284-5271ff81b9a8"), UNS("1531366936337-7c912a4589a7"),
      UNS("1531123897727-8f129e1688ce"), UNS("1517841905240-472988babdf9"),
    ],
    socialProofNames: ["Travel Pro", "Backpacker Ana", "Explorer Pro", "Digital Nomad", "Travel Lover"],
    testimonials: [
      { name: "Priscila Wanderlust", username: "@priscila.travels", avatar: UNS("1488646953014-85cb44e25828"), badge: "Travel Blogger", text: "I visited 30 countries but couldn't monetize my Insta. With 10k travel niche followers, tourism agencies and hotels came to me for collabs! Now I travel for free in exchange for posts! ✈️🔥", likes: "3.9k", comments: "712", followers: "+10,000 followers", date: "2 days ago" },
      { name: "Gabriel Backpacker", username: "@gabriel.backpacker", avatar: UNS("1531123897727-8f129e1688ce"), badge: "Travel Nomad", text: "I'm a digital nomad who traveled with no audience. With 5k travel followers, I landed a partnership with a travel insurance and accommodation company! My lifestyle now funds itself! 🌍✨", likes: "2.2k", comments: "398", followers: "+5,000 followers", date: "5 days ago" },
      { name: "Camila Destinations", username: "@camila.destinations", avatar: UNS("1517841905240-472988babdf9"), badge: "Travel Influencer", text: "I work at a travel agency and needed online authority. After 20k travel niche followers, my tips went viral and the agency sold 300% more packages! 🏝️💰", likes: "4.7k", comments: "923", followers: "+20,000 followers", date: "6 days ago" },
    ],
  },
  "Pets": {
    accentColor: "#f59e0b",
    galleryTitle: "Top Pet Lovers and Vets in the Spotlight",
    featuresLabel: "Followers Who Love Pets",
    images: [
      UNS("1517841905240-472988babdf9"), UNS("1514888286974-6c03e2ca1dba"),
      UNS("1502823403499-6ccfcf4fb453"), UNS("1531123897727-8f129e1688ce"),
      UNS("1487412720507-e7ab37603c6f"), UNS("1583337130417-3346a1be7dee"),
    ],
    socialProofNames: ["Pet Mom", "Dr. Veterinarian", "Dog Lover", "Cat Person", "Pet Shop Pro"],
    testimonials: [
      { name: "Dr. Larissa Vets", username: "@dr.larissa.vet", avatar: UNS("1517841905240-472988babdf9"), badge: "Veterinarian", text: "I have a vet clinic and wanted to attract local pet owners. With 10k pet lover followers, my clinic filled up! New clients come every week through Instagram! 🐾🔥", likes: "3.1k", comments: "589", followers: "+10,000 followers", date: "3 days ago" },
      { name: "Maria & Fluffy", username: "@maria.and.fluffy", avatar: UNS("1514888286974-6c03e2ca1dba"), badge: "Pet Influencer", text: "My cat is adorable but wasn't growing. With 5k pet niche followers, Fluffy's photos went viral and a pet food brand reached out to make me brand ambassador! He has more fans than me! 🐱✨", likes: "4.4k", comments: "987", followers: "+5,000 followers", date: "1 week ago" },
      { name: "Neighborhood Pet Shop", username: "@petshop.neighborhood", avatar: UNS("1583337130417-3346a1be7dee"), badge: "Pet Shop", text: "I have a pet shop and didn't know how to market it. After 20k pet lover followers, my store became well-known in the city and sales tripled! Best investment ever! 🐶💰", likes: "2.8k", comments: "467", followers: "+20,000 followers", date: "4 days ago" },
    ],
  },
  "Photography": {
    accentColor: "#64748b",
    galleryTitle: "Award-Winning Photographers in the Spotlight",
    featuresLabel: "Followers Who Love Photography",
    images: [
      UNS("1516035069371-29a1b244cc32"), UNS("1502982720700-bfff97f2ecac"),
      UNS("1487412720507-e7ab37603c6f"), UNS("1438761681033-6461ffad8d80"),
      UNS("1438761681033-6461ffad8d80"), UNS("1599566150163-29194dcaad36"),
    ],
    socialProofNames: ["Pro Photographer", "Fine Art Photo", "Portrait Studio", "Landscape Pro", "Studio Click"],
    testimonials: [
      { name: "Pedro Clicks", username: "@pedro.photographer", avatar: UNS("1516035069371-29a1b244cc32"), badge: "Photographer", text: "I do photo shoots and my calendar was always empty. With 10k photography niche followers, I get 15+ shoot requests per week! 2-month waitlist! Clients keep coming! 📸🔥", likes: "2.7k", comments: "523", followers: "+10,000 followers", date: "5 days ago" },
      { name: "Victoria Portraits", username: "@victoria.portraits", avatar: UNS("1502982720700-bfff97f2ecac"), badge: "Photographer", text: "I photograph weddings and was struggling to close contracts. With 5k niche followers, I received 8 wedding contracts in a single month! Best investment of my career! 💍✨", likes: "1.9k", comments: "341", followers: "+5,000 followers", date: "6 days ago" },
      { name: "Studio Lens", username: "@studiolens", avatar: UNS("1438761681033-6461ffad8d80"), badge: "Studio", text: "We have a photo studio and needed visibility. With 20k photography niche followers, we became the go-to studio in town and revenue tripled in 60 days! 📷💰", likes: "3.3k", comments: "612", followers: "+20,000 followers", date: "2 days ago" },
    ],
  },
  "Wellness": {
    accentColor: "#10b981",
    galleryTitle: "Top Wellness and Health Experts in the Spotlight",
    featuresLabel: "Followers Who Love Wellness",
    images: [
      UNS("1545389336-cf090694435e"), UNS("1490645935967-10de6ba17061"),
      UNS("1505751172876-fa1923c5c528"), UNS("1516321318423-f06f85e504b3"),
      UNS("1607746882042-944635dfe10e"), UNS("1599946347371-68eb71b16afc"),
    ],
    socialProofNames: ["Yoga with Ana", "Meditation Pro", "Healthy Living", "Zen Therapist", "Weight Loss Coach"],
    testimonials: [
      { name: "Ana Paula Yoga", username: "@anapaula.yoga", avatar: UNS("1545389336-cf090694435e"), badge: "Yoga Teacher", text: "I teach yoga online and wanted more students. With 10k wellness followers, my online classes SOLD OUT! I opened a waitlist and made 5x more revenue this month! 🧘🔥", likes: "3.5k", comments: "634", followers: "+10,000 followers", date: "4 days ago" },
      { name: "Marcos Weight Loss", username: "@marcos.weightloss", avatar: UNS("1599946347371-68eb71b16afc"), badge: "Weight Loss Coach", text: "I help people lose weight and needed an audience. With 5k niche followers, my 90-day program sold 50 spots in 3 days! Best sales I've ever had! 💪✨", likes: "2.6k", comments: "489", followers: "+5,000 followers", date: "1 week ago" },
      { name: "Dr. Sofia Wellness", username: "@dr.sofia.wellness", avatar: UNS("1490645935967-10de6ba17061"), badge: "Psychologist", text: "I'm a psychologist wanting to see clients online. With 20k wellness niche followers, my appointment calendar filled up and I landed a partnership with a meditation app! 🌿💰", likes: "2.1k", comments: "378", followers: "+20,000 followers", date: "5 days ago" },
    ],
  },
  "Art & Design": {
    accentColor: "#a855f7",
    galleryTitle: "Top Artists and Designers in the Spotlight",
    featuresLabel: "Followers Who Love Art & Design",
    images: [
      UNS("1460661419201-fd4cecdf8a8b"), UNS("1578301978018-3005759f48f7"),
      UNS("1513364776144-60967b0f800f"), UNS("1541961017774-22349e4a1262"),
      UNS("1547891654-e66ed7ebb968"), UNS("1502481851512-e9e2529bfbf9"),
    ],
    socialProofNames: ["Digital Artist", "Design Pro", "Illustrator Pro", "Concept Art", "Creative Studio"],
    testimonials: [
      { name: "Leticia Art", username: "@leticia.digitalart", avatar: UNS("1460661419201-fd4cecdf8a8b"), badge: "Digital Artist", text: "I do digital art and was getting few commissions. With 10k art niche followers, my pieces went viral and I have a 3-month waitlist for commissions! I need to raise my prices! 🎨🔥", likes: "4.3k", comments: "867", followers: "+10,000 followers", date: "3 days ago" },
      { name: "Bruno Design", username: "@bruno.designer", avatar: UNS("1578301978018-3005759f48f7"), badge: "Graphic Designer", text: "I'm a freelance designer and wanted more clients. With 5k niche followers, I closed contracts with 4 companies in one week! Portfolio seen by those who actually hire! 💎✨", likes: "2.2k", comments: "389", followers: "+5,000 followers", date: "6 days ago" },
      { name: "Creative Studio", username: "@creativestudio", avatar: UNS("1541961017774-22349e4a1262"), badge: "Creative Agency", text: "We have a design agency looking for premium clients. With 20k art & design niche followers, we became an industry reference and landed contracts 5x larger! 🖌️💰", likes: "3.1k", comments: "567", followers: "+20,000 followers", date: "4 days ago" },
    ],
  },
  "Technology": {
    accentColor: "#3b82f6",
    galleryTitle: "Top Tech Leaders and Devs in the Spotlight",
    featuresLabel: "Followers Who Love Technology",
    images: [
      UNS("1498050108023-c5249f4df085"), UNS("1518770660439-4636190af475"),
      UNS("1573496359142-b8d87734a5a2"), UNS("1461749280684-dccba630e2f6"),
      UNS("1500648767791-00dcc994a43e"), UNS("1494790108377-be9c29b29330"),
    ],
    socialProofNames: ["Senior Dev", "Tech Startup", "Programmer Pro", "Tech Lead", "Code & Coffee"],
    testimonials: [
      { name: "Lucas Dev", username: "@lucasdev.fullstack", avatar: UNS("1498050108023-c5249f4df085"), badge: "Developer", text: "I post programming content but wasn't growing. With 10k tech niche followers, I received 3 job offers and an invitation to run an online course! My career completely changed! 💻🔥", likes: "3.8k", comments: "712", followers: "+10,000 followers", date: "2 days ago" },
      { name: "Tech Startup Global", username: "@techstartup.global", avatar: UNS("1461749280684-dccba630e2f6"), badge: "Startup", text: "We have a tech startup and needed visibility. With 5k niche followers, we attracted 2 angel investors! The pitch didn't even need to go far — they came to us! 🚀✨", likes: "2.4k", comments: "456", followers: "+5,000 followers", date: "5 days ago" },
      { name: "Ana Coder", username: "@ana.codelife", avatar: UNS("1518770660439-4636190af475"), badge: "Tech Content Creator", text: "I teach programming and wanted to scale. With 20k technology niche followers, my online course sold 200 spots in 48h! Had to open a new class! 👩‍💻💰", likes: "4.1k", comments: "823", followers: "+20,000 followers", date: "3 days ago" },
    ],
  },
};

const DEFAULT_NICHE_PAGE: NichePageConfig = {
  accentColor: "#EC4899",
  galleryTitle: "Top Profiles in Your Niche Right Now",
  featuresLabel: "Qualified Niche Followers",
  images: [
    UNS("1522202176988-66273c2fd55f"), UNS("1556742049-0cfed4f6a45d"),
    UNS("1517245386807-bb43f82c33c4"), UNS("1531545514256-b1400bc00f31"),
    UNS("1542744173-8e7e53415bb0"), UNS("1497366216548-37526070297c"),
  ],
  socialProofNames: ["Happy Customer", "Real User", "Real Follower", "VIP Client", "Buyer Pro"],
  testimonials: [
    { name: "Marcos Oliveira", username: "@marcos.digital", avatar: UNS("1507679799987-c73779587ccf"), badge: "Entrepreneur", text: "I bought 10k niche followers and the result was incredible! Engagement exploded, brands contacted me and my revenue tripled in 30 days! Highly recommend! 🚀🔥", likes: "2.8k", comments: "523", followers: "+10,000 followers", date: "3 days ago" },
    { name: "Juliana Freitas", username: "@ju.freitas.official", avatar: UNS("1494790108377-be9c29b29330"), badge: "Content Creator", text: "I didn't believe it would work, but it did! In 24h I received all the followers and Instagram Explore started recommending me to way more people! ✨", likes: "1.9k", comments: "367", followers: "+5,000 followers", date: "1 week ago" },
    { name: "Roberto Santos", username: "@roberto.santos", avatar: UNS("1553877522-43269d4ea984"), badge: "Business Owner", text: "Investment that paid for itself fast! With more niche followers, my business gained credibility and clients started trusting me more. Worth every cent! 💰", likes: "3.2k", comments: "612", followers: "+20,000 followers", date: "4 days ago" },
  ],
};

function getNichePageConfig(niche?: string): NichePageConfig {
  if (!niche) return DEFAULT_NICHE_PAGE;
  return NICHE_PAGE_CONFIGS[niche] ?? { ...DEFAULT_NICHE_PAGE, featuresLabel: `${niche} Followers` };
}

// ===== NICHE ROI DATA =====
interface NicheROI {
  action: string;
  value: string;
  period: string;
  example: string;
  metaAdsCost: string;
}
const NICHE_ROI_DATA: Record<string, NicheROI> = {
  "Fitness":      { action: "1 personal training contract", value: "$600", period: "month", example: "Fully booked in 2 weeks", metaAdsCost: "$280+" },
  "Fashion":      { action: "1 fashion brand collab", value: "$240", period: "collab", example: "3 collabs/month = $720", metaAdsCost: "$320+" },
  "Food":         { action: "Full restaurant reservations", value: "$600+", period: "week", example: "Waitlist in 30 days", metaAdsCost: "$300+" },
  "Business":     { action: "1 mentorship contract", value: "$500", period: "client", example: "3 clients/month = $1,500", metaAdsCost: "$400+" },
  "Gaming":       { action: "Hardware/game sponsorship", value: "$300", period: "month", example: "Channel monetized in 30 days", metaAdsCost: "$240+" },
  "Music":        { action: "Shows and music collabs", value: "$200", period: "month", example: "Fully booked show calendar", metaAdsCost: "$260+" },
  "Travel":       { action: "Agency/hotel partnership", value: "$400", period: "month", example: "Sponsored travel trips", metaAdsCost: "$360+" },
  "Pets":         { action: "Pet brand ambassador", value: "$180", period: "month", example: "Free products + fee", metaAdsCost: "$220+" },
  "Photography":  { action: "Closed photo shoot bookings", value: "$1,000", period: "month", example: "Fully booked in 2 weeks", metaAdsCost: "$300+" },
  "Wellness":     { action: "Online course or consulting", value: "$600", period: "launch", example: "50 students per cohort = $600", metaAdsCost: "$320+" },
  "Art & Design": { action: "Commissions and creative projects", value: "$800", period: "month", example: "3-month waitlist for commissions", metaAdsCost: "$280+" },
  "Technology":   { action: "Online courses and freelancing", value: "$1,000", period: "month", example: "3 job offers/week", metaAdsCost: "$340+" },
};
const DEFAULT_ROI: NicheROI = {
  action: "content monetization", value: "$400+", period: "month",
  example: "Collabs, sponsorships and direct sales", metaAdsCost: "$300+",
};

function getNicheROI(niche?: string): NicheROI {
  if (!niche) return DEFAULT_ROI;
  return NICHE_ROI_DATA[niche] ?? { ...DEFAULT_ROI, action: `${niche} monetization` };
}

// ===== PLAN ACTIVITY: stable per-session "last purchased X min ago" =====
function useLastPurchased(planIndex: number) {
  const [minutesAgo, setMinutesAgo] = useState(() => {
    const stored = sessionStorage.getItem(`vy_lastpurchased_${planIndex}`);
    if (stored) return parseInt(stored, 10);
    // Initial: random 1-12 min so each plan card looks different on first load
    const initial = Math.floor(Math.random() * 12) + 1;
    sessionStorage.setItem(`vy_lastpurchased_${planIndex}`, String(initial));
    return initial;
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setMinutesAgo((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          // Hit 0 -> simulate "someone just bought again", reset between 8-12 min
          const reset = Math.floor(Math.random() * 5) + 8;
          sessionStorage.setItem(`vy_lastpurchased_${planIndex}`, String(reset));
          return reset;
        }
        sessionStorage.setItem(`vy_lastpurchased_${planIndex}`, String(next));
        return next;
      });
    }, 30000); // every 30s the counter ticks down by 1

    return () => clearInterval(interval);
  }, [planIndex]);

  return minutesAgo;
}

function parsePlanFollowers(str: string): number {
  if (!str) return 0;
  // Strip any thousands separators (`.` BR, `,` US) and non-digits
  return parseInt(String(str).replace(/[^\d]/g, ""), 10) || 0;
}

// ===== COUNTDOWN =====
const OFERTA_KEY = "ofertaStart";
function getOrSetOfertaStart(): number {
  const stored = sessionStorage.getItem(OFERTA_KEY);
  if (stored) return parseInt(stored, 10);
  const now = Date.now();
  sessionStorage.setItem(OFERTA_KEY, String(now));
  return now;
}

// ===== SOCIAL PROOF TOASTS =====
const SOCIAL_PROOFS = [
  { name: "Lucas Oliveira",   city: "Miami",           pkg: "Pro",           qty: "5,000"   },
  { name: "Mariana Santos",   city: "New York",        pkg: "Authority",     qty: "10,000"  },
  { name: "Rafael Costa",     city: "London",          pkg: "Starter",       qty: "1,500"   },
  { name: "Camila Ferreira",  city: "Los Angeles",     pkg: "Influencer",    qty: "20,000"  },
  { name: "Thiago Lima",      city: "Toronto",         pkg: "Scale",         qty: "30,000"  },
  { name: "Beatriz Alves",    city: "Chicago",         pkg: "Growth",        qty: "3,500"   },
  { name: "Gustavo Souza",    city: "Sydney",          pkg: "Dominance",     qty: "50,000"  },
  { name: "Fernanda Rocha",   city: "Dubai",           pkg: "Authority",     qty: "10,000"  },
  { name: "Pedro Ribeiro",    city: "Paris",           pkg: "Ultimate",      qty: "100,000" },
  { name: "Juliana Martins",  city: "Houston",         pkg: "Pro",           qty: "5,000"   },
  { name: "Andre Gomes",      city: "Mexico City",     pkg: "Starter",       qty: "1,500"   },
  { name: "Isabela Nunes",    city: "Madrid",          pkg: "Influencer",    qty: "20,000"  },
  { name: "Diego Carvalho",   city: "Amsterdam",       pkg: "Dominance",     qty: "50,000"  },
  { name: "Larissa Pinto",    city: "Lisbon",          pkg: "Authority",     qty: "10,000"  },
];

function SocialProofToast({ ctx }: { ctx?: UserCtx | null }) {
  const [toast, setToast] = useState<typeof SOCIAL_PROOFS[0] | null>(null);
  const [visible, setVisible] = useState(false);
  const userCityRef = useRef<string | null>(null);
  const shownRef = useRef(0);

  useEffect(() => {
    fetch("https://ipapi.co/json/")
      .then(r => r.json())
      .then((d: { city?: string }) => { if (d.city) userCityRef.current = d.city; })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const MAX_TOASTS = 4;
    const show = () => {
      if (shownRef.current >= MAX_TOASTS) return;
      const idx = shownRef.current % SOCIAL_PROOFS.length;
      let pick = { ...SOCIAL_PROOFS[idx] };

      // Use niche-specific name if in nichado mode
      if (ctx?.type === "nichado" && ctx.niche) {
        const pageConfig = getNichePageConfig(ctx.niche);
        const nameIdx = shownRef.current % pageConfig.socialProofNames.length;
        pick = { ...pick, name: pageConfig.socialProofNames[nameIdx] };
      }

      // Always show user's actual city from 2nd notification onwards
      if (userCityRef.current && shownRef.current >= 1) {
        pick = { ...pick, city: userCityRef.current };
      }

      shownRef.current++;
      setToast(pick);
      setVisible(true);
      setTimeout(() => setVisible(false), 5500);
      setTimeout(() => setToast(null), 6200);
    };

    const timers: ReturnType<typeof setTimeout>[] = [];
    // First toast at 5s, then random 25-40s gaps between each, max 4 total
    let acc = 5000;
    timers.push(setTimeout(show, acc));
    for (let i = 1; i < MAX_TOASTS; i++) {
      acc += 25000 + Math.random() * 15000;
      timers.push(setTimeout(show, acc));
    }
    return () => timers.forEach(clearTimeout);
  }, []);

  if (!toast) return null;
  return (
    <div className={`social-toast${visible ? " visible" : ""}`}>
      <div className="social-toast__dot" />
      <div className="social-toast__avatar">{toast.name[0]}</div>
      <div className="social-toast__info">
        <strong className="social-toast__name">{toast.name}</strong>
        <span className="social-toast__city">📍 {toast.city} — just purchased</span>
        <span className="social-toast__pkg">{toast.qty} followers · {toast.pkg} Plan</span>
      </div>
      <div className="social-toast__time">🟢 live</div>
    </div>
  );
}

// ===== INTRO QUIZ =====
const QUIZ_KEY = "socialSegQuizDone";

const NICHES = [
  { icon: "👗", label: "Fashion" },
  { icon: "💪", label: "Fitness" },
  { icon: "🍕", label: "Food" },
  { icon: "💼", label: "Business" },
  { icon: "🎨", label: "Art & Design" },
  { icon: "🎵", label: "Music" },
  { icon: "✈️", label: "Travel" },
  { icon: "🐾", label: "Pets" },
  { icon: "📸", label: "Photography" },
  { icon: "💆", label: "Wellness" },
  { icon: "🎮", label: "Gaming" },
  { icon: "📱", label: "Technology" },
];

const IG_POSTS = [
  { img: "https://picsum.photos/seed/igp1/200/200", likes: "2.1k" },
  { img: "https://picsum.photos/seed/igp2/200/200", likes: "1.8k" },
  { img: "https://picsum.photos/seed/igp3/200/200", likes: "3.4k" },
  { img: "https://picsum.photos/seed/igp4/200/200", likes: "956" },
  { img: "https://picsum.photos/seed/igp5/200/200", likes: "2.7k" },
  { img: "https://picsum.photos/seed/igp6/200/200", likes: "1.2k" },
  { img: "https://picsum.photos/seed/igp7/200/200", likes: "4.1k" },
  { img: "https://picsum.photos/seed/igp8/200/200", likes: "890" },
  { img: "https://picsum.photos/seed/igp9/200/200", likes: "1.5k" },
];
const IG_STORIES = ["✈️ Viagem", "🍕 Food", "💪 Gym", "📸 Fotos", "🎉 Vida"];

function IntroQuiz({ onDone, initialStep, initialSelectedCard, hideBack, geo }: { onDone: (ctx: UserCtx) => void; initialStep?: 1 | 2; initialSelectedCard?: "aleatorio" | "nichado" | null; hideBack?: boolean; geo: UserGeo }) {
  const [, setQuizLocation] = useUtmLocation();
  const [quizStep, setQuizStep] = useState<1 | 2 | 3>(initialStep ?? 1);
  // When mounted directly at Step 2 from /real or /niche, "Back" should go to /
  // instead of letting the user pick a different type within the wrong URL.
  const cameFromForcedRoute = !!initialSelectedCard;
  const [counter, setCounter] = useState(1243);
  const [counterPeak, setCounterPeak] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [selectedNiche, setSelectedNiche] = useState<string | null>(null);
  const [customNiche, setCustomNiche] = useState("");
  const [selectedCard, setSelectedCard] = useState<"aleatorio" | "nichado" | null>(initialSelectedCard ?? null);
  const [likesPulse, setLikesPulse] = useState(false);
  const [atHandle, setAtHandle] = useState("");
  const [atLoading, setAtLoading] = useState(false);
  const [atError, setAtError] = useState("");
  const [igProfile, setIgProfile] = useState<InstagramProfile | null>(null);
  const [pendingProfile, setPendingProfile] = useState<InstagramProfile | null>(null);
  const atInputRef = useRef<HTMLInputElement>(null);

  // Focus the @ input when entering Step 2 (a11y: keyboard/SR users land on the input)
  useEffect(() => {
    if (quizStep !== 2) return;
    const t = setTimeout(() => atInputRef.current?.focus(), 100);
    return () => clearTimeout(t);
  }, [quizStep]);

  // Tracking: emit step view events as the quiz progresses
  useEffect(() => {
    if (quizStep === 1) {
      track("quiz_step1_viewed");
    } else if (quizStep === 2) {
      track("quiz_step2_viewed", { type: selectedCard ?? null });
    } else if (quizStep === 3) {
      track("quiz_step3_viewed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizStep]);

  useEffect(() => {
    const BASE = 1243;
    const MAX = 21243;
    const DURATION = 6000;
    const FPS = 30;
    const increment = (MAX - BASE) / (DURATION / (1000 / FPS));
    let curr = BASE;
    let pausing = false;

    const iv = setInterval(() => {
      if (pausing) return;
      curr += increment;
      if (curr >= MAX) {
        curr = MAX;
        setCounter(MAX);
        setCounterPeak(true);
        setLikesPulse(true);
        pausing = true;
        setTimeout(() => { setLikesPulse(false); }, 800);
        setTimeout(() => {
          setCounterPeak(false);
          curr = BASE;
          setCounter(BASE);
          pausing = false;
        }, 2000);
        return;
      }
      setCounter(Math.floor(curr));
    }, 1000 / FPS);

    return () => clearInterval(iv);
  }, []);

  const finish = (type: "aleatorio" | "nichado", niche?: string, profile?: InstagramProfile | null) => {
    setHiding(true);
    sessionStorage.setItem(QUIZ_KEY, type);
    if (niche) sessionStorage.setItem("selectedNiche", niche);
    if (profile) sessionStorage.setItem("igProfile", JSON.stringify(profile));
    setTimeout(() => onDone({ type, niche, profile }), 420);
  };

  const handleFetchProfile = async () => {
    const trimmed = atHandle.trim().replace(/^@/, "");
    if (!trimmed) { setAtError("⚠️ Enter your Instagram @ to continue"); return; }
    setAtLoading(true);
    setAtError("");
    const data = await fetchInstagramProfile(trimmed);
    setAtLoading(false);
    if (data) {
      setPendingProfile(data);
    } else {
      // Profile not found / private / API error — não trava o user, mostra fallback
      track("quiz_step2_skipped", {
        type: selectedCard,
        reason: "profile_not_found",
      });
      setAtError(`@${trimmed} not found. Try a different username or continue without a preview.`);
    }
  };

  // "Skip" / "Continue without preview" = sair de TODA a personalização e ir pros plans.
  // Para nichado, niche default = "Geral" (mesma fallback de confirmNiche), sem profile.
  const skipPersonalization = () => {
    const type = selectedCard ?? "aleatorio";
    track("quiz_step2_skipped", { type, reason: "user_skipped" });
    if (type === "nichado") {
      finish("nichado", "Geral", null);
    } else {
      finish("aleatorio", undefined, null);
    }
  };

  const confirmNiche = () => {
    const niche = selectedNiche || customNiche.trim() || "Geral";
    track("niche_selected", { niche });
    finish("nichado", niche, igProfile);
  };

  const confirmProfile = () => {
    if (!pendingProfile) return;
    setIgProfile(pendingProfile);
    setPendingProfile(null);
    track("quiz_step2_completed", { type: selectedCard, username_provided: true, profile_found: true });
    if (selectedCard === "nichado") {
      setQuizStep(3);
    } else {
      finish("aleatorio", undefined, pendingProfile);
    }
  };

  return (
    <div className={`intro-quiz${hiding ? " hiding" : ""}`}>
      <div className="intro-quiz__bg">
        <div className="intro-quiz__orb intro-quiz__orb--1" />
        <div className="intro-quiz__orb intro-quiz__orb--2" />
        <div className="intro-quiz__orb intro-quiz__orb--3" />
      </div>

      {pendingProfile && (
        <div style={{ position: "fixed", inset: 0, zIndex: 999, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.65)", backdropFilter: "blur(4px)" }} onClick={() => setPendingProfile(null)} />
          <div style={{ position: "relative", background: "#1a1730", borderRadius: 20, padding: "28px 24px", maxWidth: 360, width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,0.6)" }}>
            <button onClick={() => setPendingProfile(null)} style={{ position: "absolute", top: 12, right: 14, background: "rgba(255,255,255,0.12)", border: "none", borderRadius: "50%", width: 28, height: 28, color: "#fff", cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
            <h3 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 800, textAlign: "center", color: "#fff" }}>
              {tr("Is this really your profile?", "¿Es este realmente tu perfil?")}
            </h3>
            <p style={{ margin: "0 0 20px", fontSize: 13, color: "rgba(255,255,255,0.5)", textAlign: "center", lineHeight: 1.5 }}>
              {tr("Confirm so we can personalize your experience correctly.", "Confirma para que podamos personalizar tu experiencia correctamente.")}
            </p>
            <div style={{ background: "#0f0d1e", borderRadius: 14, padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
              <ProfileAvatar username={pendingProfile.username} picUrl={pendingProfile.profile_pic_url} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#fff", display: "flex", alignItems: "center", gap: 5 }}>
                  {pendingProfile.full_name || `@${pendingProfile.username}`}
                  {pendingProfile.is_verified && <span style={{ color: "#60a5fa", fontSize: 13 }}>✓</span>}
                </div>
                <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 13, marginBottom: 4 }}>@{pendingProfile.username}</div>
                <div style={{ display: "flex", gap: 12, fontSize: 12, color: "rgba(255,255,255,0.55)" }}>
                  <span><strong style={{ color: "#fff" }}>{formatCount(pendingProfile.follower_count)}</strong> {tr("followers", "seguidores")}</span>
                  <span><strong style={{ color: "#fff" }}>{formatCount(pendingProfile.media_count)}</strong> {tr("posts", "publicaciones")}</span>
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => setPendingProfile(null)} style={{ flex: 1, background: "rgba(255,255,255,0.1)", border: "none", borderRadius: 12, padding: "13px 0", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                {tr("Change @", "Cambiar @")}
              </button>
              <button onClick={confirmProfile} style={{ flex: 1.6, background: "linear-gradient(90deg, #a855f7, #EC4899)", border: "none", borderRadius: 12, padding: "13px 0", color: "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
                {tr("Yes, that's me →", "Sí, ese soy yo →")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="intro-quiz__wrapper">
        <div className="intro-quiz__header">
          <div className="intro-quiz__logo">
            <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 46, width: "auto", display: "block" }} />
          </div>
          <div className="intro-quiz__trust-badge">🔒 {tr("100% Safe · No password · Real followers", "100% Seguro · Sin contraseña · Seguidores reales")}</div>
        </div>

        {quizStep === 1 ? (
          <div className="intro-quiz__content">
            <div className="intro-quiz__headline">
              <div className="intro-quiz__eyebrow">🚀 {tr("Over 50,000 happy customers worldwide", "Más de 50,000 clientes satisfechos en todo el mundo")}</div>
              <h1 className="intro-quiz__big-title">
                {tr("Watch your Instagram", "Haz explotar tu")}<br />
                <span className="intro-quiz__gradient-text">{tr("explode with followers", "Instagram con seguidores")}</span>
              </h1>
              <p className="intro-quiz__big-sub">{tr("This is what your profile will look like. Choose the type of followers you want and start now.", "Así se verá tu perfil. Elige el tipo de seguidores que quieres y comienza ahora.")}</p>
            </div>

            {/* Realistic Instagram Profile */}
            <div className="ig-sim">
              <div className="ig-sim__phone-wrap">
                <div className="ig-sim__notif ig-sim__notif--a">
                  <span>👥</span>
                  <div>
                    <strong>+{Math.floor((counter - 1243) / 10) * 10} {tr("new followers", "nuevos seguidores")}</strong>
                    <span>{tr("right now", "ahora mismo")}</span>
                  </div>
                </div>
                <div className="ig-sim__notif ig-sim__notif--b">
                  <span>❤️</span>
                  <div>
                    <strong>+1,247 likes</strong>
                    <span>{tr("on your photos", "en tus fotos")}</span>
                  </div>
                </div>
                <div className={`ig-sim__notif ig-sim__notif--c${likesPulse ? " pulse" : ""}`}>
                  <span>✅</span>
                  <div>
                    <strong>{tr("Delivery complete!", "¡Entrega completa!")}</strong>
                    <span>{tr("100% guaranteed", "100% garantizado")}</span>
                  </div>
                </div>

                <div className="ig-sim__phone">
                  {/* iPhone notch */}
                  <div className="ig-sim__notch" />

                  {/* Instagram topbar */}
                  <div className="ig-sim__topbar">
                    <span className="ig-sim__topbar-lock">🔒</span>
                    <span className="ig-sim__topbar-user">yourinstagram</span>
                    <div className="ig-sim__topbar-icons">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                        <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
                      </svg>
                    </div>
                  </div>

                  {/* Profile header */}
                  <div className="ig-sim__profile">
                    <div className="ig-sim__avatar-wrap">
                      <div className="ig-sim__avatar-ring" />
                      <div className="ig-sim__avatar">
                        <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
                          <circle cx="18" cy="13" r="7" fill="rgba(255,255,255,0.7)" />
                          <ellipse cx="18" cy="30" rx="13" ry="8" fill="rgba(255,255,255,0.7)" />
                        </svg>
                      </div>
                    </div>
                    <div className="ig-sim__stats">
                      <div className="ig-sim__stat">
                        <span className="ig-sim__stat-num">48</span>
                        <span className="ig-sim__stat-label">posts</span>
                      </div>
                      <div className="ig-sim__stat">
                        <span className={`ig-sim__stat-num ig-sim__stat-num--followers${counterPeak ? " peak" : ""}`}>
                          {counter >= 1000 ? (counter / 1000).toFixed(1) + "k" : counter.toLocaleString("en-US")}
                        </span>
                        <span className="ig-sim__stat-label">followers</span>
                      </div>
                      <div className="ig-sim__stat">
                        <span className="ig-sim__stat-num">243</span>
                        <span className="ig-sim__stat-label">following</span>
                      </div>
                    </div>
                  </div>

                  {/* Bio */}
                  <div className="ig-sim__bio">
                    <div className="ig-sim__bio-name">Your Name ✨</div>
                    <div className="ig-sim__bio-text">Content Creator | 📍 {geo.country}<br />Link in bio 👇</div>
                    <div className="ig-sim__bio-btns">
                      <button className="ig-sim__btn ig-sim__btn--follow">Follow</button>
                      <button className="ig-sim__btn">Message</button>
                      <button className="ig-sim__btn ig-sim__btn--icon">▾</button>
                    </div>
                  </div>

                  {/* Stories */}
                  <div className="ig-sim__stories">
                    {IG_STORIES.map((s, i) => (
                      <div key={i} className="ig-sim__story">
                        <div className="ig-sim__story-ring">
                          <div className="ig-sim__story-thumb">{s[0]}</div>
                        </div>
                        <span className="ig-sim__story-label">{s.split(" ")[1]}</span>
                      </div>
                    ))}
                  </div>

                  {/* Tabs */}
                  <div className="ig-sim__tabs">
                    <span style={{fontSize:"18px",opacity:0.9}}>⊞</span>
                    <span style={{fontSize:"18px",opacity:0.5}}>🔍</span>
                    <span style={{fontSize:"18px",opacity:0.5}}>⊕</span>
                  </div>

                  {/* Photo grid */}
                  <div className="ig-sim__grid">
                    {[
                      { id: "1506905925346-21bda4d32df4", likes: "3.2k" },
                      { id: "1501854140801-50d01698950b", likes: "1.8k" },
                      { id: "1558981403-c5f9899a28bc", likes: "4.5k" },
                      { id: "1476514525535-07fb3b4ae5f1", likes: "2.1k" },
                      { id: "1500534314209-a25ddb2bd429", likes: "3.7k" },
                      { id: "1519681393784-d120267933ba", likes: "1.4k" },
                    ].map(({ id, likes }, i) => (
                      <div key={i} className="ig-sim__post">
                        <img
                          src={id.startsWith("picsum:") ? `https://picsum.photos/seed/${id.slice(7)}/300/300` : UNS(id)}
                          alt=""
                          loading="lazy"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                        />
                        <div className="ig-sim__post-overlay">
                          <span><em>❤</em>{likes}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                </div>
              </div>

              {/* Live counter bar */}
              <div className="ig-sim__counter-bar">
                <div className="ig-sim__counter-icon">📈</div>
                <div className="ig-sim__counter-info">
                  <span className="ig-sim__counter-label">{tr("Followers growing in real time", "Seguidores creciendo en tiempo real")}</span>
                  <div className="ig-sim__counter-track">
                    <div
                      className="ig-sim__counter-fill"
                      style={{ width: `${Math.min(((counter - 1243) / (21243 - 1243)) * 100, 100)}%` }}
                    />
                  </div>
                </div>
                <span className={`ig-sim__counter-num${counterPeak ? " peak" : ""}`}>
                  {counter.toLocaleString("en-US")}
                </span>
              </div>
            </div>

            {/* Cards section */}
            <div className="intro-quiz__cards-section">
              <div className="intro-quiz__cards-header">
                <h2 className="intro-quiz__cards-title">{tr("What type of followers do you want?", "¿Qué tipo de seguidores quieres?")}</h2>
                <p className="intro-quiz__cards-sub">{tr("Choose below and see the difference each option makes on your profile:", "Elige a continuación y ve la diferencia que cada opción hace en tu perfil:")}</p>
              </div>
              <div className="intro-quiz__cards">
                {/* Card 1: Seguidores Reais */}
                <button
                  className={`intro-quiz__card${selectedCard === "aleatorio" ? " selected" : ""}`}
                  onClick={() => { track("quiz_step1_chose", { type: "aleatorio" }); setSelectedCard("aleatorio"); setTimeout(() => setQuizLocation("/real"), 180); }}
                >
                  <div className="intro-quiz__card-ribbon">{tr("BEST VALUE", "MEJOR VALOR")}</div>
                  <div className="intro-quiz__card-top">
                    <div className="intro-quiz__card-flag-wrap">
                      <span className="intro-quiz__card-flag">{geo.flag || "👥"}</span>
                    </div>
                    <div>
                      <div className="intro-quiz__card-title">{tr("Real Followers", "Seguidores Reales")}</div>
                      <div className="intro-quiz__card-tagline">{tr("Quick credibility boost", "Impulso rápido de credibilidad")}</div>
                    </div>
                  </div>
                  <p className="intro-quiz__card-desc">
                    {tr("Real followers delivered fast. Perfect for anyone who wants to", "Seguidores reales entregados rápido. Perfecto para quien quiere")}{" "}
                    <strong>{tr("look bigger", "verse más grande")}</strong>
                    {tr(", gain credibility and attract more visitors to their profile.", ", ganar credibilidad y atraer más visitantes a su perfil.")}
                  </p>
                  <ul className="intro-quiz__card-benefits">
                    <li><span className="benefit-icon">⚡</span><div><strong>{tr("Delivery in up to 24h", "Entrega en hasta 24h")}</strong><span>{tr("Starts arriving right after payment", "Empieza a llegar justo después del pago")}</span></div></li>
                    <li><span className="benefit-icon">✅</span><div><strong>{tr("100% Real Followers", "100% Seguidores Reales")}</strong><span>{tr("Real and active accounts, no bots", "Cuentas reales y activas, sin bots")}</span></div></li>
                    <li><span className="benefit-icon">💰</span><div><strong>{tr("Affordable pricing", "Precios accesibles")}</strong><span>{tr("Starting at $7.90 — best value", "Desde $7.90 — mejor valor")}</span></div></li>
                    <li><span className="benefit-icon">🛡️</span><div><strong>{tr("Zero account risk", "Cero riesgo para tu cuenta")}</strong><span>{tr("No password · 100% safe", "Sin contraseña · 100% seguro")}</span></div></li>
                  </ul>
                  <div className="intro-quiz__card-for">
                    <span>✅ {tr("Great for:", "Ideal para:")}</span> {tr("Building social proof, impressing visitors and growing fast", "Construir prueba social, impresionar visitantes y crecer rápido")}
                  </div>
                  <div className="intro-quiz__card-cta">{tr("Start growing →", "Comenzar a crecer →")}</div>
                </button>

                {/* Card 2: Nichados */}
                <button
                  className={`intro-quiz__card intro-quiz__card--nichado${selectedCard === "nichado" ? " selected" : ""}`}
                  onClick={() => { track("quiz_step1_chose", { type: "nichado" }); setSelectedCard("nichado"); setTimeout(() => setQuizLocation("/niche"), 180); }}
                >
                  <div className="intro-quiz__card-ribbon intro-quiz__card-ribbon--pro">⭐ {tr("RECOMMENDED", "RECOMENDADO")}</div>
                  <div className="intro-quiz__card-top">
                    <div className="intro-quiz__card-flag-wrap intro-quiz__card-flag-wrap--nichado">
                      <span className="intro-quiz__card-flag">🎯</span>
                    </div>
                    <div>
                      <div className="intro-quiz__card-title">{tr("Niche-Targeted Followers", "Seguidores de Nicho Segmentado")}</div>
                      <div className="intro-quiz__card-tagline">{tr("Qualified audience that buys", "Audiencia calificada que compra")}</div>
                    </div>
                  </div>
                  <p className="intro-quiz__card-desc">
                    {tr("Followers from your specific niche — people who", "Seguidores de tu nicho específico — personas que")}{" "}
                    <strong>{tr("genuinely care", "realmente se interesan")}</strong>{" "}
                    {tr("about what you post, comment, like and buy your products.", "por lo que publicas, comentan, dan like y compran tus productos.")}
                  </p>
                  <ul className="intro-quiz__card-benefits">
                    <li><span className="benefit-icon">🔥</span><div><strong>{tr("3x More Engagement", "3x Más Engagement")}</strong><span>{tr("More likes, comments and real reach", "Más likes, comentarios y alcance real")}</span></div></li>
                    <li><span className="benefit-icon">💸</span><div><strong>{tr("Audience That Buys", "Audiencia Que Compra")}</strong><span>{tr("Followers ready to become your clients", "Seguidores listos para ser tus clientes")}</span></div></li>
                    <li><span className="benefit-icon">📊</span><div><strong>{tr("Explore Page Reach", "Alcance en Explorar")}</strong><span>{tr("Instagram delivers more to your niche", "Instagram entrega más a tu nicho")}</span></div></li>
                    <li><span className="benefit-icon">🎯</span><div><strong>{tr("Targeted for You", "Segmentado para Ti")}</strong><span>{tr("Fitness, Fashion, Business, Food and more", "Fitness, Moda, Negocios, Comida y más")}</span></div></li>
                  </ul>
                  <div className="intro-quiz__card-for intro-quiz__card-for--nichado">
                    <span>🌟 {tr("Great for:", "Ideal para:")}</span> {tr("Sellers, course creators and creators who want to sell more", "Vendedores, creadores de cursos y creadores que quieren vender más")}
                  </div>
                  <div className="intro-quiz__card-cta intro-quiz__card-cta--nichado">{tr("Find my audience →", "Encontrar mi audiencia →")}</div>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="intro-quiz__niche-step">
            {quizStep === 2 ? (
              /* STEP 2 (nichado): enter @ handle and fetch profile */
              <>
                {/* Back: preserva atHandle + igProfile pra não obrigar re-trabalho se user trocar de flow */}
                {!hideBack && (
                  <button className="intro-quiz__back" onClick={() => {
                    if (cameFromForcedRoute) {
                      setQuizLocation("/");
                    } else {
                      setQuizStep(1);
                      setSelectedCard(null);
                      setAtError("");
                    }
                  }}>← {tr("Back", "Volver")}</button>
                )}
                <div className="intro-quiz__at-step">
                  <div className="intro-quiz__at-icon">📱</div>
                  <h2 className="intro-quiz__title">{tr("What's your Instagram @?", "¿Cuál es tu @ de Instagram?")}</h2>
                  <p className="intro-quiz__sub">
                    {selectedCard === "nichado"
                      ? tr("We'll show how your profile will look with niche-targeted followers.", "Te mostraremos cómo se verá tu perfil con seguidores de nicho.")
                      : tr("We'll personalize your experience based on your real profile.", "Personalizaremos tu experiencia basándonos en tu perfil real.")}
                  </p>

                  {igProfile ? (
                    <div className="intro-quiz__profile-preview">
                      <ProfileAvatar username={igProfile.username} picUrl={igProfile.profile_pic_url} />
                      <div className="intro-quiz__profile-info">
                        <div className="intro-quiz__profile-name">
                          {igProfile.full_name || `@${igProfile.username}`}
                          {igProfile.is_verified && <span className="intro-quiz__verified">✓</span>}
                        </div>
                        <div className="intro-quiz__profile-username">@{igProfile.username}</div>
                        <div className="intro-quiz__profile-stats">
                          <span><strong>{formatCount(igProfile.follower_count)}</strong> {tr("followers", "seguidores")}</span>
                          <span><strong>{formatCount(igProfile.media_count)}</strong> {tr("posts", "publicaciones")}</span>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div className={`intro-quiz__at-input-wrap${atError ? " error" : ""}`}>
                    <span className="intro-quiz__at-prefix">@</span>
                    <input
                      ref={atInputRef}
                      type="text"
                      className="intro-quiz__at-input"
                      placeholder="yourinstagram"
                      value={atHandle}
                      onChange={(e) => { setAtHandle(e.target.value); setAtError(""); }}
                      onKeyDown={(e) => { if (e.key === "Enter") handleFetchProfile(); }}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                    />
                  </div>
                  {atError && <p className="intro-quiz__at-error">{atError}</p>}
                  <button
                    className="intro-quiz__confirm-btn"
                    onClick={handleFetchProfile}
                    disabled={atLoading}
                  >
                    {atLoading ? (
                      <span style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "center" }}>
                        <span className="modal__spinner" /> {tr("Searching your profile...", "Buscando tu perfil...")}
                      </span>
                    ) : atError ? tr("Try again →", "Intentar de nuevo →") : tr("Confirm my account →", "Confirmar mi cuenta →")}
                  </button>
                  <button
                    type="button"
                    className="quiz-step__skip"
                    onClick={skipPersonalization}
                  >
                    {atError
                      ? tr("Continue without preview →", "Continuar sin vista previa →")
                      : tr("Skip — show me plans without personalization", "Omitir — mostrarme los planes sin personalización")}
                  </button>
                  <p className="intro-quiz__at-hint">🔒 {tr("No password access · public profile only", "Sin acceso a contraseña · solo perfil público")}</p>
                </div>
              </>
            ) : (
              /* STEP 3 (nichado): select niche */
              <>
                <button className="intro-quiz__back" onClick={() => setQuizStep(2)}>← {tr("Back", "Volver")}</button>

                {igProfile && (
                  <div className="intro-quiz__profile-mini">
                    <ProfileAvatar username={igProfile.username} picUrl={igProfile.profile_pic_url} />
                    <div>
                      <div className="intro-quiz__profile-mini-name">@{igProfile.username}</div>
                      <div className="intro-quiz__profile-mini-followers">{formatCount(igProfile.follower_count)} {tr("followers currently", "seguidores actualmente")}</div>
                    </div>
                    <span className="intro-quiz__profile-mini-check">✓</span>
                  </div>
                )}

                <span className="intro-quiz__icon">🎯</span>
                <h2 className="intro-quiz__title">{tr("What's your niche?", "¿Cuál es tu nicho?")}</h2>
                <p className="intro-quiz__sub">{tr("We'll target followers", "Dirigiremos seguidores")} <strong>{tr("from your niche", "de tu nicho")}</strong> {tr("so you can grow and sell more:", "para que puedas crecer y vender más:")}</p>
                <div className="intro-quiz__niches">
                  {NICHES.map((n) => (
                    <button
                      key={n.label}
                      className={`intro-quiz__niche${selectedNiche === n.label ? " selected" : ""}`}
                      onClick={() => { setSelectedNiche(n.label); setCustomNiche(""); }}
                    >
                      {n.icon} {n.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder={tr("✏️ Other niche... (e.g. Real Estate, Law, Photography)", "✏️ Otro nicho... (ej. Inmobiliaria, Derecho, Fotografía)")}
                  value={customNiche}
                  onChange={(e) => { setCustomNiche(e.target.value); setSelectedNiche(null); }}
                  className="intro-quiz__custom-input"
                />
                <button
                  className="intro-quiz__confirm-btn"
                  onClick={confirmNiche}
                  disabled={!selectedNiche && !customNiche.trim()}
                >
                  {tr("Show my niche plans 🎯", "Mostrar mis planes de nicho 🎯")}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Email format check used by the pre-order form. Conservative on purpose —
// catches obvious typos (missing @, missing TLD) without trying to fully
// validate RFC 5322. The server re-checks anyway.
const PREORDER_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Map a Plan's "total" string ("2,000", "100,000"…) to the slug expected by
// the backend PLAN_REGISTRY ("2k", "100k"). Centralized here so the
// derivation lives next to the only call site.
function planToSlug(plan: Plan): string {
  const n = parsePlanFollowers(plan.total);
  if (n === 1_000_000) return "1M";
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
}

function blurEmailForTracking(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "***";
  return `${trimmed.slice(0, Math.min(3, at))}***@${trimmed.slice(at + 1)}`;
}

function formatPreorderStatus(status: string): string {
  const map: Record<string, string> = {
    awaiting_payment: "awaiting payment",
    pending: "pending processing",
    submitted: "in production",
    completed: "completed",
  };
  return map[status] ?? status;
}

export function Modal({ plan, onClose, ctx, onSubmitted }: { plan: Plan | null; onClose: () => void; ctx?: UserCtx | null; onSubmitted?: (info: { planSlug: string; preorderId: string | null }) => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [emailError, setEmailError] = useState<string>("");
  const [duplicateError, setDuplicateError] = useState<{
    status: string;
    planName: string;
    createdAt: string;
  } | null>(null);
  const [error, setError] = useState(false);
  const [errorMsg, setErrorMsg] = useState("Enter your profile correctly.");
  const [redirecting, setRedirecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<InstagramProfile | null>(null);
  const [simAnimated, setSimAnimated] = useState(0);
  const [hasMoreContent, setHasMoreContent] = useState(false);
  const [showRefillInfo, setShowRefillInfo] = useState(false);
  const [showTosModal, setShowTosModal] = useState(false);
  const [agreedToTos, setAgreedToTos] = useState(true);
  const [tosError, setTosError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const emailFieldRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const modalPrice = plan
    ? ctx?.type === "nichado"
      ? (plan.nichadoPrice ?? triplePrice(plan.price))
      : plan.price
    : "";

  // Capture lead (fire-and-forget) when user has entered a valid email
  const captureLead = useCallback((validEmail: string) => {
    if (!plan) return;
    const handle = username.trim().replace(/^@+/, "");
    if (!handle) return;
    const body = JSON.stringify({
      email: validEmail,
      instagramUsername: handle,
      planSlug: plan.name.toLowerCase().replace(/\s+/g, "-"),
      planName: plan.name,
      utm: getStoredUtms(),
    });
    navigator.sendBeacon
      ? navigator.sendBeacon("/api/leads", new Blob([body], { type: "application/json" }))
      : void fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
    try { sessionStorage.setItem("instapop_lead_email", validEmail); } catch { /* ignore */ }
  }, [plan, username]);

  useEffect(() => {
    if (plan) {
      // Pre-populate the @ field with the handle + profile the user typed in the quiz
      const savedRaw = (() => { try { return sessionStorage.getItem("igProfile"); } catch { return null; } })();
      const savedProfile = (() => { try { return savedRaw ? (JSON.parse(savedRaw) as InstagramProfile) : null; } catch { return null; } })();
      const savedHandle = savedProfile?.username ? savedProfile.username.replace(/^@/, "") : "";

      // Pre-fill email from a previous lead capture in this session
      const savedEmail = (() => { try { return sessionStorage.getItem("instapop_lead_email") ?? ""; } catch { return ""; } })();

      setUsername(savedHandle);
      setEmail(savedEmail);
      setName("");
      setEmailError("");
      setDuplicateError(null);
      setError(false);
      setErrorMsg("Enter your profile correctly.");
      setRedirecting(false);
      setLoading(false);
      setSimAnimated(0);
      setShowRefillInfo(false);
      setShowTosModal(false);
      setAgreedToTos(true);
      setTosError("");

      if (savedHandle && savedProfile?.username) {
        // Handle + profile already known — skip step 1 and go straight to email
        setProfile(savedProfile);
        if (savedProfile.full_name) setName(savedProfile.full_name);
        setStep(2);
        setTimeout(() => emailInputRef.current?.focus(), 350);
      } else {
        setProfile(null);
        setStep(1);
        setTimeout(() => inputRef.current?.focus(), 250);
      }

      track("checkout_modal_opened", {
        plan_name: plan.name,
        total_followers: plan.total,
        type: ctx?.type ?? null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  // (Body scroll lock is handled at the App level by openModal/closeModal —
  // see <App> component. Keeping it there ensures the lock is paired with
  // setActivePlan transitions and avoids double-management when this Modal
  // component stays mounted across plan changes.)

  // Recompute the bottom fade indicator whenever Step 2 mounts/remounts or
  // its content size changes (rotation, browser chrome resize, profile load,
  // duplicate banner appearing, etc.). Without this the mask only updated on
  // scroll, so customers landing on Step 2 with overflow couldn't tell there
  // were more fields below the fold until they scrolled.
  useEffect(() => {
    if (step !== 2) {
      setHasMoreContent(false);
      return;
    }
    const el = bodyRef.current;
    if (!el) return;

    const recompute = () => {
      const overflows = el.scrollHeight > el.clientHeight + 4;
      const reachedBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight < 12;
      setHasMoreContent(overflows && !reachedBottom);
    };

    // Run once on the next paint so layout is settled.
    const raf = requestAnimationFrame(recompute);

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(recompute) : null;
    ro?.observe(el);
    window.addEventListener("resize", recompute);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, [step, profile, duplicateError, emailError]);

  useEffect(() => {
    if (step === 2 && profile && plan) {
      const target = profile.follower_count + parsePlanFollowers(plan.total);
      const start = profile.follower_count;
      setSimAnimated(start);
      const t0 = performance.now();
      const dur = 1800;
      const tick = (now: number) => {
        const p = Math.min((now - t0) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        setSimAnimated(Math.floor(start + (target - start) * eased));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, [step, profile, plan]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!plan) return;
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "Enter") {
        if (step === 1 && !loading) handleContinue();
        else if (step === 2) handleCheckout();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  });

  const handleContinue = async () => {
    const trimmed = username.trim().replace(/^@/, "");
    if (!trimmed) {
      setError(true);
      setErrorMsg("⚠️ Enter your @ before continuing.");
      setTimeout(() => { setError(false); setErrorMsg("Enter your profile correctly."); }, 2500);
      return;
    }
    if (plan) track("checkout_username_submitted", { plan_name: plan.name });
    setLoading(true);
    const data = await fetchInstagramProfile(trimmed);
    setLoading(false);
    setProfile(data);
    if (data?.full_name) {
      setName(data.full_name);
    }
    setStep(2);
  };

  // Scrolls the email field into view, focuses it, and gives a tactile
  // nudge on mobile. Used when the customer hits the CTA without filling in
  // a valid email — without this, the field is below the fold on small
  // screens (iPhone SE/13 mini) and they don't realize they missed a step.
  const focusEmailField = () => {
    emailFieldRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 500);
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try { navigator.vibrate(50); } catch { /* ignore */ }
    }
  };

  const handleCheckout = async () => {
    if (!plan) return;
    if (redirecting) return;

    // Client-side debounce: block re-submission within 15 seconds per plan.
    // Persists across modal closes via sessionStorage.
    // NOTE: only CHECK here — we record the timestamp AFTER validation passes
    // so a failed validation (missing email, TOS unchecked) doesn't burn the
    // 15-second window and silently swallow the next legitimate click.
    const DEBOUNCE_KEY = `instapop_checkout_ts_${planToSlug(plan)}`;
    const lastTs = Number(sessionStorage.getItem(DEBOUNCE_KEY) ?? 0);
    if (Date.now() - lastTs < 15_000) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setEmailError("Email is required to deliver your order.");
      focusEmailField();
      return;
    }
    if (!PREORDER_EMAIL_RE.test(trimmedEmail)) {
      setEmailError("Please enter a valid email address.");
      focusEmailField();
      return;
    }
    setEmailError("");
    setDuplicateError(null);

    if (!agreedToTos) {
      setTosError("You must agree to the Terms of Service to proceed.");
      return;
    }
    setTosError("");

    const trimmedHandle = username.trim().replace(/^@+/, "");
    const trimmedName = name.trim();
    if (trimmedName) {
      try { sessionStorage.setItem("instapop_customer_name", trimmedName); } catch { /* ignore */ }
    }
    const niche: "aleatorio" | "nichado" =
      ctx?.type === "nichado" ? "nichado" : "aleatorio";
    const planSlug = planToSlug(plan);
    const storedUtms: Record<string, string> = getStoredUtms() ?? {};
    try { const v = document.cookie.match(/(?:^|;\s*)_fbc=([^;]*)/)?.[1]; if (v) storedUtms.fbc = v; } catch { /* ignore */ }
    try { const v = document.cookie.match(/(?:^|;\s*)_fbp=([^;]*)/)?.[1]; if (v) storedUtms.fbp = v; } catch { /* ignore */ }
    const utm = Object.keys(storedUtms).length > 0 ? storedUtms : undefined;

    // All validations passed — record debounce timestamp now so only actual
    // API submissions are throttled, not failed validation attempts.
    try { sessionStorage.setItem(DEBOUNCE_KEY, String(Date.now())); } catch { /* ignore */ }
    setRedirecting(true);

    // A server-created pre-order is required before any checkout redirect.
    let redirectUrl: string | null = null;
    let preorderId: string | null = null;

    try {
      const res = await fetch("/api/preorders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramUsername: trimmedHandle,
          email: trimmedEmail,
          customerName: trimmedName || undefined,
          planSlug,
          niche,
          utm,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.redirectUrl === "string") redirectUrl = data.redirectUrl;
        if (typeof data?.id === "string") preorderId = data.id;
      } else if (res.status === 409) {
        // Customer+plan already has an ACTIVE order. Surface a friendly
        // error inside the modal — DO NOT redirect to Perfect Pay (that
        // would create a stranded paid charge with no fulfillable order).
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          existingOrder?: {
            status: string;
            planName: string;
            createdAt: string;
          };
        };
        if (body?.error === "duplicate_order" && body.existingOrder) {
          track("duplicate_order_blocked", {
            email: blurEmailForTracking(trimmedEmail),
            plan_slug: planSlug,
            existing_order_status: body.existingOrder.status,
            source: "checkout_modal",
          });
          setDuplicateError({
            status: body.existingOrder.status,
            planName: body.existingOrder.planName,
            createdAt: body.existingOrder.createdAt,
          });
          setRedirecting(false);
          return;
        }
        console.warn("Pre-order POST failed", res.status);
      } else {
        // Server rejected (most likely a validation issue) — log and fall
        // through to direct redirect so we don't strand the customer.
        console.warn("Pre-order POST failed", res.status);
      }
    } catch (err) {
      console.warn("Pre-order POST errored", err);
    }
    if (!redirectUrl || !preorderId) {
      setRedirecting(false);
      window.alert("We could not start your secure checkout. Please try again.");
      return;
    }

    track("preorder_created", {
      plan_name: plan.name,
      plan_slug: planSlug,
      total_followers: plan.total,
      type: ctx?.type ?? null,
      preorder_id: preorderId,
    });
    track("checkout_redirected_to_perfect_pay", {
      plan_name: plan.name,
      total_followers: plan.total,
      type: ctx?.type ?? null,
    });
    // Optional caller hook (used by white-label landings to fire their own
    // funnel-completion event) — called after the standard track() events
    // and before the redirect timeout.
    try {
      onSubmitted?.({ planSlug, preorderId });
    } catch {
      // never block the redirect on a caller bug
    }

    // Fire Facebook Pixel InitiateCheckout event.
    try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ }

    // Append UTMs (and the @ pre-fill) on the way out so Perfect Pay sees
    // the same attribution we just stored server-side.
    const finalUrl = buildCheckoutUrl(redirectUrl, trimmedHandle, trimmedName || undefined, trimmedEmail || undefined, preorderId);

    // Navigate directly — "#checkout" foi removido porque o CenterPag lia o
    // fragmento via JS e corrompia o email (ex: user@gmail.com#checkout).
    // O InitiateCheckout da Utmify é agora disparado via proxy server-side
    // pelo evento "checkout_redirected_to_perfect_pay" acima.
    const checkoutPrice = niche === "nichado" ? (plan.nichadoPrice ?? triplePrice(plan.price)) : plan.price;
    try { localStorage.setItem("vy_purchased_plan", plan.name.toLowerCase()); } catch { /* ignore */ }
    try { localStorage.setItem("vy_checkout_price", String(checkoutPrice)); } catch { /* ignore */ }
    window.open(finalUrl, "_self");
  };

  if (!plan) return null;

  const displayUsername = username.trim().replace(/^@/, "");

  const handleClose = () => {
    onClose();
  };

  return (
    <div className={`modal-overlay ${plan ? "open" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
      <div className="modal modal--scrollable">
        <button className="modal__close" onClick={handleClose} aria-label="Close">✕</button>
        <div
          ref={bodyRef}
          className="modal__body"
          onScroll={(e) => {
            const el = e.currentTarget;
            const reachedBottom =
              el.scrollHeight - el.scrollTop - el.clientHeight < 12;
            setHasMoreContent(!reachedBottom && el.scrollHeight > el.clientHeight);
          }}
          style={
            // Soft fade-out at the bottom hints at "more content below" so
            // customers know to scroll down to the email field on small
            // screens. Removed once they reach the bottom.
            hasMoreContent
              ? {
                  maskImage:
                    "linear-gradient(to bottom, black calc(100% - 28px), transparent)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, black calc(100% - 28px), transparent)",
                }
              : undefined
          }
        >
        {step === 1 && (
          <div className="modal__step">
            <div className="modal__icon">📸</div>
            <h3 className="modal__title">Enter your Instagram @</h3>
            <p className="modal__sub">Enter your profile to receive your followers. We never ask for your password!</p>
            <div className={`modal__input-wrap${error ? " error" : ""}`}>
              <span className="modal__at">@</span>
              <input
                ref={inputRef}
                type="text"
                className="modal__input"
                placeholder="yourinstagram"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
            </div>
            <p className={`modal__input-hint${error ? " error" : ""}`}>{errorMsg}</p>
            <div className="modal__inline-cta">
              <button className="modal__btn-primary" onClick={handleContinue} disabled={loading} style={{ opacity: loading ? 0.75 : 1 }}>
                {loading ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "center" }}>
                    <span className="modal__spinner" /> {tr("Searching profile...", "Buscando perfil...")}
                  </span>
                ) : tr("Continue 👉", "Continuar 👉")}
              </button>
              <p className="modal__security">🔒 {tr("Safe · No password required · 100% private", "Seguro · Sin contraseña requerida · 100% privado")}</p>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="modal__step modal__step--compact">
            {/* Compact profile row — avatar + name + ✓ + @ · followers in a
                single ~60px-tall row so the email field stays above the fold
                on iPhone SE/13 mini. The full follower-sim card was removed
                here for the same reason; customers care about email entry. */}
            {profile ? (
              <div style={modalStep2Styles.profileRow}>
                <img
                  src={`/api/instagram/image-proxy?url=${encodeURIComponent(profile.profile_pic_url)}`}
                  alt=""
                  style={modalStep2Styles.profileAvatar}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
                <div style={modalStep2Styles.profileText}>
                  <div style={modalStep2Styles.profileName}>
                    <span style={modalStep2Styles.profileNameText}>
                      {profile.full_name || `@${profile.username}`}
                    </span>
                    {profile.is_verified && (
                      <span style={modalStep2Styles.profileVerified} aria-label="Verified">✓</span>
                    )}
                  </div>
                  <div style={modalStep2Styles.profileMeta}>
                    @{profile.username} · {formatCount(profile.follower_count)} followers
                  </div>
                </div>
              </div>
            ) : (
              <div style={modalStep2Styles.profileRow}>
                <div style={modalStep2Styles.profileAvatarFallback} aria-hidden="true" />
                <div style={modalStep2Styles.profileText}>
                  <div style={modalStep2Styles.profileName}>
                    <span style={modalStep2Styles.profileNameText}>@{displayUsername}</span>
                    <span style={modalStep2Styles.profileVerified}>✓</span>
                  </div>
                  <div style={modalStep2Styles.profileMeta}>Instagram selected</div>
                </div>
              </div>
            )}

            {/* Compact plan summary — single card with gradient pill +
                "you'll have X · Total $Y" row. Replaces the previous
                ~280px-tall block of stacked rows. */}
            <div style={modalStep2Styles.planCard}>
              <div style={modalStep2Styles.planHeadline}>
                <span style={modalStep2Styles.planRocket} aria-hidden="true">🚀</span>
                <span style={modalStep2Styles.planHeadlineGradient}>
                  +{plan.total} followers
                </span>
                <span style={modalStep2Styles.planBreakdown}>
                  ({plan.followers} + {plan.bonus})
                </span>
              </div>
              <div style={modalStep2Styles.planStatsRow}>
                <span style={modalStep2Styles.planStatsLeft}>
                  {profile ? (
                    <>
                      You'll have{" "}
                      <strong style={modalStep2Styles.planStatsStrong}>
                        {formatCount(
                          profile.follower_count + parsePlanFollowers(plan.total),
                        )}
                      </strong>
                    </>
                  ) : (
                    <>
                      <strong style={modalStep2Styles.planStatsStrong}>{plan.name}</strong>
                    </>
                  )}
                </span>
                <span style={modalStep2Styles.planPriceGradient}>{modalPrice}</span>
              </div>
            </div>

            {/* Progress bar */}
            {profile && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.5)", marginBottom: 4, letterSpacing: 0.3, textTransform: "uppercase" }}>
                  <span>NOW: {formatCount(profile.follower_count)}</span>
                  <span style={{ color: "#a78bfa" }}>AFTER: {formatCount(profile.follower_count + parsePlanFollowers(plan.total))}</span>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden", display: "flex" }}>
                  {(() => {
                    const current = profile.follower_count;
                    const gain = parsePlanFollowers(plan.total);
                    const total = current + gain;
                    const greyPct = total > 0 ? Math.round((current / total) * 100) : 0;
                    return (
                      <>
                        <div style={{ height: "100%", width: `${greyPct}%`, background: "#4b5563", flexShrink: 0 }} />
                        <div style={{ height: "100%", flex: 1, background: "linear-gradient(90deg,#8B5CF6,#EC4899,#F97316)" }} />
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* FREE BONUS box */}
            {plan.name !== "Starter" && plan.name !== "Growth" && (
              <div style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 10, padding: "7px 12px", marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>🎁</span>
                <div>
                  <div style={{ fontSize: 9, fontWeight: 800, color: "#34d399", letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 1 }}>FREE BONUS INCLUDED</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>+{plan.bonus} followers — yours for free</div>
                </div>
              </div>
            )}

            {/* Trust icons row */}
            <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
              {[
                { icon: "⚡", title: "24h", sub: "Delivery" },
                { icon: "🔒", title: "No password", sub: "needed" },
              ].map((item) => (
                <div key={item.title} style={{ flex: 1, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "6px 4px", textAlign: "center" }}>
                  <div style={{ fontSize: 16, lineHeight: 1, marginBottom: 3 }}>{item.icon}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#fff", lineHeight: 1.2, whiteSpace: "nowrap" }}>{item.title}</div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", lineHeight: 1.2 }}>{item.sub}</div>
                </div>
              ))}
              {/* 30-day — clickable for policy info */}
              <button
                type="button"
                onClick={() => setShowRefillInfo(true)}
                style={{ flex: 1, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "6px 4px", textAlign: "center", cursor: "pointer", appearance: "none", WebkitAppearance: "none", fontFamily: "inherit" }}
              >
                <div style={{ fontSize: 16, lineHeight: 1, marginBottom: 3 }}>🛡️</div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#fff", lineHeight: 1.2, whiteSpace: "nowrap", textDecoration: "underline dotted", textUnderlineOffset: 2 }}>30-day</div>
                <div style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", lineHeight: 1.2 }}>Refill</div>
              </button>
            </div>

            {/* ONE-TIME PAYMENT */}
            <div style={{ background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.25)", borderRadius: 12, padding: "8px 12px", marginBottom: 10, display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <span style={{ color: "#fff", fontSize: 12, fontWeight: 900 }}>✓</span>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, color: "#34d399", letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 1 }}>ONE-TIME PAYMENT</div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.85)", lineHeight: 1.3 }}>Pay once. No subscription. No recurring charges.</div>
              </div>
            </div>

            {/* Email + name fields */}
            <div className="modal__preorder-fields" style={{ ...modalPreorderStyles.wrap, margin: "0 0 12px" }}>
              <div ref={emailFieldRef} style={modalPreorderStyles.fieldGroup}>
                <label htmlFor="modal-step2-email" style={{ ...modalPreorderStyles.label, fontSize: 13, color: "rgba(255,255,255,0.7)" }}>
                  {tr("Email address", "Dirección de email")} <span style={modalPreorderStyles.requiredMark}>*</span>
                </label>
                <input
                  ref={emailInputRef}
                  id="modal-step2-email"
                  type="email"
                  className={`modal-step2-input${emailError ? " is-error" : ""}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError("");
                  }}
                  onBlur={() => {
                    const t = email.trim().toLowerCase();
                    if (t && !PREORDER_EMAIL_RE.test(t)) {
                      setEmailError("Please enter a valid email address.");
                    } else if (t && PREORDER_EMAIL_RE.test(t)) {
                      captureLead(t);
                    }
                  }}
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  disabled={redirecting}
                  style={modalPreorderStyles.input}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? "modal-email-error" : "modal-email-helper"}
                />
                {emailError ? (
                  <p id="modal-email-error" style={modalPreorderStyles.error}>
                    {emailError}
                  </p>
                ) : (
                  <>
                    <p id="modal-email-helper" style={{ ...modalPreorderStyles.fieldHelper, fontSize: 11 }}>
                      {tr("Required to deliver your order. No spam.", "Necesario para entregar tu pedido. Sin spam.")}
                    </p>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 7, marginTop: 7 }}>
                      <input
                        type="checkbox"
                        id="modal-tos-checkbox"
                        checked={agreedToTos}
                        onChange={(e) => { setAgreedToTos(e.target.checked); if (e.target.checked) setTosError(""); }}
                        style={{ marginTop: 2, width: 12, height: 12, cursor: "pointer", accentColor: "#8B5CF6", flexShrink: 0 }}
                      />
                      <label htmlFor="modal-tos-checkbox" style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", lineHeight: 1.4, cursor: "pointer" }}>
                        By proceeding you agree to our{" "}
                        <button
                          type="button"
                          onClick={(e) => { e.preventDefault(); setShowTosModal(true); }}
                          style={{ background: "none", border: "none", padding: 0, color: "rgba(255,255,255,0.65)", fontSize: 11, textDecoration: "underline", cursor: "pointer", lineHeight: 1.4, fontFamily: "inherit" }}
                        >
                          Terms of Service
                        </button>
                      </label>
                    </div>
                    {tosError && (
                      <p style={{ fontSize: 11, color: "#f87171", marginTop: 4, marginBottom: 0 }}>{tosError}</p>
                    )}
                  </>
                )}
              </div>
              {duplicateError && (
                <div role="alert" style={modalPreorderStyles.duplicateBox}>
                  <strong style={modalPreorderStyles.duplicateTitle}>
                    ⚠️ You already have an active order for this plan
                  </strong>
                  <span style={modalPreorderStyles.duplicateBody}>
                    Status: {formatPreorderStatus(duplicateError.status)}.
                    Please wait for delivery before placing another order, or
                    contact us at{" "}
                    <a
                      href="mailto:support@iastalker.com"
                      style={modalPreorderStyles.duplicateLink}
                    >
                      support@iastalker.com
                    </a>
                    .
                  </span>
                </div>
              )}
            </div>

            <div className="modal__pix-badge" style={modalStep2Styles.pixBadge}>
              <span aria-hidden="true">💳</span> {tr("Card payment · Instant approval", "Pago con tarjeta · Aprobación instantánea")}
            </div>
            <div className="modal__inline-cta">
              <button
                className="modal__btn-primary modal__btn-checkout"
                onClick={handleCheckout}
                disabled={redirecting}
                style={{ opacity: redirecting ? 0.75 : 1 }}
              >
                {redirecting ? tr("Redirecting...", "Redirigiendo...") : tr("Yes, grow my account →", "Sí, hacer crecer mi cuenta →")}
              </button>
              <button className="modal__btn-back" onClick={() => { setStep(1); setProfile(null); }} disabled={redirecting}>← {tr("Change @", "Cambiar @")}</button>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* ── Refill policy mini popup ── */}
      {showRefillInfo && (
        <div
          onClick={() => setShowRefillInfo(false)}
          style={{ position: "fixed", inset: 0, zIndex: 10100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", background: "rgba(0,0,0,0.55)" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#1a1730", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 16, padding: "20px", maxWidth: 320, width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,0.6)" }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 10 }}>🛡️ 30-day policy</div>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.72)", lineHeight: 1.6, margin: 0 }}>
              Our system informs that a loss of up to <strong style={{ color: "#f87171" }}>30% of followers</strong> may occur after delivery due to Instagram's automatic platform-level filtering — a known industry-wide behaviour.
            </p>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.72)", lineHeight: 1.6, margin: "10px 0 0" }}>
              <strong>No refill guarantee</strong> is provided for followers removed by Instagram's own systems.
            </p>
            <button
              onClick={() => setShowRefillInfo(false)}
              style={{ marginTop: 16, width: "100%", padding: "9px 0", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, color: "#fff", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* ── Terms of Service modal ── */}
      {showTosModal && (
        <div
          onClick={() => setShowTosModal(false)}
          style={{ position: "fixed", inset: 0, zIndex: 10200, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#13112a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 18, width: "100%", maxWidth: 540, maxHeight: "88vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 24px 80px rgba(0,0,0,0.7)" }}
          >
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: "#fff" }}>Terms of Service</span>
              <button
                onClick={() => setShowTosModal(false)}
                style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)", fontSize: 18, cursor: "pointer", lineHeight: 1, borderRadius: 8, width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit", flexShrink: 0 }}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            {/* Scrollable body */}
            <div style={{ overflowY: "auto", padding: "20px", fontSize: 12.5, color: "rgba(255,255,255,0.65)", lineHeight: 1.7 }}>
              <p style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 16 }}>Last updated: May 2025 · Follow-me / Social Seguidores</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6, marginTop: 0 }}>1. Acceptance of Terms</h3>
              <p style={{ marginBottom: 14 }}>By placing an order on Follow-me (operated by Social Seguidores), you confirm that you have read, understood, and agree to be bound by these Terms of Service. If you do not agree, do not proceed with the purchase.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>2. Description of Service</h3>
              <p style={{ marginBottom: 14 }}>Follow-me provides social media growth services, including the delivery of Instagram followers to customer-specified accounts. Followers are sourced from real, active Instagram users. We do not guarantee any specific level of engagement (likes, comments, story views) from delivered followers.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>3. Eligibility &amp; Account Requirements</h3>
              <p style={{ marginBottom: 14 }}>You must be at least 18 years old to place an order. Your Instagram account must be set to <strong style={{ color: "rgba(255,255,255,0.85)" }}>public</strong> at the time of delivery and remain public for at least 30 days afterwards. Orders placed for private accounts may fail to deliver; no refund will be issued if a private account causes delivery failure.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>4. Orders &amp; Payment</h3>
              <p style={{ marginBottom: 14 }}>All prices are listed in USD. Payment is processed securely by our third-party payment provider. Orders are one-time purchases — there are no recurring charges or subscriptions unless explicitly stated. Your order is confirmed upon successful payment processing.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>5. Delivery</h3>
              <p style={{ marginBottom: 14 }}>Followers are typically delivered within 24–72 hours of order confirmation, depending on the plan selected. Delivery timelines are estimates, not guarantees. Delays may occur due to Instagram platform changes, high demand, or technical factors beyond our control.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>6. Follower Retention &amp; Drop Policy</h3>
              <p style={{ marginBottom: 10 }}>
                Instagram actively monitors account growth using automated systems. These systems may identify and remove a portion of recently added followers — even when those followers are genuine, real accounts. Based on current platform behaviour, a follower loss of up to 30% may occur within days or weeks of delivery. This is a known, industry-wide issue affecting accounts regardless of how followers were acquired.
              </p>
              <p style={{ marginBottom: 14 }}>Follow-me <strong style={{ color: "rgba(255,255,255,0.85)" }}>does not provide a refill guarantee</strong> for followers removed by Instagram's own platform-level filtering. You acknowledge and accept this risk before completing your purchase. If you purchased an optional refill protection add-on, the terms of that add-on apply separately and are communicated at the time of purchase.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>7. Refund Policy</h3>
              <p style={{ marginBottom: 14 }}>Due to the digital nature of our service, all sales are final once delivery has commenced. Refunds may be considered on a case-by-case basis only if delivery has not begun within 72 hours of payment confirmation. Follower drops caused by Instagram's platform filtering are not eligible for refunds.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>8. Prohibited Uses</h3>
              <p style={{ marginBottom: 14 }}>You agree not to use our service to promote illegal content, hate speech, violence, or any material that violates Instagram's own Terms of Use. We reserve the right to cancel any order that we determine, at our sole discretion, to be used in violation of this clause.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>9. Privacy</h3>
              <p style={{ marginBottom: 14 }}>We collect your email address and Instagram username solely for the purpose of delivering your order and sending transactional communications. We do not sell your personal data to third parties. Your email may be used to send you order updates and relevant information about your purchase.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>10. Limitation of Liability</h3>
              <p style={{ marginBottom: 14 }}>To the fullest extent permitted by applicable law, Follow-me shall not be liable for any indirect, incidental, or consequential damages arising from the use of our services, including but not limited to loss of followers, account suspension by Instagram, or changes in engagement metrics.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>11. Modifications</h3>
              <p style={{ marginBottom: 14 }}>We reserve the right to update these Terms of Service at any time. Continued use of our service after changes are posted constitutes acceptance of the revised terms.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>12. Governing Law</h3>
              <p style={{ marginBottom: 14 }}>These terms are governed by applicable law. Any disputes shall be resolved through good-faith negotiation before resorting to formal legal proceedings.</p>

              <h3 style={{ color: "#fff", fontSize: 13, marginBottom: 6 }}>13. Contact</h3>
              <p style={{ marginBottom: 0 }}>For any questions regarding these Terms of Service, please contact us at <strong style={{ color: "rgba(255,255,255,0.8)" }}>support@iastalker.com</strong>.</p>
            </div>
            {/* Footer */}
            <div style={{ padding: "14px 20px", borderTop: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}>
              <button
                onClick={() => setShowTosModal(false)}
                style={{ width: "100%", padding: "10px 0", background: "linear-gradient(135deg, #7c3aed, #6d28d9)", border: "none", borderRadius: 10, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                I understand — Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline styles for the compact Step 2 layout — kept inline (alongside
// modalPreorderStyles below) so the whole pre-order UI lives in one place.
// All sizes are tuned for iPhone SE / 13 mini so email + name fields stay
// above the fold without scrolling.
const modalStep2Styles: Record<string, React.CSSProperties> = {
  profileRow: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: "50%",
    border: "2px solid rgba(139, 92, 246, 0.4)",
    objectFit: "cover",
    flexShrink: 0,
    background: "rgba(255, 255, 255, 0.05)",
  },
  profileAvatarFallback: {
    width: 56,
    height: 56,
    borderRadius: "50%",
    border: "2px solid rgba(139, 92, 246, 0.4)",
    background:
      "linear-gradient(135deg, rgba(139,92,246,0.25), rgba(236,72,153,0.2))",
    flexShrink: 0,
  },
  profileText: {
    flex: 1,
    minWidth: 0,
  },
  profileName: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 16,
    fontWeight: 700,
    color: "#fff",
    lineHeight: 1.2,
  },
  profileNameText: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
  },
  profileVerified: {
    color: "#10B981",
    fontSize: 14,
    fontWeight: 800,
    flexShrink: 0,
  },
  profileMeta: {
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.6)",
    marginTop: 2,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  planCard: {
    background:
      "linear-gradient(135deg, rgba(139,92,246,0.12), rgba(236,72,153,0.08), rgba(249,115,22,0.06))",
    border: "1px solid rgba(139, 92, 246, 0.25)",
    borderRadius: 14,
    padding: "10px 12px",
    marginBottom: 10,
  },
  planHeadline: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
    flexWrap: "nowrap",
    overflow: "hidden",
  },
  planRocket: {
    fontSize: 20,
    lineHeight: 1,
  },
  planHeadlineGradient: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899, #F97316)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    backgroundClip: "text",
    color: "transparent",
    fontSize: 18,
    fontWeight: 800,
    letterSpacing: -0.2,
  },
  planBreakdown: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.55)",
    fontWeight: 600,
  },
  planStatsRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.85)",
    gap: 12,
  },
  planStatsLeft: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  planStatsStrong: {
    color: "#fff",
    fontWeight: 700,
  },
  planPriceGradient: {
    fontSize: 18,
    fontWeight: 800,
    background: "linear-gradient(135deg, #EC4899, #F97316)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    backgroundClip: "text",
    color: "transparent",
    flexShrink: 0,
    letterSpacing: -0.2,
  },
  pixBadge: {
    marginTop: 10,
  },
};

// Inline styles for the pre-order email/name fields. Inlined here (rather
// than in App.css) so the Modal stays self-contained — easier to keep all
// the pre-order UI in one place when iterating on it.
const modalPreorderStyles: Record<string, React.CSSProperties> = {
  wrap: {
    display: "flex",
    flexDirection: "column",
    gap: 14,
    margin: "20px 0 16px",
    width: "100%",
  },
  intro: {
    margin: 0,
    fontSize: 13,
    fontWeight: 700,
    color: "rgba(255, 255, 255, 0.85)",
    lineHeight: 1.4,
    letterSpacing: 0.1,
  },
  fieldGroup: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  label: {
    display: "block",
    fontSize: 13,
    fontWeight: 700,
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },
  requiredMark: {
    color: "#EC4899",
    fontWeight: 800,
  },
  optionalMark: {
    color: "rgba(255, 255, 255, 0.45)",
    fontWeight: 600,
    fontSize: 12,
  },
  input: {
    width: "100%",
    background: "rgba(255, 255, 255, 0.06)",
    border: "1.5px solid rgba(139, 92, 246, 0.3)",
    borderRadius: 10,
    padding: "12px 14px",
    fontSize: 15,
    fontWeight: 600,
    color: "#FFFFFF",
    outline: "none",
    fontFamily: "inherit",
    boxSizing: "border-box",
    transition: "border-color 0.18s ease, background 0.18s ease",
    WebkitTextFillColor: "#FFFFFF",
    caretColor: "#EC4899",
  },
  inputError: {
    borderColor: "#EF4444",
    background: "rgba(239, 68, 68, 0.08)",
  },
  error: {
    margin: 0,
    color: "#FCA5A5",
    fontSize: 12,
    fontWeight: 700,
  },
  fieldHelper: {
    margin: 0,
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 12,
    lineHeight: 1.4,
  },
  duplicateBox: {
    background: "rgba(245, 158, 11, 0.12)",
    border: "1.5px solid rgba(245, 158, 11, 0.55)",
    borderRadius: 10,
    padding: "12px 14px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  duplicateTitle: {
    color: "#FCD34D",
    fontSize: 13,
    fontWeight: 800,
    lineHeight: 1.3,
  },
  duplicateBody: {
    color: "#FDE68A",
    fontSize: 12,
    lineHeight: 1.5,
  },
  duplicateLink: {
    color: "#FCD34D",
    fontWeight: 700,
    textDecoration: "underline",
  },
};

function Header({ onBack }: { onBack?: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  const smoothScroll = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.querySelector(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    setMenuOpen(false);
  };

  return (
    <header className={`header${scrolled ? " scrolled" : ""}`} id="header">
      <div className="container header__inner">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {onBack && (
            <button
              onClick={onBack}
              style={{ background: "none", border: "none", color: "rgba(255,255,255,0.7)", cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 8, transition: "color .2s" }}
              onMouseEnter={e => (e.currentTarget.style.color = "#fff")}
              onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.7)")}
            >
              ← {tr("Back", "Atrás")}
            </button>
          )}
          <a href="#" className="logo" style={{ padding: 0, background: "none" }}>
            <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 44, width: "auto", display: "block" }} />
          </a>
        </div>
        <nav className="nav">
          <a href="#como-funciona" className="nav__link" onClick={(e) => smoothScroll(e, "#como-funciona")}>How It Works</a>
          <a href="#planos" className="nav__link" onClick={(e) => smoothScroll(e, "#planos")}>Plans</a>
          <a href="#depoimentos" className="nav__link" onClick={(e) => smoothScroll(e, "#depoimentos")}>Testimonials</a>
          <a href="#faq" className="nav__link" onClick={(e) => smoothScroll(e, "#faq")}>FAQ</a>
        </nav>
        <a href="#planos" className="btn btn--sm btn--white" onClick={(e) => smoothScroll(e, "#planos")}>See Plans</a>
        <button className="hamburger" aria-label="Menu" onClick={() => setMenuOpen(!menuOpen)}>
          <span /><span /><span />
        </button>
      </div>
      <div className={`mobile-nav${menuOpen ? " open" : ""}`}>
        <a href="#como-funciona" className="mobile-nav__link" onClick={(e) => smoothScroll(e, "#como-funciona")}>How It Works</a>
        <a href="#planos" className="mobile-nav__link" onClick={(e) => smoothScroll(e, "#planos")}>Plans</a>
        <a href="#depoimentos" className="mobile-nav__link" onClick={(e) => smoothScroll(e, "#depoimentos")}>Testimonials</a>
        <a href="#faq" className="mobile-nav__link" onClick={(e) => smoothScroll(e, "#faq")}>FAQ</a>
      </div>
    </header>
  );
}

function HeroAnimNum({ to, prefix = "", suffix = "" }: { to: number; prefix?: string; suffix?: string }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      obs.disconnect();
      const t0 = performance.now();
      const dur = 1600;
      const tick = (now: number) => {
        const p = Math.min((now - t0) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(to * eased));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [to]);
  return <span ref={ref}>{prefix}{val}{suffix}</span>;
}

function Hero({ onOpenPlan, ctx, geo, plans: plansOverride }: { onOpenPlan: (i: number) => void; ctx: UserCtx; geo: UserGeo; plans?: Array<{ isComparison?: boolean; price: string; nichadoPrice?: string }> }) {
  const [counter, setCounter] = useState(0);
  const nicheMeta = getNicheMeta(ctx.niche);
  const profile = ctx.profile;
  const isNichado = ctx.type === "nichado";

  const heroPlans = plansOverride ?? plans;
  const heroCompPlan = (heroPlans as Array<{ isComparison?: boolean; price: string; nichadoPrice?: string }>).find(p => p.isComparison);
  const heroPrice = heroCompPlan
    ? (isNichado ? (heroCompPlan.nichadoPrice ?? triplePrice(heroCompPlan.price)) : heroCompPlan.price)
    : (isNichado ? triplePrice("$39.90") : "$39.90");
  const heroPriceNum = parseFloat(heroPrice.replace(/[^0-9.]/g, "")) || 39.90;
  const heroSavings = `$${(800 - heroPriceNum).toFixed(1)}+`;

  useEffect(() => {
    const base = profile ? profile.follower_count : 0;
    const add = isNichado ? 8000 : 10000;
    const target = base + add;
    const timeout = setTimeout(() => {
      const step = add / (2200 / 16);
      let current = base;
      const interval = setInterval(() => {
        current += step;
        if (current >= target) { setCounter(target); clearInterval(interval); }
        else setCounter(Math.floor(current));
      }, 16);
      return () => clearInterval(interval);
    }, 800);
    return () => clearTimeout(timeout);
  }, []);

  const smoothScroll = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.querySelector(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className={`hero hero--${ctx.type}`}>
      <div className="hero__bg">
        <div className="hero__orb hero__orb--1" />
        <div className="hero__orb hero__orb--2" />
        <div className="hero__orb hero__orb--3" />
      </div>
      <div className="container hero__inner">
        <div className="hero__content">

          {/* Mobile-only flat profile card (replaces phone-mockup on mobile) */}
          {profile && (
            <div className="hero__mobile-card">
              <div className="hero__mobile-card__profile">
                <ProfileAvatar username={profile.username} picUrl={profile.profile_pic_url} />
                <div className="hero__mobile-card__info">
                  <div className="hero__mobile-card__username">@{profile.username}</div>
                  <div className="hero__mobile-card__stats">
                    <div className="hero__mobile-card__stat">
                      <span className="hero__mobile-card__stat-num hero__mobile-card__stat-num--grad">{counter.toLocaleString("en-US")}</span>
                      <span className="hero__mobile-card__stat-label">Followers</span>
                    </div>
                    <div className="hero__mobile-card__stat">
                      <span className="hero__mobile-card__stat-num">{profile.following_count}</span>
                      <span className="hero__mobile-card__stat-label">Following</span>
                    </div>
                    <div className="hero__mobile-card__stat">
                      <span className="hero__mobile-card__stat-num">{profile.media_count}</span>
                      <span className="hero__mobile-card__stat-label">Posts</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="hero__mobile-card__bar">
                ✨ +{isNichado ? "8.0k" : "10.0k"} new followers incoming
              </div>
            </div>
          )}

          {isNichado ? (
            <>
              {/* Green badge */}
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 20, padding: "4px 12px", fontSize: 12, color: "#34d399", fontWeight: 600, marginBottom: 16 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#34d399", flexShrink: 0, display: "inline-block" }} />
                100% Real & Active Followers
              </div>

              {/* Personalized title */}
              <h1 className="hero__title">
                {profile ? (
                  (() => {
                    const gain = 8000;
                    const fromLabel = formatCount(profile.follower_count);
                    const toLabel = formatCount(profile.follower_count + gain);
                    const sameLabel = fromLabel === toLabel;
                    return sameLabel ? (
                      <>
                        {profile.full_name?.split(" ")[0] || profile.username},{" "}
                        {tr("ready to add", "listo para agregar")}{" "}
                        <span className="hero__title-gradient">+{formatCount(gain)} {tr("real followers", "seguidores reales")}</span>{" "}
                        {tr("to", "a")}{" "}
                        <span className="hero__title-gradient">@{profile.username}?</span>
                      </>
                    ) : (
                      <>
                        {profile.full_name?.split(" ")[0] || profile.username},{" "}
                        {tr("ready to grow", "listo para crecer")}{" "}
                        <span className="hero__title-gradient">@{profile.username}</span>{" "}
                        {tr("from", "de")} {fromLabel}{" "}
                        {tr("to", "a")}{" "}
                        <span className="hero__title-gradient">{toLabel} {tr("followers?", "seguidores?")}</span>
                      </>
                    );
                  })()
                ) : (
                  <>
                    {nicheMeta.heroHook.split(" ").slice(0, 3).join(" ")}{" "}
                    <span className="hero__title-gradient">{nicheMeta.heroHook.split(" ").slice(3, 6).join(" ")}</span>{" "}
                    {nicheMeta.heroHook.split(" ").slice(6).join(" ")}
                  </>
                )}
              </h1>

              <p className="hero__sub">
                No bots. No fakes. Real followers delivered in up to 24h. Your profile will look <strong>bigger, more credible</strong> and attract <strong>far more visitors</strong> — starting today.
              </p>

              {/* Meta Ads vs Follow-me comparison */}
              <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "16px 20px", margin: "20px 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <span style={{ fontSize: 18 }}>⚡</span>
                  <span style={{ fontSize: 14, flex: 1 }}><strong style={{ color: "#fff" }}>Meta Ads:</strong></span>
                  <span style={{ color: "#ef4444", fontWeight: 700, textDecoration: "line-through", fontSize: 14 }}>$800+</span>
                  <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, marginLeft: 4 }}>{tr("for 10.0k followers", "por 10.0k seguidores")}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, paddingBottom: 14, borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                  <span style={{ fontSize: 18 }}>✨</span>
                  <span style={{ fontSize: 14, flex: 1 }}><strong style={{ color: "#fff" }}>Follow-me:</strong></span>
                  <span style={{ color: "#a78bfa", fontWeight: 800, fontSize: 16 }}>{heroPrice}</span>
                  <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, marginLeft: 4 }}>{tr("for 10.0k followers", "por 10.0k seguidores")}</span>
                </div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", textAlign: "center" }}>
                  💰 {tr("You save", "Ahorras")} <strong style={{ color: "#fbbf24" }}>{heroSavings}</strong> — {tr("same result, 24h delivery", "mismo resultado, entrega en 24h")}
                </div>
              </div>

              {/* CTA */}
              <div className="hero__actions" style={{ justifyContent: "center" }}>
                <a href="#planos" className="btn btn--gold btn--lg pulse-btn" style={{ width: "100%", justifyContent: "center", textAlign: "center" }} onClick={(e) => { track("cta_clicked", { location: "hero_nichado", target: "#planos" }); smoothScroll(e, "#planos"); }}>
                  🚀 {tr("Get my audience", "Obtener mi audiencia")}
                </a>
              </div>

              {/* Trust badges */}
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", justifyContent: "center", marginTop: 14, fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
                <span>🛡️ {tr("30-day refund", "Reembolso 30 días")}</span>
                <span>🔒 {tr("No password", "Sin contraseña")}</span>
                <span>⚡ {tr("24h delivery", "Entrega 24h")}</span>
              </div>
              <div style={{ textAlign: "center", marginTop: 8, fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                ⭐⭐⭐⭐⭐ 4.9/5 · {tr("Over 50,000 creators trust Follow-me", "Más de 50,000 creadores confían en Follow-me")}
              </div>
            </>
          ) : (
            <>
              {/* Live pill */}
              <div className="hero__live-pill" style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 20, padding: "5px 14px", fontSize: 13, color: "rgba(255,255,255,0.75)" }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#ef4444", flexShrink: 0, boxShadow: "0 0 6px #ef4444", display: "inline-block" }} />
                  <strong style={{ color: "#fff" }}>247 creators</strong>&nbsp;are growing right now
                </span>
              </div>

              {/* Green smaller badge */}
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 20, padding: "4px 12px", fontSize: 12, color: "#34d399", fontWeight: 600, marginBottom: 16 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#34d399", flexShrink: 0, display: "inline-block" }} />
                100% Real & Active Followers
              </div>

              {/* Personalized or generic title */}
              <h1 className="hero__title">
                {profile ? (
                  (() => {
                    const gain = 10000;
                    const fromLabel = formatCount(profile.follower_count);
                    const toLabel = formatCount(profile.follower_count + gain);
                    const sameLabel = fromLabel === toLabel;
                    return sameLabel ? (
                      <>
                        {profile.full_name?.split(" ")[0] || profile.username},{" "}
                        {tr("ready to add", "listo para agregar")}{" "}
                        <span className="hero__title-gradient">+{formatCount(gain)} {tr("real followers", "seguidores reales")}</span>{" "}
                        {tr("to", "a")}{" "}
                        <span className="hero__title-gradient">@{profile.username}?</span>
                      </>
                    ) : (
                      <>
                        {profile.full_name?.split(" ")[0] || profile.username},{" "}
                        {tr("ready to grow", "listo para crecer")}{" "}
                        <span className="hero__title-gradient">@{profile.username}</span>{" "}
                        {tr("from", "de")} {fromLabel}{" "}
                        {tr("to", "a")}{" "}
                        <span className="hero__title-gradient">{toLabel} {tr("followers?", "seguidores?")}</span>
                      </>
                    );
                  })()
                ) : (
                  <>
                    {tr("Ready to grow your Instagram with", "¿Listo para crecer en Instagram con")}{" "}
                    <span className="hero__title-gradient">{tr("Real Followers?", "Seguidores Reales?")}</span>
                  </>
                )}
              </h1>

              <p className="hero__sub">
                {tr("No bots. No fakes. Real followers delivered in up to 24h. Your profile will look", "Sin bots. Sin falsos. Seguidores reales entregados en hasta 24h. Tu perfil se verá")}{" "}
                <strong>{tr("bigger, more credible", "más grande y más creíble")}</strong>{" "}
                {tr("and attract", "y atraerá")}{" "}
                <strong>{tr("far more visitors", "muchos más visitantes")}</strong> — {tr("starting today.", "comenzando hoy.")}
              </p>

              {/* Meta Ads vs Follow-me comparison */}
              <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "16px 20px", margin: "20px 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <span style={{ fontSize: 18 }}>⚡</span>
                  <span style={{ fontSize: 14, flex: 1 }}><strong style={{ color: "#fff" }}>Meta Ads:</strong></span>
                  <span style={{ color: "#ef4444", fontWeight: 700, textDecoration: "line-through", fontSize: 14 }}>$800+</span>
                  <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, marginLeft: 4 }}>{tr("for 10.0k followers", "por 10.0k seguidores")}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, paddingBottom: 14, borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                  <span style={{ fontSize: 18 }}>✨</span>
                  <span style={{ fontSize: 14, flex: 1 }}><strong style={{ color: "#fff" }}>Follow-me:</strong></span>
                  <span style={{ color: "#a78bfa", fontWeight: 800, fontSize: 16 }}>{heroPrice}</span>
                  <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, marginLeft: 4 }}>{tr("for 10.0k followers", "por 10.0k seguidores")}</span>
                </div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", textAlign: "center" }}>
                  💰 {tr("You save", "Ahorras")} <strong style={{ color: "#fbbf24" }}>{heroSavings}</strong> — {tr("same result, 24h delivery", "mismo resultado, entrega en 24h")}
                </div>
              </div>

              {/* CTA */}
              <div className="hero__actions" style={{ justifyContent: "center" }}>
                <a href="#planos" className="btn btn--primary btn--lg pulse-btn" style={{ width: "100%", justifyContent: "center", textAlign: "center" }} onClick={(e) => { track("cta_clicked", { location: "hero_aleatorio", target: "#planos" }); smoothScroll(e, "#planos"); }}>
                  🚀 {tr("Get my 10.0k followers", "Obtener mis 10.0k seguidores")}
                </a>
              </div>

              {/* Trust badges */}
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", justifyContent: "center", marginTop: 14, fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
                <span>🛡️ {tr("30-day refund", "Reembolso 30 días")}</span>
                <span>🔒 {tr("No password", "Sin contraseña")}</span>
                <span>⚡ {tr("24h delivery", "Entrega 24h")}</span>
              </div>
              <div style={{ textAlign: "center", marginTop: 8, fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                ⭐⭐⭐⭐⭐ 4.9/5 · {tr("Over 50,000 creators trust Follow-me", "Más de 50,000 creadores confían en Follow-me")}
              </div>
            </>
          )}

        </div>

        <div className="hero__visual">
          <div className="phone-mockup">
            <div className="phone__screen">
              <div className="phone__profile">
                {profile ? (
                  <ProfileAvatar username={profile.username} picUrl={profile.profile_pic_url} />
                ) : (
                  <div className="profile__avatar" />
                )}
                <div className="profile__info">
                  <div className="profile__name">
                    {profile ? `@${profile.username}` : "@yourinstagram"}
                  </div>
                  <div className="profile__counts">
                    <div className="count-item">
                      <div className="count-num count-num--growing">{counter.toLocaleString("en-US")}</div>
                      <div className="count-label">Followers</div>
                    </div>
                    <div className="count-item">
                      <div className="count-num">{profile ? profile.following_count : 243}</div>
                      <div className="count-label">Following</div>
                    </div>
                    <div className="count-item">
                      <div className="count-num">{profile ? profile.media_count : 48}</div>
                      <div className="count-label">Posts</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="phone__grid">
                <div className="grid-img img-1" />
                <div className="grid-img img-2" />
                <div className="grid-img img-3" />
                <div className="grid-img img-4" />
                <div className="grid-img img-5" />
                <div className="grid-img img-6" />
              </div>
            </div>
            {isNichado ? (
              <>
                <div className="notification-bubble notif-1"><span>{nicheMeta.emoji}</span> +8,000 niche followers delivered</div>
                <div className="notification-bubble notif-2"><span>💬</span> +3.4x more comments</div>
                <div className="notification-bubble notif-3"><span>🎯</span> Your niche audience!</div>
              </>
            ) : (
              <>
                <div className="notification-bubble notif-1" style={{ background: "#059669", color: "#fff", fontWeight: 700, border: "none" }}><span>✅</span> +10,000 followers</div>
                <div className="notification-bubble notif-2"><span>❤️</span> +1,200 likes</div>
                <div className="notification-bubble notif-3" style={{ background: "#059669", color: "#fff", fontWeight: 700, border: "none" }}><span>✅</span> Delivery complete!</div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="howitworks-section reveal" id="como-funciona">
      <div className="howitworks-header">
        <span className="howitworks-eyebrow">// HOW IT WORKS</span>
        <h2 className="howitworks-title">
          From zero to growing<br />
          <em>in 3 steps.</em>
        </h2>
        <p className="howitworks-subtitle">
          24 hours. Zero hassle. Zero password.
        </p>
      </div>

      <div className="howitworks-timeline">
        <div className="howitworks-line" aria-hidden="true"></div>

        <article className="howitworks-step howitworks-step--01">
          <div className="howitworks-step-time">00:00</div>
          <div className="howitworks-step-number">01</div>
          <h3 className="howitworks-step-title">Pick your plan.</h3>
          <p className="howitworks-step-desc">
            Eight plans, from 6,000 to 1,000,000 followers.<br />
            Pick the one that matches your goal.
          </p>
        </article>

        <article className="howitworks-step howitworks-step--02">
          <div className="howitworks-step-time">00:30</div>
          <div className="howitworks-step-number">02</div>
          <h3 className="howitworks-step-title">Drop your @.</h3>
          <p className="howitworks-step-desc">
            Just your username — no password, ever.<br />
            Pay once, securely.
          </p>
        </article>

        <article className="howitworks-step howitworks-step--03">
          <div className="howitworks-step-time">24:00</div>
          <div className="howitworks-step-number">03</div>
          <h3 className="howitworks-step-title">Watch them arrive.</h3>
          <p className="howitworks-step-desc">
            Real followers, delivered<br />
            within 24 hours. Done.
          </p>
        </article>
      </div>
    </section>
  );
}

function Benefits(_props: { ctx: UserCtx }) {
  return (
    <section className="benefits-section reveal">
      <div className="benefits-header">
        <span className="benefits-eyebrow">// THE DIFFERENCE</span>
        <h2 className="benefits-title">
          Real followers<br />
          <em>change everything.</em>
        </h2>
      </div>

      <div className="benefits-split">
        <div className="benefits-col benefits-col--without">
          <div className="benefits-col-label">WITHOUT INSTAPOP</div>
          <ul className="benefits-list">
            <li><span className="benefits-mono">500</span> followers, stuck for months</li>
            <li>Engagement rate: <span className="benefits-mono">0.8%</span></li>
            <li>Algorithm hides your posts</li>
            <li>Profile looks empty, abandoned</li>
            <li>You give up before seeing results</li>
          </ul>
        </div>

        <div className="benefits-divider" aria-hidden="true"></div>

        <div className="benefits-col benefits-col--with">
          <div className="benefits-col-label benefits-col-label--with">WITH INSTAPOP</div>
          <ul className="benefits-list benefits-list--with">
            <li><span className="benefits-mono benefits-mono--gradient">10,500</span> followers in 24 hours</li>
            <li>Engagement rate: <span className="benefits-mono benefits-mono--gradient">4.2%</span> — 5x more reach</li>
            <li>Algorithm boosts you — social proof works</li>
            <li>Profile looks established, trustworthy</li>
            <li>You keep growing organically</li>
          </ul>
        </div>
      </div>

      <p className="benefits-footnote">
        Numbers based on average customer outcomes — your results may vary.
      </p>
    </section>
  );
}

function Plans({ onOpen, ctx, plans: plansOverride }: { onOpen: (i: number) => void; ctx: UserCtx; plans?: typeof plans }) {
  const activePlans = plansOverride ?? plans;
  const isNichado = ctx.type === "nichado";
  const niche = ctx.niche || "your niche";
  const nicheMeta = getNicheMeta(ctx.niche);

  const sectionTag = isNichado ? `Niche Plans for ${niche}` : "Real Followers Plans";
  const sectionTitle = isNichado
    ? `Choose how many ${niche} followers you want`
    : "Choose your Real Followers package";
  const sectionSub = isNichado
    ? `All packages deliver qualified ${niche} followers — people genuinely interested in your content.`
    : "Real followers delivered fast. Choose the ideal package and start growing now!";

  // Find the plan tagged as "Comparison" to feed the comparison box price dynamically
  const compPlan = (activePlans as Array<{ isComparison?: boolean; price: string; nichadoPrice?: string }>)
    .find(p => p.isComparison);
  const tenKPrice = compPlan
    ? (isNichado ? (compPlan.nichadoPrice ?? triplePrice(compPlan.price)) : compPlan.price)
    : undefined;

  return (
    <section className={`section plans plans--${ctx.type}`} id="planos">
      <div className="container">
        <div className="section__header reveal">
          <span className={`section__tag${isNichado ? " section__tag--nichado" : ""}`}>{sectionTag}</span>
          <h2 className="section__title">{sectionTitle}</h2>
          <p className="section__sub">{sectionSub}</p>
          {isNichado && (
            <div className="plans__niche-badge">
              <span>{nicheMeta.emoji}</span>
              <strong>{niche}</strong> followers · Real engagement · Qualified audience
            </div>
          )}
        </div>

        <LiveOrderCounter />
        <MetaAdsComparison ctx={ctx} tenKPrice={tenKPrice} />

        <GuaranteeSeal />

        <div className="plans__grid">
          {activePlans.map((plan, i) => (isNichado ? (plan.nichadoHidden ?? plan.hidden) : plan.hidden) ? null : (
            <PlanCard
              key={i}
              plan={plan}
              index={i}
              isNichado={isNichado}
              niche={niche}
              nicheMeta={nicheMeta}
              onOpen={onOpen}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function PlanCard({ plan, index, isNichado, niche, nicheMeta, onOpen }: {
  plan: Plan;
  index: number;
  isNichado: boolean;
  niche: string;
  nicheMeta: NicheMeta;
  onOpen: (i: number) => void;
}) {
  const minutesAgo = useLastPurchased(index);
  const extraClass = plan.isPopular ? " popular" : plan.bestOffer ? " best-offer" : "";
  const delay = (index % 3) * 0.08;
  const displayPrice = isNichado ? (plan.nichadoPrice ?? triplePrice(plan.price)) : plan.price;
  const displayOldPrice = isNichado ? (plan.nichadoOldPrice ?? triplePrice(plan.oldPrice)) : plan.oldPrice;
  const displayWasPrice = plan.wasPrice ? (isNichado ? triplePrice(plan.wasPrice) : plan.wasPrice) : undefined;
  const isLastCoupon = plan.couponLabel?.includes("LAST");
  const nichadoFeatures = [
    `${nicheMeta.emoji} 100% ${niche} ${tr("niche followers", "seguidores de nicho")}`,
    tr("3x more engagement guaranteed", "3x más engagement garantizado"),
    tr("Delivery in up to 24h", "Entrega en hasta 24h"),
    tr("Qualified and active audience", "Audiencia calificada y activa"),
    tr("Refill guarantee", "Garantía de recarga"),
    tr("No password required", "Sin contraseña requerida"),
  ];
  const planFeatureMap: Record<string, string> = {
    "100% real followers": tr("100% real followers", "100% seguidores reales"),
    "Instant delivery": tr("Instant delivery", "Entrega instantánea"),
    "Replacement guarantee": tr("Replacement guarantee", "Garantía de reemplazo"),
    "No password required": tr("No password required", "Sin contraseña requerida"),
    "100% safe & secure": tr("100% safe & secure", "100% seguro y confiable"),
  };
  const displayFeatures = isNichado ? nichadoFeatures : plan.features.map(f => planFeatureMap[f] ?? f);

  return (
    <div
      className={`plan-card${extraClass}${isNichado ? " plan-card--nichado" : ""} reveal`}
      style={{
        transitionDelay: `${delay}s`,
        ...(plan.isPopular ? {
          border: "2px solid #d946ef",
          boxShadow: "0 0 32px rgba(217,70,239,0.35), 0 0 64px rgba(217,70,239,0.12)",
          transform: "scale(1.04)",
          zIndex: 2,
          position: "relative",
        } : {}),
      }}
    >
      {plan.isPopular && <div className="plan-card__badge">{isNichado ? `🎯 ${tr("Best Seller", "Más Vendido")}` : `⭐ ${tr("Most Popular", "Más Popular")}`}</div>}
      {plan.bestOffer && <div className="plan-card__badge">{isNichado ? `💎 ${tr("Best Value", "Mejor Valor")}` : `🔥 ${tr("Best Deal", "Mejor Oferta")}`}</div>}
      {isNichado && <div className="plan-card__niche-tag">{nicheMeta.emoji} {niche}</div>}
      <div className="plan-card__name">{plan.name}</div>
      {plan.name !== "Starter" && plan.name !== "Growth" && (
        <div className="plan-card__bonus-strip">🎁 +{plan.bonus} {tr("FREE bonus", "GRATIS de bonus")}</div>
      )}
      <div className="plan-card__followers">{plan.total} <span>{tr("Followers", "Seguidores")}</span></div>
      {plan.adjText ? (
        <div className="plan-card__followers-sub">{plan.adjText}</div>
      ) : !plan.couponSoldOut ? (
        <div className="plan-card__followers-sub">{tr("Pay for", "Paga por")} {plan.followers} · {tr("Get", "Recibe")} {plan.total} {tr("total", "total")}</div>
      ) : null}

      {plan.couponSoldOut ? (
        <>
          <div style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.38)", fontWeight: 400, marginBottom: 2, textDecoration: "line-through" }}>
            {tr("Was", "Era")} {displayWasPrice} {tr("with coupon", "con cupón")}
          </div>
          <div className="plan-card__price" style={{ color: "#fff", WebkitTextFillColor: "#fff", background: "none" }}>{displayPrice}</div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 6, padding: "4px 10px", fontSize: 11, fontWeight: 700, color: "#f87171", letterSpacing: 0.4, marginBottom: 8 }}>
            ✕ {tr("COUPON SOLD OUT", "CUPÓN AGOTADO")}
          </div>
        </>
      ) : (
        <>
          <div className="plan-card__old-price">{displayOldPrice}</div>
          <div className="plan-card__price">{displayPrice}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, alignItems: "flex-start", marginBottom: 8 }}>
            <span style={{ background: "#F97316", color: "#fff", borderRadius: 6, padding: "3px 10px", fontSize: 11, fontWeight: 800, letterSpacing: 0.3 }}>
              {tr("-50% OFF", "-50% OFF")}
            </span>
            {plan.couponLabel && (
              <span style={{
                background: isLastCoupon ? "rgba(180,30,30,0.25)" : "rgba(255,255,255,0.06)",
                border: `1px solid ${isLastCoupon ? "rgba(240,80,80,0.4)" : "rgba(255,255,255,0.14)"}`,
                color: isLastCoupon ? "#f87171" : "rgba(255,255,255,0.65)",
                borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 700,
                display: "flex", alignItems: "center", gap: 4,
              }}>
                🎟️ {plan.couponLabel}
              </span>
            )}
          </div>
        </>
      )}

      <ul className="plan-card__features">
        {displayFeatures.map((f, j) => <li key={j}>{f}</li>)}
      </ul>
      <div className="plan-card__activity">
        <span className="plan-card__activity-dot" />
        <span className="plan-card__activity-text">
          {minutesAgo === 1
            ? tr("Last purchased 1 minute ago", "Última compra hace 1 minuto")
            : tr(`Last purchased ${minutesAgo} minutes ago`, `Última compra hace ${minutesAgo} minutos`)}
        </span>
      </div>
      <button className={`plan-card__btn${isNichado ? " plan-card__btn--nichado" : ""}`} onClick={() => { track("plan_clicked", { plan_name: plan.name, plan_index: index, total_followers: plan.total, type: isNichado ? "nichado" : "aleatorio", niche: isNichado ? niche : null }); onOpen(index); }}>
        {plan.buttonText ?? (index === 0
          ? (isNichado ? `${nicheMeta.emoji} ${tr("Get my followers in 24h →", "Obtener mis seguidores en 24h →")}` : tr("Get my followers in 24h →", "Obtener mis seguidores en 24h →"))
          : (isNichado ? `${nicheMeta.emoji} ${tr(`Get my ${niche} followers in 24h →`, `Obtener mis seguidores de ${niche} en 24h →`)}` : tr("Get my followers in 24h →", "Obtener mis seguidores en 24h →")))}
      </button>
    </div>
  );
}

function Testimonials({ ctx }: { ctx?: UserCtx | null }) {
  const isNichado = ctx?.type === "nichado";
  const pageConfig = getNichePageConfig(ctx?.niche);
  const nicheMeta = getNicheMeta(ctx?.niche);

  const genericTestimonials = [
    {
      avatar: "https://i.pinimg.com/236x/e9/35/9f/e9359f176da4d6107833971cda0a5bd1.jpg",
      name: "Juliana Costa",
      username: "@ju.costa.fit",
      badge: "Elite Package",
      text: "Best investment I ever made for my profile! I bought the 10k Elite package and the results were incredible. The followers are super engaged and my reach grew a lot. Brands started contacting me! 🔥",
      likes: "2.1k", comments: "456", followers: "+10,000 followers", date: "3 days ago",
    },
    {
      avatar: "https://i.postimg.cc/xj540NzG/118560096-604735490186298-7783719551502278917-n.jpg",
      name: "Carlos Mendes",
      username: "@carlos.fotografia",
      badge: "Professional Package",
      text: "Awesome! I bought the Professional package and received all 5k followers really fast. They're all real, they like and comment on photos. The support is great too! Highly recommend! 📸✨",
      likes: "876", comments: "234", followers: "+5,000 followers", date: "1 week ago",
    },
    {
      avatar: "https://i.redd.it/b868b89e9rj91.jpg",
      name: "Ana Silva",
      username: "@ana.silva",
      badge: "Premium Package",
      text: "Best service I've ever used! I bought the 20k package and in less than 24h I was already receiving followers. All real and active. My photos get so many more likes now! Strongly recommend! 🚀",
      likes: "1.2k", comments: "328", followers: "+20,000 followers", date: "2 days ago",
    },
  ];

  const testimonials = isNichado ? pageConfig.testimonials : genericTestimonials;
  const sectionTag = isNichado ? `Testimonials from ${ctx?.niche || "Niche"} Creators` : "Testimonials";
  const sectionTitle = isNichado
    ? `What ${ctx?.niche || "content"} creators are saying`
    : "See what our customers are saying";
  const sectionSub = isNichado
    ? `Real results from ${ctx?.niche ? `${ctx.niche} content creators` : "people who bought niche followers"} who transformed their Instagram`
    : "Real results from people who already bought from us and transformed their Instagram";

  return (
    <section className={`section testimonials${isNichado ? " testimonials--nichado" : ""}`} id="depoimentos">
      <div className="container">
        <div className="section__header reveal">
          <span className={`section__tag${isNichado ? " section__tag--nichado" : ""}`}>{sectionTag}</span>
          {isNichado && (
            <div className="testimonials__niche-header">
              <span className="testimonials__niche-emoji">{nicheMeta.emoji}</span>
            </div>
          )}
          <h2 className="section__title">{sectionTitle}</h2>
          <p className="section__sub">{sectionSub}</p>
        </div>
        <div className="testimonials__grid">
          {testimonials.map((t, i) => (
            <div key={i} className={`testimonial-card${isNichado ? " testimonial-card--nichado" : ""} reveal`} style={{ transitionDelay: `${i * 0.07}s` }}>
              <div className="testimonial-card__header">
                <img src={t.avatar} alt={t.name} className="testimonial-card__avatar" />
                <div>
                  <div className="testimonial-card__name">{t.name}</div>
                  <div className="testimonial-card__username">{t.username}</div>
                </div>
                <div className="testimonial-card__badge">{t.badge}</div>
              </div>
              <div className="testimonial-card__stars">★★★★★</div>
              <p className="testimonial-card__text">{t.text}</p>
              <div className="testimonial-card__meta">
                <span>❤️ {t.likes}</span>
                <span>💬 {t.comments}</span>
                <span>{t.followers}</span>
                <span className="testimonial-card__date">{t.date}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Guarantees() {
  const items = [
    { label: tr("Zero account risk", "Cero riesgo para tu cuenta"), sub: tr("We never log into your account", "Nunca iniciamos sesión en tu cuenta") },
    { label: tr("24h delivery", "Entrega en 24h"), sub: tr("Starts right after payment", "Empieza justo después del pago") },
    { label: tr("30-day refill", "Recarga de 30 días"), sub: tr("Free replacements if any drop", "Reposición gratuita si caen") },
    { label: tr("Real, active accounts", "Cuentas reales y activas"), sub: tr("No bots — verifiable profiles", "Sin bots — perfiles verificables") },
    { label: tr("No password ever", "Sin contraseña nunca"), sub: tr("Just your public @username", "Solo tu @usuario público") },
    { label: tr("Secure checkout", "Pago seguro"), sub: "Visa · Mastercard · Amex" },
  ];

  return (
    <section className="trustbar-section reveal">
      <div className="trustbar-eyebrow">// {tr("WHY CREATORS TRUST INSTAPOP", "POR QUÉ LOS CREADORES CONFÍAN EN INSTAPOP")}</div>

      <div className="trustbar-grid">
        {items.map((item, i) => (
          <div key={i} className="trustbar-item">
            <div className="trustbar-check" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </div>
            <div className="trustbar-content">
              <div className="trustbar-label">{item.label}</div>
              <div className="trustbar-sub">{item.sub}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    number: "01",
    question: "Will it actually arrive? Is this a scam?",
    answer:
      "Yes, it arrives — every single time. We've delivered to over 12,000 creators with a 100% completion rate. Followers start arriving within 24 hours after you complete the order form. If anything goes wrong, you have a 30-day money-back guarantee.",
  },
  {
    number: "02",
    question: "Are these real followers or just bots?",
    answer:
      "100% real, active accounts. No bots, no empty profiles, no random letters as usernames. We hand-pick accounts from a network of real people. You can verify yourself — open any new follower's profile after delivery and you'll see real bios, real posts, real activity.",
  },
  {
    number: "03",
    question: "Will my Instagram account get banned or shadowbanned?",
    answer:
      "No. We never touch your account. We don't log in, we don't ask for permissions, we don't use any automation that could trigger Instagram's anti-spam system. Followers are added externally through real accounts. Zero risk of ban.",
  },
  {
    number: "04",
    question: "What if my followers drop after delivery?",
    answer:
      "We've got you covered. Every plan comes with a 30-day refill guarantee — if any followers drop within 30 days, we replace them for free. Just contact us with your @username and we handle the rest. No questions, no fees.",
  },
  {
    number: "05",
    question: "Do I need to give you my Instagram password?",
    answer:
      "Never. We only ask for your @username — that's it. We don't need access to your account, we don't need permissions, we don't connect via Instagram Login. Your account stays 100% yours, always.",
  },
  {
    number: "06",
    question: "Is this a subscription? Will I be charged again?",
    answer:
      "No. One-time payment, period. No subscriptions, no recurring charges, no hidden fees. You pay once, get your followers, and you're done. No surprises on your card next month.",
  },
];

function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const answerRefs = useRef<(HTMLDivElement | null)[]>([]);

  const faqItems = [
    {
      number: "01",
      question: tr("Will it actually arrive? Is this a scam?", "¿Realmente llegará? ¿Es una estafa?"),
      answer: tr("Yes, it arrives — every single time. We've delivered to over 12,000 creators with a 100% completion rate. Followers start arriving within 24 hours after you complete the order form. If anything goes wrong, you have a 30-day money-back guarantee.", "Sí, llega — absolutamente siempre. Hemos entregado a más de 12,000 creadores con una tasa de éxito del 100%. Los seguidores comienzan a llegar en 24 horas después de completar el formulario. Si algo sale mal, tienes una garantía de devolución de 30 días."),
    },
    {
      number: "02",
      question: tr("Are these real followers or just bots?", "¿Son seguidores reales o solo bots?"),
      answer: tr("100% real, active accounts. No bots, no empty profiles, no random letters as usernames. We hand-pick accounts from a network of real people. You can verify yourself — open any new follower's profile after delivery and you'll see real bios, real posts, real activity.", "100% cuentas reales y activas. Sin bots, sin perfiles vacíos, sin nombres de usuario de letras aleatorias. Seleccionamos cuentas de una red de personas reales. Puedes verificarlo tú mismo — abre el perfil de cualquier nuevo seguidor después de la entrega y verás bios reales, publicaciones reales, actividad real."),
    },
    {
      number: "03",
      question: tr("Will my Instagram account get banned or shadowbanned?", "¿Mi cuenta de Instagram será baneada o shadowbaneada?"),
      answer: tr("No. We never touch your account. We don't log in, we don't ask for permissions, we don't use any automation that could trigger Instagram's anti-spam system. Followers are added externally through real accounts. Zero risk of ban.", "No. Nunca tocamos tu cuenta. No iniciamos sesión, no pedimos permisos, no usamos ninguna automatización que pueda activar el sistema anti-spam de Instagram. Los seguidores se agregan externamente a través de cuentas reales. Cero riesgo de baneo."),
    },
    {
      number: "04",
      question: tr("What if my followers drop after delivery?", "¿Qué pasa si mis seguidores caen después de la entrega?"),
      answer: tr("We've got you covered. Every plan comes with a 30-day refill guarantee — if any followers drop within 30 days, we replace them for free. Just contact us with your @username and we handle the rest. No questions, no fees.", "Te tenemos cubierto. Cada plan incluye una garantía de recarga de 30 días — si algún seguidor cae en 30 días, los reponemos gratis. Solo contáctanos con tu @usuario y nosotros nos encargamos del resto. Sin preguntas, sin costos."),
    },
    {
      number: "05",
      question: tr("Do I need to give you my Instagram password?", "¿Necesito darte mi contraseña de Instagram?"),
      answer: tr("Never. We only ask for your @username — that's it. We don't need access to your account, we don't need permissions, we don't connect via Instagram Login. Your account stays 100% yours, always.", "Nunca. Solo pedimos tu @usuario — eso es todo. No necesitamos acceso a tu cuenta, no necesitamos permisos, no nos conectamos via Instagram Login. Tu cuenta sigue siendo 100% tuya, siempre."),
    },
    {
      number: "06",
      question: tr("Is this a subscription? Will I be charged again?", "¿Es una suscripción? ¿Me cobrarán de nuevo?"),
      answer: tr("No. One-time payment, period. No subscriptions, no recurring charges, no hidden fees. You pay once, get your followers, and you're done. No surprises on your card next month.", "No. Pago único, punto. Sin suscripciones, sin cargos recurrentes, sin tarifas ocultas. Pagas una vez, obtienes tus seguidores, y listo. Sin sorpresas en tu tarjeta el próximo mes."),
    },
  ];

  const toggle = (i: number) => {
    const willOpen = openIndex !== i;
    if (willOpen) track("faq_opened", { index: i, question: faqItems[i]?.question });
    setOpenIndex(willOpen ? i : null);
  };

  return (
    <section className="faq-section reveal" id="faq">
      <div className="faq-header">
        <h2 className="faq-title">
          {tr("Still have doubts?", "¿Todavía tienes dudas?")} <em>{tr("We get it.", "Te entendemos.")}</em>
        </h2>
        <p className="faq-subtitle">
          {tr("Here are the 6 questions everyone asks before buying. Real answers — no fluff.", "Estas son las 6 preguntas que todos hacen antes de comprar. Respuestas reales — sin rodeos.")}
        </p>
      </div>
      <div className="faq-list">
        {faqItems.map((item, i) => (
          <div key={item.number} className={`faq-item${openIndex === i ? " open" : ""}`}>
            <button className="faq-summary" onClick={() => toggle(i)} aria-expanded={openIndex === i}>
              <span className="faq-number">{item.number}</span>
              <span className="faq-icon faq-icon--question" aria-hidden="true">❓</span>
              <span className="faq-question">{item.question}</span>
              <span className="faq-toggle" aria-hidden="true">+</span>
            </button>
            <div
              className="faq-answer-wrap"
              ref={(el) => { answerRefs.current[i] = el; }}
              style={{ maxHeight: openIndex === i ? (answerRefs.current[i]?.scrollHeight ?? 240) + "px" : "0" }}
            >
              <div className="faq-answer">
                <span className="faq-icon faq-icon--answer" aria-hidden="true">✅</span>
                <p>{item.answer}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CtaFinal() {
  const smoothScroll = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    track("cta_clicked", { location: "cta_final", target: "#planos" });
    const el = document.querySelector("#planos");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className="cta-final">
      <div className="cta-final__orb cta-final__orb--1" />
      <div className="cta-final__orb cta-final__orb--2" />
      <div className="container cta-final__inner">
        <h2>{tr("Ready to grow on Instagram?", "¿Listo para crecer en Instagram?")}</h2>
        <p>{tr("Join over 50,000 happy customers who have already transformed their profiles", "Únete a más de 50,000 clientes felices que ya transformaron sus perfiles")}</p>
        <a href="#planos" className="btn btn--white btn--lg" onClick={smoothScroll}>{tr("Get my followers now →", "Obtener mis seguidores ahora →")}</a>
      </div>
    </section>
  );
}

// ===== GUARANTEE SEAL =====
function GuaranteeSeal() {
  return (
    <div className="guarantee-seal">
      <div className="guarantee-seal__inner">
        <div className="guarantee-seal__badge">
          <div className="guarantee-seal__icon">🛡️</div>
          <div className="guarantee-seal__text">
            <strong>{tr("30-Day Guarantee", "Garantía de 30 Días")}</strong>
            <span>{tr("Guaranteed refill or full refund", "Recarga garantizada o reembolso total")}</span>
          </div>
        </div>
        <div className="guarantee-seal__items">
          <div className="guarantee-seal__item"><span>✅</span> {tr("Zero risk", "Cero riesgo")}</div>
          <div className="guarantee-seal__item"><span>✅</span> {tr("Refund in 24h", "Reembolso en 24h")}</div>
          <div className="guarantee-seal__item"><span>✅</span> {tr("No questions asked", "Sin preguntas")}</div>
        </div>
      </div>
    </div>
  );
}

// ===== LIVE ORDER COUNTER =====
function LiveOrderCounter() {
  const [count, setCount] = useState(() => Math.floor(Math.random() * 25) + 38);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    const tick = () => {
      const delay = Math.random() * 60000 + 30000; // 30-90s
      setTimeout(() => {
        setCount(n => {
          const inc = Math.floor(Math.random() * 2) + 1;
          setPulse(true);
          setTimeout(() => setPulse(false), 800);
          return n + inc;
        });
        tick();
      }, delay);
    };
    tick();
  }, []);

  return (
    <div className={`live-orders${pulse ? " live-orders--pulse" : ""}`}>
      <span className="live-orders__dot" />
      <span className="live-orders__text">
        <strong>{count} {tr("people", "personas")}</strong> {tr("purchased in the last 2 hours", "compraron en las últimas 2 horas")}
      </span>
      <span className="live-orders__badge">LIVE</span>
    </div>
  );
}

// ===== META ADS COMPARISON =====
function MetaAdsComparison({ ctx, tenKPrice }: { ctx: UserCtx; tenKPrice?: string }) {
  const isNichado = ctx.type === "nichado";
  const elitePrice = tenKPrice ?? (isNichado ? triplePrice("$34.90") : "$34.90");
  const metaPrice = "$800+";

  return (
    <div className="meta-comparison reveal">
      <div className="meta-comparison__label">💡 Why not use Meta Ads?</div>
      <div className="meta-comparison__row">
        <div className="meta-comparison__col meta-comparison__col--meta">
          <div className="meta-comparison__source">Meta Ads</div>
          <div className="meta-comparison__price">{metaPrice}</div>
          <div className="meta-comparison__sub">for 10,000 followers</div>
          <div className="meta-comparison__tags">
            <span>⏳ Uncertain results</span>
            <span>🎲 Generic audience</span>
            <span>🔧 Requires setup</span>
          </div>
        </div>
        <div className="meta-comparison__vs">VS</div>
        <div className="meta-comparison__col meta-comparison__col--viralbr">
          <div className="meta-comparison__source">Follow-me</div>
          <div className="meta-comparison__price">{elitePrice}</div>
          <div className="meta-comparison__sub">for 10,000 followers</div>
          <div className="meta-comparison__tags">
            <span>⚡ Delivery in 24h</span>
            <span>✅ 100% real followers</span>
            <span>✅ Zero setup</span>
          </div>
        </div>
      </div>
      <div className="meta-comparison__saving">
        You save up to <strong>{metaPrice}</strong> per 10,000 followers
      </div>
    </div>
  );
}

// ===== NICHE ROI SECTION =====
function NicheROISection({ ctx }: { ctx: UserCtx }) {
  const niche = ctx.niche || "your niche";
  const nicheMeta = getNicheMeta(ctx.niche);
  const roi = getNicheROI(ctx.niche);
  const elitePrice = triplePrice("$34.90");

  return (
    <section className="niche-roi section">
      <div className="container">
        <div className="section__header reveal">
          <span className="section__tag section__tag--nichado">{nicheMeta.emoji} ROI Calculator</span>
          <h2 className="section__title">How much will you <span style={{ color: "#22c55e" }}>earn</span> with {niche} followers?</h2>
          <p className="section__sub">See the real return our {niche} customers are getting</p>
        </div>
        <div className="niche-roi__card reveal">
          <div className="niche-roi__equation">
            <div className="niche-roi__block niche-roi__block--invest">
              <div className="niche-roi__block-label">Your investment</div>
              <div className="niche-roi__block-value">{elitePrice}</div>
              <div className="niche-roi__block-sub">10,000 {niche} followers</div>
            </div>
            <div className="niche-roi__arrow">→</div>
            <div className="niche-roi__block niche-roi__block--return">
              <div className="niche-roi__block-label">Your estimated return</div>
              <div className="niche-roi__block-value niche-roi__block-value--green">{roi.value}</div>
              <div className="niche-roi__block-sub">per {roi.period} with {roi.action}</div>
            </div>
          </div>
          <div className="niche-roi__example">
            <span>{nicheMeta.emoji}</span>
            <p><strong>Real example:</strong> {roi.example}</p>
          </div>
          <div className="niche-roi__meta-compare">
            <span>📊</span>
            <p>The same result via Meta Ads would cost <strong>{roi.metaAdsCost}</strong> — with Follow-me you invest <strong>{elitePrice}</strong> and get results in 24h</p>
          </div>
          <div className="niche-roi__roi-badge">
            <span className="niche-roi__roi-label">Guaranteed result</span>
            <span className="niche-roi__roi-value">in up to 24h ⚡</span>
          </div>
        </div>
      </div>
    </section>
  );
}


function NicheInstagramProfile({ ctx }: { ctx: UserCtx }) {
  const profile = ctx.profile;
  const niche = ctx.niche || "your niche";
  const nicheMeta = getNicheMeta(ctx.niche);
  const pageConfig = getNichePageConfig(ctx.niche);

  if (!profile) return null;

  const currentFollowers = profile.follower_count ?? 0;
  const addFollowers = 10000;
  const afterFollowers = currentFollowers + addFollowers;

  const highlights = [
    { icon: nicheMeta.emoji, label: niche },
    { icon: "🔥", label: "Trending" },
    { icon: "💫", label: "Collabs" },
    { icon: "📸", label: "Content" },
    { icon: "⭐", label: "Favorites" },
  ];

  return (
    <section className="niche-ig-profile section">
      <div className="container">
        <div className="section__header reveal">
          <span className="section__tag section__tag--nichado">{nicheMeta.emoji} Your profile + followers</span>
          <h2 className="section__title">See how <span style={{ color: "var(--accent)" }}>@{profile.username}</span> will look</h2>
          <p className="section__sub">{niche} niche followers arriving on your profile in up to 24h</p>
        </div>

        <div className="niche-ig-profile__card reveal">
          {/* Instagram-like header */}
          <div className="niche-ig-profile__top-bar">
            <span className="niche-ig-profile__lock">🔒</span>
            <span className="niche-ig-profile__url">instagram.com/{profile.username}</span>
            <div className="niche-ig-profile__menu">⋯</div>
          </div>

          {/* Profile content */}
          <div className="niche-ig-profile__body">
            {/* Avatar + stats row */}
            <div className="niche-ig-profile__info-row">
              <div className="niche-ig-profile__avatar-wrap">
                <div className="niche-ig-profile__avatar-ring">
                  {profile.profile_pic_url ? (
                    <img
                      src={`/api/instagram/image-proxy?url=${encodeURIComponent(profile.profile_pic_url)}`}
                      alt={profile.username}
                      className="niche-ig-profile__avatar-img"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                    />
                  ) : (
                    <div className="niche-ig-profile__avatar-fallback">{(profile.username || "U")[0].toUpperCase()}</div>
                  )}
                </div>
              </div>
              <div className="niche-ig-profile__stats">
                <div className="niche-ig-profile__stat">
                  <strong>{formatCount(profile.media_count ?? 0)}</strong>
                  <span>posts</span>
                </div>
                <div className="niche-ig-profile__stat niche-ig-profile__stat--after">
                  <strong className="niche-ig-profile__stat-after">{formatCount(afterFollowers)}</strong>
                  <span>followers <span className="niche-ig-profile__stat-badge">+{formatCount(addFollowers)} {nicheMeta.emoji}</span></span>
                </div>
                <div className="niche-ig-profile__stat">
                  <strong>{formatCount(profile.following_count ?? 0)}</strong>
                  <span>following</span>
                </div>
              </div>
            </div>

            {/* Bio */}
            <div className="niche-ig-profile__bio">
              <div className="niche-ig-profile__name">{profile.full_name || profile.username} {nicheMeta.emoji}</div>
              {profile.biography && <p className="niche-ig-profile__bio-text">{profile.biography}</p>}
              {profile.external_url && (
                <a className="niche-ig-profile__link">🔗 {profile.external_url.replace(/https?:\/\//, "").slice(0, 30)}</a>
              )}
              <div className="niche-ig-profile__category">{pageConfig.featuresLabel}</div>
            </div>

            {/* Action buttons */}
            <div className="niche-ig-profile__actions">
              <button className="niche-ig-profile__btn niche-ig-profile__btn--follow">Following ✓</button>
              <button className="niche-ig-profile__btn">Message</button>
              <button className="niche-ig-profile__btn niche-ig-profile__btn--icon">▾</button>
            </div>

            {/* Highlights */}
            <div className="niche-ig-profile__highlights">
              {highlights.map((h, i) => (
                <div key={i} className="niche-ig-profile__highlight">
                  <div className="niche-ig-profile__highlight-ring">
                    <span>{h.icon}</span>
                  </div>
                  <span className="niche-ig-profile__highlight-label">{h.label}</span>
                </div>
              ))}
            </div>

            {/* Post grid (using niche images) */}
            <div className="niche-ig-profile__grid">
              {pageConfig.images.slice(0, 9).map((src, i) => (
                <div key={i} className="niche-ig-profile__post">
                  <img src={src} alt="post" loading="lazy" />
                  {i === 0 && <div className="niche-ig-profile__post-badge">📍 {niche}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Before/After comparison */}
        <div className="niche-ig-profile__compare reveal">
          <div className="niche-ig-profile__compare-card niche-ig-profile__compare-card--before">
            <div className="niche-ig-profile__compare-label">BEFORE</div>
            <div className="niche-ig-profile__compare-num">{formatCount(currentFollowers)}</div>
            <div className="niche-ig-profile__compare-sub">followers today</div>
            <div className="niche-ig-profile__compare-bar niche-ig-profile__compare-bar--before" />
          </div>
          <div className="niche-ig-profile__compare-arrow">
            <span>→</span>
            <span className="niche-ig-profile__compare-plus">+{formatCount(addFollowers)} {nicheMeta.emoji}</span>
          </div>
          <div className="niche-ig-profile__compare-card niche-ig-profile__compare-card--after">
            <div className="niche-ig-profile__compare-label">AFTER</div>
            <div className="niche-ig-profile__compare-num">{formatCount(afterFollowers)}</div>
            <div className="niche-ig-profile__compare-sub">{niche} followers!</div>
            <div className="niche-ig-profile__compare-bar niche-ig-profile__compare-bar--after" />
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer({ onReset }: { onReset?: () => void }) {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <a href="#" className="logo" style={{ padding: 0, background: "none" }}>
          <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 44, width: "auto", display: "block" }} />
        </a>
        <p className="footer__desc">Instagram growth specialists.</p>
        <a
          href="https://www.instagram.com/app.followme.oficial"
          target="_blank"
          rel="noopener noreferrer"
          className="footer__ig-link"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
          Follow us on Instagram
        </a>
        <p className="footer__copy">© 2025 Follow-me. All rights reserved.</p>
      </div>
    </footer>
  );
}

export default function App() {
  const geo = useUserGeo();
  const [location, setLocation] = useUtmLocation();
  const forcedType: "aleatorio" | "nichado" | null =
    location === "/real" ? "aleatorio" :
    location === "/niche" ? "nichado" : null;

  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [dynamicPlans, setDynamicPlans] = useState<typeof plans | null>(null);
  const effectivePlans = dynamicPlans ?? plans;

  useEffect(() => {
    interface ApiEntry {
      name: string; followers: string; bonus: string; total: string;
      adjText: string; oldPrice: string; price: string; wasPrice: string;
      couponSoldOut: boolean; couponLabel: string; features: string[];
      buttonText: string; checkoutLink: string; hidden: boolean;
      isPopular: boolean; bestOffer: boolean; isComparison: boolean;
    }
    async function loadPlans() {
      try {
        const [rn, rni] = await Promise.all([
          fetch("/api/admin/plan-config?frontType=normal"),
          fetch("/api/admin/plan-config?frontType=niche"),
        ]);
        if (!rn.ok || !rni.ok) return;
        const [dn, dni] = await Promise.all([rn.json(), rni.json()]) as [{ plans: ApiEntry[] }, { plans: ApiEntry[] }];
        const normal = dn.plans;
        const niche = dni.plans;
        if (!Array.isArray(normal) || !Array.isArray(niche)) return;
        const merged = normal.map((np, i) => {
          const nn = niche[i];
          return {
            name: np.name, followers: np.followers, bonus: np.bonus, total: np.total,
            oldPrice: np.oldPrice, price: np.price,
            wasPrice: np.wasPrice || undefined,
            couponSoldOut: np.couponSoldOut,
            couponLabel: np.couponLabel || undefined,
            features: np.features, hidden: np.hidden,
            nichadoHidden: nn?.hidden,
            checkoutLink: np.checkoutLink,
            nichadoCheckoutLink: nn?.checkoutLink ?? np.checkoutLink,
            isPopular: np.isPopular, bestOffer: np.bestOffer, isComparison: np.isComparison,
            nichadoPrice: nn?.price && nn.price !== np.price ? nn.price : undefined,
            nichadoOldPrice: nn?.oldPrice && nn.oldPrice !== np.oldPrice ? nn.oldPrice : undefined,
            adjText: np.adjText || undefined,
            buttonText: np.buttonText || undefined,
          } as unknown as typeof plans[0];
        });
        setDynamicPlans(merged as unknown as typeof plans);
      } catch { /* keep hardcoded fallback */ }
    }
    void loadPlans();
  }, []);

  const [quizInitialStep, setQuizInitialStep] = useState<1 | 2>(1);
  const [userCtx, setUserCtx] = useState<UserCtx | null>(() => {
    const path = window.location.pathname;

    // Root path always shows quiz from scratch (back-nav from /real or /niche resets)
    if (path === "/") {
      sessionStorage.removeItem(QUIZ_KEY);
      sessionStorage.removeItem("selectedNiche");
      sessionStorage.removeItem("igProfile");
      return null;
    }

    const urlType: "aleatorio" | "nichado" | null =
      path === "/real" ? "aleatorio" :
      path === "/niche" ? "nichado" : null;

    const type = sessionStorage.getItem(QUIZ_KEY) as "aleatorio" | "nichado" | null;
    const niche = sessionStorage.getItem("selectedNiche") || undefined;
    const profileRaw = sessionStorage.getItem("igProfile");
    const profile = profileRaw ? JSON.parse(profileRaw) as InstagramProfile : null;

    if (urlType) {
      // Only skip the quiz if BOTH the saved type matches AND we have a profile.
      // Otherwise return null so IntroQuiz mounts at Step 2 to collect the @.
      if (type === urlType && profile) {
        return {
          type: urlType,
          niche: urlType === "nichado" ? (niche || "Geral") : undefined,
          profile,
        };
      }
      return null;
    }

    if (!type || (type !== "aleatorio" && type !== "nichado")) return null;
    return { type, niche, profile };
  });

  // Navigating back to / (browser back, footer reset, etc) wipes everything so
  // the quiz reappears with the choice cards fresh.
  useEffect(() => {
    if (location === "/") {
      sessionStorage.removeItem(QUIZ_KEY);
      sessionStorage.removeItem("selectedNiche");
      sessionStorage.removeItem("igProfile");
      setUserCtx(null);
      setQuizInitialStep(1);
    }
  }, [location]);

  const openModal = useCallback((i: number) => {
    setActivePlan(effectivePlans[i]);
    document.body.style.overflow = "hidden";
  }, [effectivePlans]);

  const closeModal = useCallback(() => {
    setActivePlan(null);
    document.body.style.overflow = "";
  }, []);

  const handleQuizDone = useCallback((ctx: UserCtx) => {
    setUserCtx(ctx);
  }, []);

  const handleReset = useCallback(() => {
    // The location effect handles sessionStorage cleanup + setUserCtx(null)
    setLocation("/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [setLocation]);

  useRevealObserver();
  usePageTracking();

  useEffect(() => { detectAndSetLang(); }, []);

  // Scroll-depth tracking: emit page_scroll once per 25/50/75/100% threshold per page mount.
  useEffect(() => {
    const fired = new Set<number>();
    const onScroll = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop;
      const viewport = window.innerHeight;
      const total = doc.scrollHeight - viewport;
      if (total <= 0) return;
      const pct = Math.min(100, Math.max(0, (scrollTop / total) * 100));
      [25, 50, 75, 100].forEach((t) => {
        if (pct >= t && !fired.has(t)) {
          fired.add(t);
          track("scroll_depth", { milestone: t });
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [location]);

  // /real or /niche without a collected profile → mount quiz at Step 2 with the type pre-selected.
  // Step 2 collects the @; for /real it finishes immediately, for /niche it advances to Step 3.
  // Distinct key per forced route forces a fresh mount when navigating from "/" → "/real" or "/niche",
  // so useState initializers re-run and the quiz actually advances to Step 2.
  if (forcedType && !userCtx) {
    return (
      <IntroQuiz
        key={`forced-${forcedType}`}
        onDone={handleQuizDone}
        initialStep={2}
        initialSelectedCard={forcedType}
        geo={geo}
      />
    );
  }

  if (!userCtx) {
    return <IntroQuiz key="root" onDone={handleQuizDone} geo={geo} />;
  }

  const isNichado = userCtx.type === "nichado";

  return (
    <>
      <Header onBack={handleReset} />
      <Hero onOpenPlan={openModal} ctx={userCtx} geo={geo} plans={effectivePlans} />
      {isNichado && <NicheInstagramProfile ctx={userCtx} />}
      <HowItWorks />
      <Benefits ctx={userCtx} />
      {isNichado && <NicheROISection ctx={userCtx} />}
      <Plans onOpen={openModal} ctx={userCtx} plans={effectivePlans} />
      <Testimonials ctx={userCtx} />
      <Guarantees />
      <FAQ />
      <CtaFinal />
      <Footer onReset={handleReset} />
      <Modal plan={activePlan} onClose={closeModal} ctx={userCtx} />
      {forcedType === null && <SocialProofToast ctx={userCtx} />}
    </>
  );
}
