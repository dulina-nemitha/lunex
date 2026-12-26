// Creates (or resets) the "lunexdemo" café account in Supabase, so there is
// always a fully filled-in business page to log in to and check the dashboard.
//
//   LUNEX_DEMO_PASSWORD=... npm run seed:demo
//
// Running it again puts the content back to this sample. Views are left alone.
// The password is never stored here: only its SHA-256 hash is sent, the same
// way the sign-up form does it.
import { createHash } from "node:crypto";

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env (see .env.example).");
  process.exit(1);
}
const USERNAME = "lunexdemo";

const password = process.env.LUNEX_DEMO_PASSWORD;
if (!password || password.length < 4) {
  console.error("Set LUNEX_DEMO_PASSWORD (at least 4 characters) to seed the demo account.");
  process.exit(1);
}

// Image paths are relative, so they load from whichever host serves the app.
const row = {
  username: "lunexdemo",
  pass_hash: createHash("sha256").update(password).digest("hex"),
  account_type: "business",
  display_name: "Saffron & Steam",
  title: "Specialty café · Since 2019",
  bio: "Small-batch coffee, all-day brunch and house-made pastries. Tap a star to tell us how we did.",
  avatar_url: "assets/demo/cafe-logo.svg",
  cover_photo_url: "assets/demo/cafe-interior.jpg",
  phone: "+94 11 234 5678",
  email: "hello@example.com",
  website: "lunexnfc.com",
  google_review_url: "https://lunexnfc.com",
  address: "42 Flower Road, Colombo 07",
  opening_hours: "Mon–Fri: 7am–9pm\nSat: 8am–10pm\nSun: 8am–6pm",
  line_art: "waves",
  business_category: "cafe",
  menu_items: [
    { id: "m1", category: "Coffee", name: "Cortado", price: "LKR 950", desc: "Double ristretto, steamed milk", photo: "assets/demo/cortado.jpg" },
    { id: "m2", category: "Coffee", name: "Iced Caramel Espresso", price: "LKR 1,250", desc: "Over ice with salted caramel", photo: "assets/demo/iced-caramel-espresso.jpg" },
    { id: "m3", category: "Kitchen", name: "Truffle Mushroom Toast", price: "LKR 2,100", desc: "Sourdough, wild mushrooms, truffle oil", photo: "assets/demo/truffle-mushroom-toast.jpg" },
    { id: "m4", category: "Kitchen", name: "Herb Chicken Bowl", price: "LKR 2,400", desc: "Brown rice, greens, tahini", photo: "assets/demo/herb-chicken-bowl.jpg" },
    { id: "m5", category: "Bakery", name: "Almond Croissant", price: "LKR 1,100", desc: "Baked every morning", photo: "assets/demo/almond-croissant.jpg" },
    { id: "m6", category: "Bakery", name: "Basque Cheesecake", price: "LKR 1,300", desc: "Burnt top, soft centre", photo: "assets/demo/basque-cheesecake.jpg", soldOut: true },
  ],
  card_bg: "",
  card_font: "system",
  theme: "gold",
  button_style: "outline",
  links: [
    { id: "l1", type: "whatsapp", label: "WhatsApp orders", url: "94729999245" },
    { id: "l2", type: "instagram", label: "Instagram · @lunexnfc", url: "https://www.instagram.com/lunexnfc/" },
    { id: "l3", type: "wifi", label: "Guest Wi-Fi", url: "Saffron_Guest · Pass: flatwhite" },
    {
      __lunexMeta: true,
      data: {
        cardStyle: "obsidian", tapEffect: "pulse", avatarShape: "circle",
        statusText: "Walk-ins welcome", ctaLabel: "Reserve a table", ctaUrl: "https://lunexnfc.com",
        verifiedBadge: true, hideAvatar: false,
        analytics: { actions: {}, links: {} }, leads: [],
        menuPages: ["assets/demo/restaurant-interior.jpg"],
      },
    },
  ],
};


const api = `${SUPABASE_URL}/rest/v1/accounts`;
const headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  "Content-Type": "application/json",
  Prefer: "return=representation",
};

const found = await fetch(`${api}?username=eq.${USERNAME}&select=username`, { headers });
if (!found.ok) throw new Error(`Lookup failed: ${found.status} ${await found.text()}`);
const exists = (await found.json()).length > 0;

const res = exists
  ? await fetch(`${api}?username=eq.${USERNAME}`, { method: "PATCH", headers, body: JSON.stringify(row) })
  : await fetch(api, { method: "POST", headers, body: JSON.stringify({ ...row, views: 0 }) });
if (!res.ok) throw new Error(`${exists ? "Update" : "Insert"} failed: ${res.status} ${await res.text()}`);

console.log(`${exists ? "Reset" : "Created"} demo account "${USERNAME}". Log in at /, not by opening /${USERNAME} (that counts a view).`);
