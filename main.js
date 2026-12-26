(function () {
  "use strict";

  const LOGO_WHITE = "assets/lunex-logo.png";
  const LOGO_DARK = "assets/lunex-logo-dark.png";

  /* Set in partials/head.html from the VITE_SUPABASE_* build variables. */
  const ENV = /** @type {any} */ (window).LUNEX_ENV || {};
  const SUPABASE_URL = ENV.supabaseUrl;
  const SUPABASE_KEY = ENV.supabaseKey;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Which page of the marketing site this is (<body data-page>). Only the home
     page (index.html) also serves customer cards at /username. */
  const SITE_PAGE = (document.body && document.body.dataset.page) || "home";
  const SITE_PATH = SITE_PAGE === "home" ? "/" : location.pathname;

  /* Paths used by site pages (each one is a *.html file) and words that would look like
     ours. Nobody can sign up with these as a username. */
  const RESERVED_HANDLES = new Set([
    "products", "how-it-works", "business", "auto", "about", "faq", "contact",
    "index", "home", "pricing", "shop", "store", "login", "signin", "signup",
    "register", "dashboard", "admin", "account", "settings", "help", "support",
    "privacy", "terms", "legal", "blog", "news", "careers", "api", "assets",
    "fonts", "lunex", "lunexnfc", "lunex-auto", "solutions", "demo", "try",
  ]);

  /* ===================== helpers ===================== */
  /**
   * @param {string} s
   * @param {Document | Element} [r]
   */
  const $ = (s, r = document) => r.querySelector(s);

  /**
   * @param {string} s
   * @param {Document | Element} [r]
   */
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /**
   * @param {string} [s]
   */
  const esc = (s = "") =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c] || c
    );

  const uid = () => Math.random().toString(36).slice(2, 9);

  /**
   * @param {string} str
   */
  async function sha256(str) {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(str)
    );
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  /**
   * @param {string} msg
   */
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    window.setTimeout(() => t.remove(), 2600);
  }

  function currentBrandLogo() {
    return state.mode === "light" && state.route !== "public"
      ? LOGO_DARK
      : LOGO_WHITE;
  }

  /* ===================== Supabase REST & Storage ===================== */
  /**
   * @param {string} path
   * @param {RequestInit} [options]
   */
  async function sbFetch(path, options = {}) {
    return fetch(SUPABASE_URL + "/rest/v1/" + path, {
      ...options,
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  }

  /**
   * @param {Record<string, any>} row
   */
  function rowToAccount(row) {
    const rawLinks = Array.isArray(row.links) ? row.links : [];
    const metaEntry = rawLinks.find((x) => x && x.__lunexMeta);
    const cleanLinks = rawLinks.filter((x) => x && !x.__lunexMeta);
    const meta = (metaEntry && metaEntry.data) || {};

    return {
      username: row.username,
      passHash: row.pass_hash,
      accountType: row.account_type || "personal",
      displayName: row.display_name || "",
      title: row.title || "",
      bio: row.bio || "",
      avatarUrl: row.avatar_url || "",
      coverPhotoUrl: row.cover_photo_url || "",
      phone: row.phone || "",
      email: row.email || "",
      website: row.website || "",
      googleReviewUrl: row.google_review_url || "",
      address: row.address || "",
      openingHours: row.opening_hours || "",
      lineArt: row.line_art || "none",
      businessCategory: row.business_category || "",
      menuItems: row.menu_items || [],
      cardBg: row.card_bg || "",
      cardFont: row.card_font || "system",
      theme: row.theme || "copper",
      buttonStyle: row.button_style || "outline",
      links: cleanLinks,
      views: row.views || 0,
      cardStyle: meta.cardStyle || "obsidian",
      tapEffect: meta.tapEffect || "pulse",
      avatarShape: meta.avatarShape || "circle",
      statusText: meta.statusText || "",
      ctaLabel: meta.ctaLabel || "",
      ctaUrl: meta.ctaUrl || "",
      verifiedBadge: Boolean(meta.verifiedBadge),
      hideAvatar: Boolean(meta.hideAvatar),
      analytics:
        meta.analytics && typeof meta.analytics === "object"
          ? {
              actions: meta.analytics.actions || {},
              links: meta.analytics.links || {},
            }
          : { actions: {}, links: {} },
      leads: Array.isArray(meta.leads) ? meta.leads : [],
      menuPages: Array.isArray(meta.menuPages) ? meta.menuPages : [],
      offer: meta.offer && typeof meta.offer === "object" ? meta.offer : null,
    };
  }

  /**
   * @param {Record<string, any>} a
   */
  function accountToRow(a) {
    const cleanLinks = Array.isArray(a.links)
      ? a.links.filter((x) => x && !x.__lunexMeta)
      : [];
    const linksPayload = [
      ...cleanLinks,
      {
        __lunexMeta: true,
        data: {
          cardStyle: a.cardStyle || "obsidian",
          tapEffect: a.tapEffect || "pulse",
          avatarShape: a.avatarShape || "circle",
          statusText: a.statusText || "",
          ctaLabel: a.ctaLabel || "",
          ctaUrl: a.ctaUrl || "",
          verifiedBadge: Boolean(a.verifiedBadge),
          hideAvatar: Boolean(a.hideAvatar),
          analytics: a.analytics || { actions: {}, links: {} },
          leads: Array.isArray(a.leads) ? a.leads : [],
          menuPages: Array.isArray(a.menuPages) ? a.menuPages : [],
          ...(a.offer ? { offer: a.offer } : {}),
        },
      },
    ];

    return {
      username: a.username,
      pass_hash: a.passHash,
      account_type: a.accountType || "personal",
      display_name: a.displayName,
      title: a.title,
      bio: a.bio,
      avatar_url: a.avatarUrl,
      cover_photo_url: a.coverPhotoUrl || "",
      phone: a.phone,
      email: a.email,
      website: a.website,
      google_review_url: a.googleReviewUrl || "",
      address: a.address || "",
      opening_hours: a.openingHours || "",
      line_art: a.lineArt || "none",
      business_category: a.businessCategory || "",
      menu_items: a.menuItems || [],
      card_bg: a.cardBg || "",
      card_font: a.cardFont || "system",
      theme: a.theme,
      button_style: a.buttonStyle || "outline",
      links: linksPayload,
      views: a.views || 0,
    };
  }

  /**
   * @param {string} username
   */
  async function getAccount(username) {
    try {
      const res = await sbFetch(
        `accounts?username=eq.${encodeURIComponent(username)}&select=*`
      );
      if (!res.ok) return null;
      const rows = await res.json();
      return rows.length ? rowToAccount(rows[0]) : null;
    } catch (e) {
      console.error(e);
      return null;
    }
  }

  /**
   * @param {string} username
   */
  async function getAccountStrict(username) {
    let res;
    try {
      res = await sbFetch(
        `accounts?username=eq.${encodeURIComponent(username)}&select=*`
      );
    } catch (_e) {
      throw new Error(
        "Can't reach the database (network error). Check your connection and try again."
      );
    }
    if (!res.ok) {
      let detail = "";
      try {
        detail = (await res.text()).slice(0, 140);
      } catch (_e) {}
      throw new Error(
        `Database error (${res.status})${detail ? ": " + detail : ""}`
      );
    }
    const rows = await res.json();
    return rows.length ? rowToAccount(rows[0]) : null;
  }

  /**
   * @param {Record<string, any>} account
   */
  async function insertAccount(account) {
    const res = await sbFetch("accounts", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(accountToRow(account)),
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return true;
  }

  /**
   * @param {Record<string, any>} account
   * @param {{ keepalive?: boolean }} [opts]
   */
  async function updateAccount(account, opts = {}) {
    try {
      const res = await sbFetch(
        `accounts?username=eq.${encodeURIComponent(account.username)}`,
        {
          method: "PATCH",
          keepalive: Boolean(opts.keepalive),
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(accountToRow(account)),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        console.error("updateAccount failed:", errText);
        return { ok: false, error: errText };
      }
      return { ok: true };
    } catch (e) {
      console.error(e);
      return { ok: false, error: String(e) };
    }
  }

  /** Visitor saves run one after another. @type {Promise<any>} */
  let visitorSaves = Promise.resolve();

  /**
   * Saves something a visitor did (a view, a tap, a shared contact) on top of the
   * account as it is now. A card can stay open for hours, so writing back the copy
   * it loaded would undo whatever the owner has changed since.
   * @param {string} username
   * @param {(fresh: Record<string, any>) => void} change
   * @param {"views" | "links"} column "links" also holds analytics and leads
   * @returns {Promise<{ok: boolean}>}
   */
  function saveVisitorChange(username, change, column) {
    const run = visitorSaves.then(async () => {
      try {
        const fresh = await getAccountStrict(username);
        if (!fresh) return { ok: false };
        change(fresh);
        const res = await sbFetch(`accounts?username=eq.${encodeURIComponent(username)}`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ [column]: /** @type {any} */ (accountToRow(fresh))[column] }),
        });
        return { ok: res.ok };
      } catch (e) {
        console.error(e);
        return { ok: false };
      }
    });
    visitorSaves = run;
    return run;
  }

  /**
   * @param {Blob} fileOrBlob
   * @param {string} prefix
   * @param {string} extHint
   */
  async function uploadBlobToStorage(fileOrBlob, prefix, extHint) {
    const fileName = /** @type {File} */ (fileOrBlob).name || "";
    const ext =
      (extHint || (fileName ? fileName.split(".").pop() : "jpg") || "jpg")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${prefix}-${state.account.username}-${Date.now()}-${uid()}.${ext}`;
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/avatars/${path}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        "Content-Type": fileOrBlob.type || "image/jpeg",
        "x-upsert": "true",
      },
      body: fileOrBlob,
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
  }

  /**
   * @param {Blob | null} fileOrBlob
   * @param {string | ((url: string) => void)} targetField
   * @param {string} prefix
   * @param {string | null} statusSelector
   * @param {string} extHint
   */
  async function uploadImageFile(
    fileOrBlob,
    targetField,
    prefix,
    statusSelector,
    extHint
  ) {
    if (!fileOrBlob) return;
    if (fileOrBlob.size > 5 * 1024 * 1024) {
      toast("Please choose an image under 5MB.");
      return;
    }
    const status = statusSelector ? $(statusSelector) : null;
    if (status) status.textContent = "Uploading…";
    try {
      const url = await uploadBlobToStorage(fileOrBlob, prefix, extHint);
      if (typeof targetField === "function") {
        targetField(url);
      } else {
        state.account[targetField] = url;
      }
      renderPortal();
      await persist();
      toast("Photo updated.");
    } catch (e) {
      console.error(e);
      if (status) status.textContent = "";
      toast("Couldn't upload — make sure the 'avatars' bucket exists and is public.");
    }
  }

  /* ===================== Crop Tool ===================== */
  /**
   * @param {File} file
   * @param {string | ((url: string) => void)} targetField
   * @param {string} prefix
   * @param {string | null} statusSelector
   * @param {number} ratio
   * @param {"circle" | "rect"} shape
   */
  function openCropper(file, targetField, prefix, statusSelector, ratio, shape) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () =>
        buildCropModal(img, targetField, prefix, statusSelector, ratio, shape);
      img.src = String((ev.target && ev.target.result) || "");
    };
    reader.readAsDataURL(file);
  }

  /**
   * @param {HTMLImageElement} img
   * @param {string | ((url: string) => void)} targetField
   * @param {string} prefix
   * @param {string | null} statusSelector
   * @param {number} ratio
   * @param {"circle" | "rect"} shape
   */
  function buildCropModal(
    img,
    targetField,
    prefix,
    statusSelector,
    ratio,
    shape
  ) {
    const frameW = 300;
    const frameH = Math.round(frameW / ratio);
    const overlay = document.createElement("div");
    overlay.className = "crop-overlay";
    overlay.innerHTML = `
      <div class="crop-modal">
        <h3>Adjust photo</h3>
        <div class="crop-frame-wrap" style="width:${frameW}px;height:${frameH}px;">
          <canvas class="crop-canvas" width="${frameW}" height="${frameH}"></canvas>
          <div class="crop-mask ${shape === "circle" ? "circle" : ""}"></div>
        </div>
        <div class="crop-zoom-row">
          <span>−</span><input type="range" class="crop-zoom" min="1" max="3" step="0.01" value="1"><span>+</span>
        </div>
        <div class="crop-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-crop="cancel">Cancel</button>
          <button type="button" class="btn btn-primary btn-sm" data-crop="apply">Use photo</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const canvas = /** @type {HTMLCanvasElement} */ (
      overlay.querySelector(".crop-canvas")
    );
    const ctx = canvas.getContext("2d");
    const zoomInput = /** @type {HTMLInputElement} */ (
      overlay.querySelector(".crop-zoom")
    );

    const baseScale = Math.max(frameW / img.width, frameH / img.height);
    let scale = baseScale;
    let offX = 0;
    let offY = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    function clampOffsets() {
      const w = img.width * scale;
      const h = img.height * scale;
      const maxX = Math.max(0, (w - frameW) / 2);
      const maxY = Math.max(0, (h - frameH) / 2);
      offX = Math.min(maxX, Math.max(-maxX, offX));
      offY = Math.min(maxY, Math.max(-maxY, offY));
    }

    function draw() {
      if (!ctx) return;
      clampOffsets();
      ctx.clearRect(0, 0, frameW, frameH);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, frameW / 2 - w / 2 + offX, frameH / 2 - h / 2 + offY, w, h);
    }
    draw();

    /**
     * @param {MouseEvent | TouchEvent} e
     */
    function toLocal(e) {
      const te = /** @type {TouchEvent} */ (e);
      if (te.touches && te.touches[0]) {
        return { x: te.touches[0].clientX, y: te.touches[0].clientY };
      }
      const me = /** @type {MouseEvent} */ (e);
      return { x: me.clientX, y: me.clientY };
    }

    /** @param {MouseEvent | TouchEvent} e */
    function down(e) {
      dragging = true;
      const p = toLocal(e);
      lastX = p.x;
      lastY = p.y;
    }

    /** @param {MouseEvent | TouchEvent} e */
    function move(e) {
      if (!dragging) return;
      e.preventDefault();
      const p = toLocal(e);
      offX += p.x - lastX;
      offY += p.y - lastY;
      lastX = p.x;
      lastY = p.y;
      draw();
    }

    function up() {
      dragging = false;
    }

    canvas.addEventListener("mousedown", down);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    canvas.addEventListener("touchstart", down, { passive: true });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", up);

    zoomInput.addEventListener("input", () => {
      scale = baseScale * parseFloat(zoomInput.value);
      draw();
    });

    function cleanup() {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      overlay.remove();
    }

    overlay.addEventListener("click", (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      const action = target.dataset && target.dataset.crop;
      if (action === "cancel") {
        cleanup();
        return;
      }
      if (action === "apply") {
        const outW = shape === "circle" ? 480 : 1200;
        const outH = Math.round(outW / ratio);
        const out = document.createElement("canvas");
        out.width = outW;
        out.height = outH;
        const octx = out.getContext("2d");
        if (octx) {
          const sx = outW / frameW;
          const w = img.width * scale * sx;
          const h = img.height * scale * sx;
          octx.drawImage(
            img,
            outW / 2 - w / 2 + offX * sx,
            outH / 2 - h / 2 + offY * sx,
            w,
            h
          );
        }
        out.toBlob(
          (blob) => {
            cleanup();
            uploadImageFile(blob, targetField, prefix, statusSelector, "jpg");
          },
          "image/jpeg",
          0.92
        );
      }
    });
  }

  /* ===================== Session ===================== */
  /**
   * @param {string} username
   */
  function sessionSet(username) {
    try {
      const w = /** @type {any} */ (window);
      if (w.storage) w.storage.set("session", username, false);
    } catch (_e) {}
    try {
      localStorage.setItem("lunex_session", username);
    } catch (_e) {}
  }

  function sessionClear() {
    try {
      const w = /** @type {any} */ (window);
      if (w.storage) w.storage.set("session", "", false);
    } catch (_e) {}
    try {
      localStorage.removeItem("lunex_session");
    } catch (_e) {}
  }

  async function sessionGet() {
    try {
      const w = /** @type {any} */ (window);
      if (w.storage) {
        const r = await w.storage.get("session", false);
        if (r && r.value) return r.value;
      }
    } catch (_e) {}
    try {
      const v = localStorage.getItem("lunex_session");
      if (v) return v;
    } catch (_e) {}
    return null;
  }

  /* ===================== Icons, Themes, Fonts ===================== */
  let iconUid = 0;

  /**
   * Official brand marks (Simple Icons, CC0), each drawn on its own brand colour.
   * @type {Record<string, {bg: string, s: number, d: string}>}
   */
  const BRAND_MARK = {
    whatsapp: {
      bg: "#25D366",
      s: 0.58,
      d: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
    },
    instagram: {
      bg: "",
      s: 0.56,
      d: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
    },
    linkedin: {
      bg: "#0A66C2",
      s: 0.66,
      d: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452z",
    },
    facebook: {
      bg: "#0866FF",
      s: 0.875,
      d: "M9.101 24v-8.289H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246V24Z",
    },
    x: {
      bg: "#000000",
      s: 0.46,
      d: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
    },
    youtube: {
      bg: "#FF0000",
      s: 0.6,
      d: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
    },
    tiktok: {
      bg: "#000000",
      s: 0.5,
      d: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
    },
  };

  /** @param {string} type */
  function brandSvg(type) {
    const b = BRAND_MARK[type];
    const mark = (/** @type {string} */ fill, dx = 0, dy = 0) =>
      `<path transform="translate(${12 + dx} ${12 + dy}) scale(${b.s}) translate(-12 -12)" fill="${fill}" d="${b.d}"/>`;
    let defs = "";
    let bg = `<rect x="1.5" y="1.5" width="21" height="21" rx="5.6" fill="${b.bg}"/>`;
    let marks = mark("#FFFFFF");
    if (type === "instagram") {
      const id = `lunex-ig-${++iconUid}`;
      defs = `<defs><radialGradient id="${id}a" cx="0.27" cy="1.08" r="1"><stop offset="0" stop-color="#FFDD55"/><stop offset="0.1" stop-color="#FFDD55"/><stop offset="0.5" stop-color="#FF543E"/><stop offset="1" stop-color="#C837AB"/></radialGradient><radialGradient id="${id}b" cx="-0.17" cy="0.07" r="0.9"><stop offset="0" stop-color="#3771C8"/><stop offset="0.13" stop-color="#3771C8"/><stop offset="1" stop-color="#6600FF" stop-opacity="0"/></radialGradient></defs>`;
      bg = `<rect x="1.5" y="1.5" width="21" height="21" rx="5.6" fill="url(#${id}a)"/><rect x="1.5" y="1.5" width="21" height="21" rx="5.6" fill="url(#${id}b)"/>`;
    }
    if (type === "x" || type === "tiktok") {
      // Black badges need an edge to stay visible on a dark page.
      bg += `<rect x="2" y="2" width="20" height="20" rx="5.1" fill="none" stroke="#FFFFFF" stroke-opacity="0.2"/>`;
    }
    if (type === "tiktok") {
      marks = mark("#25F4EE", -0.42, -0.36) + mark("#FE2C55", 0.42, 0.36) + mark("#FFFFFF");
    }
    return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${defs}${bg}${marks}</svg>`;
  }

  const LINK_TYPES = [
    ["phone", "Phone"],
    ["email", "Email"],
    ["whatsapp", "WhatsApp"],
    ["wifi", "Wi-Fi"],
    ["website", "Website"],
    ["location", "Location"],
    ["instagram", "Instagram"],
    ["linkedin", "LinkedIn"],
    ["facebook", "Facebook"],
    ["x", "X / Twitter"],
    ["youtube", "YouTube"],
    ["tiktok", "TikTok"],
    ["link", "Other link"],
  ];

  const THEMES = [
    { id: "copper", hex: "#C68B59" },
    { id: "signal", hex: "#5EEAD4" },
    { id: "rose", hex: "#E38FA0" },
    { id: "violet", hex: "#A594F9" },
    { id: "mono", hex: "#D8D6D0" },
    { id: "emerald", hex: "#34D399" },
    { id: "gold", hex: "#E8B54A" },
    { id: "sky", hex: "#60A5FA" },
    { id: "coral", hex: "#F2836B" },
    { id: "slate", hex: "#94A3B8" },
    { id: "crimson", hex: "#E4574C" },
    { id: "amber", hex: "#F0A93B" },
    { id: "lime", hex: "#A7D94C" },
    { id: "teal", hex: "#2DD4BF" },
    { id: "cyan", hex: "#4FD1E8" },
    { id: "indigo", hex: "#7C8CF8" },
    { id: "fuchsia", hex: "#E366D9" },
    { id: "pink", hex: "#F472B6" },
    { id: "brown", hex: "#A9744F" },
    { id: "forest", hex: "#4C9A6A" },
    { id: "navy", hex: "#5B7FD1" },
    { id: "plum", hex: "#9B5DE5" },
    { id: "sand", hex: "#D9C08C" },
    { id: "graphite", hex: "#6B6E76" },
    { id: "ivory", hex: "#EDE6D6" },
  ];

  /** @param {Record<string, any>} a */
  function accentOf(a) {
    if (a && a.theme && a.theme[0] === "#") return a.theme;
    return (THEMES.find((t) => t.id === (a && a.theme)) || THEMES[0]).hex;
  }

  const CARD_THEMES = [
    { id: "obsidian", label: "Obsidian", desc: "Neutral near-black", bg: "#0d0d0f", ink: "#ffffff" },
    { id: "titanium", label: "Titanium", desc: "Cool graphite", bg: "#16171c", ink: "#ffffff" },
    { id: "aurora", label: "Midnight Aurora", desc: "Deep blue, accent wash", bg: "#0a0c14", ink: "#ffffff" },
    { id: "ivory", label: "Warm Ivory", desc: "Light paper, dark ink", bg: "#f3f1ea", ink: "#141416" },
    { id: "matrix", label: "Dot Matrix", desc: "Black with a dot grid", bg: "#08080b", ink: "#ffffff" },
  ];

  const TAP_EFFECTS = [
    { id: "pulse", label: "NFC Ripple", desc: "Signal wave splash" },
    { id: "flip", label: "3D Unfold", desc: "Perspective reveal" },
    { id: "glow", label: "Aurora Bloom", desc: "Soft luminous fade" },
    { id: "crisp", label: "Instant Crisp", desc: "Zero-delay snap" },
  ];

  const AVATAR_SHAPES = [
    { id: "circle", label: "Circle" },
    { id: "squircle", label: "Squircle" },
    { id: "poster", label: "Full Poster" },
  ];

  const BUTTON_STYLES = [
    { id: "outline", label: "Outline" },
    { id: "filled", label: "Filled" },
    { id: "glass", label: "Frosted Glass" },
    { id: "pill", label: "Pill" },
  ];

  const CARD_FONTS = [
    {
      id: "system",
      label: "Apple (SF Pro)",
      preview:
        'font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Inter",sans-serif;',
      stack:
        '-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Inter",sans-serif',
    },
    {
      id: "grotesk",
      label: "Modern Grotesk",
      preview: 'font-family:"Space Grotesk","Inter",sans-serif;',
      stack: '"Space Grotesk","Inter",sans-serif',
    },
    {
      id: "poppins",
      label: "Poppins",
      preview: 'font-family:"Poppins","Inter",sans-serif;',
      stack: '"Poppins","Inter",sans-serif',
    },
    {
      id: "nunito",
      label: "Rounded",
      preview: 'font-family:"Nunito","Inter",sans-serif;font-weight:700;',
      stack: '"Nunito","Inter",sans-serif',
    },
    {
      id: "playfair",
      label: "Elegant Serif",
      preview: 'font-family:"Playfair Display",Georgia,serif;',
      stack: '"Playfair Display",Georgia,serif',
    },
    {
      id: "mono",
      label: "Mono",
      preview: 'font-family:"JetBrains Mono",monospace;',
      stack: '"JetBrains Mono",monospace',
    },
    {
      id: "dotmatrix",
      label: "Dot Matrix",
      preview: 'font-family:"BubbledotICG-FinePos","Geist Pixel Circle",monospace;',
      stack: '"BubbledotICG-FinePos","Geist Pixel Circle",monospace',
    },
  ];

  /** @param {Record<string, any>} a */
  function fontStackOf(a) {
    return (
      CARD_FONTS.find((f) => f.id === (a && a.cardFont)) || CARD_FONTS[0]
    ).stack;
  }

  const LINE_ART_OPTIONS = [
    ["none", "None"],
    ["waves", "Waves"],
    ["circuit", "Circuit"],
    ["topo", "Topography"],
    ["orbit", "Orbit"],
    ["prism", "Prism"],
    ["horizon", "Horizon"],
    ["dotgrid", "Dot Grid"],
  ];

  /** @type {Record<string, string>} */
  const LINE_ART_PATHS = {
    waves: `<path d="M-20 95 C 60 45, 140 145, 220 95 S 380 45, 480 95" fill="none" stroke="currentColor" stroke-width="1.4"/>
      <path d="M-20 65 C 60 15, 140 115, 220 65 S 380 15, 480 65" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".6"/>
      <path d="M-20 35 C 60 -15, 140 85, 220 35 S 380 -15, 480 35" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".35"/>`,
    circuit: `<g fill="none" stroke="currentColor" stroke-width="1.3">
      <path d="M20 20 H120 V60 H200"/><path d="M60 105 V60 H160 V20 H280"/>
      <path d="M240 112 H340 V50 H420"/><path d="M300 20 V70 H380 V112"/>
      <circle cx="120" cy="20" r="3"/><circle cx="200" cy="60" r="3"/><circle cx="160" cy="20" r="3"/>
      <circle cx="280" cy="20" r="3"/><circle cx="340" cy="112" r="3"/><circle cx="420" cy="50" r="3"/>
      <circle cx="300" cy="70" r="3"/><circle cx="380" cy="70" r="3"/></g>`,
    topo: `<g fill="none" stroke="currentColor" stroke-width="1.2">
      <path d="M-10 105 Q 100 65 220 105 T 470 95"/>
      <path d="M-10 78 Q 100 38 220 78 T 470 68" opacity=".7"/>
      <path d="M-10 51 Q 100 11 220 51 T 470 41" opacity=".45"/>
      <path d="M-10 24 Q 100 -12 220 24 T 470 14" opacity=".25"/></g>`,
    orbit: `<g fill="none" stroke="currentColor" stroke-width="1.2">
      <circle cx="230" cy="70" r="28"/><circle cx="230" cy="70" r="52" opacity=".6"/>
      <circle cx="230" cy="70" r="76" opacity=".35"/>
      <circle cx="230" cy="70" r="2.5" fill="currentColor" stroke="none"/>
      <circle cx="298" cy="42" r="3" fill="currentColor" stroke="none"/>
      <circle cx="164" cy="108" r="3" fill="currentColor" stroke="none"/></g>`,
    prism: `<g fill="none" stroke="currentColor" stroke-width="1.2">
      <polygon points="230,14 290,118 170,118" opacity=".75"/>
      <polygon points="230,28 274,108 186,108" opacity=".45"/>
      <line x1="20" y1="118" x2="170" y2="66" opacity=".4"/>
      <line x1="290" y1="66" x2="440" y2="24" opacity=".4"/>
      <line x1="290" y1="78" x2="440" y2="112" opacity=".25"/></g>`,
    horizon: `<g fill="none" stroke="currentColor" stroke-width="1.15">
      <circle cx="230" cy="105" r="46" opacity=".65"/>
      <line x1="10" y1="105" x2="450" y2="105" opacity=".7"/>
      <line x1="40" y1="118" x2="420" y2="118" opacity=".45"/>
      <line x1="80" y1="130" x2="380" y2="130" opacity=".25"/></g>`,
    dotgrid: `<g fill="currentColor">
      <circle cx="40" cy="24" r="2" opacity=".35"/><circle cx="80" cy="24" r="2" opacity=".5"/>
      <circle cx="120" cy="24" r="2" opacity=".35"/><circle cx="160" cy="24" r="2" opacity=".6"/>
      <circle cx="200" cy="24" r="2" opacity=".8"/><circle cx="240" cy="24" r="2" opacity=".8"/>
      <circle cx="280" cy="24" r="2" opacity=".6"/><circle cx="320" cy="24" r="2" opacity=".35"/>
      <circle cx="360" cy="24" r="2" opacity=".5"/><circle cx="400" cy="24" r="2" opacity=".35"/>
      <circle cx="60" cy="56" r="2.2" opacity=".5"/><circle cx="100" cy="56" r="2.2" opacity=".7"/>
      <circle cx="140" cy="56" r="2.2" opacity=".85"/><circle cx="180" cy="56" r="2.2" opacity=".9"/>
      <circle cx="220" cy="56" r="2.2" opacity="1"/><circle cx="260" cy="56" r="2.2" opacity="1"/>
      <circle cx="300" cy="56" r="2.2" opacity=".85"/><circle cx="340" cy="56" r="2.2" opacity=".7"/>
      <circle cx="380" cy="56" r="2.2" opacity=".5"/>
      <circle cx="40" cy="88" r="2" opacity=".25"/><circle cx="120" cy="88" r="2" opacity=".45"/>
      <circle cx="200" cy="88" r="2" opacity=".65"/><circle cx="240" cy="88" r="2" opacity=".65"/>
      <circle cx="320" cy="88" r="2" opacity=".45"/><circle cx="400" cy="88" r="2" opacity=".25"/></g>`,
  };

  /**
   * @param {string} id
   * @param {string} [extraAttrs]
   */
  function lineArtSvg(id, extraAttrs = "") {
    const inner = LINE_ART_PATHS[id];
    if (!inner) return "";
    return `<svg class="card-lineart" viewBox="0 0 460 140" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" ${extraAttrs}>${inner}</svg>`;
  }

  const BUSINESS_CATEGORIES = [
    ["", "Select a type…"],
    ["restaurant", "Restaurant"],
    ["cafe", "Café"],
    ["bar_club", "Bar / Club"],
    ["billiards", "Billiards / Pool Club"],
    ["hotel", "Hotel / Accommodation"],
    ["carwash", "Car Wash / Auto Detailing"],
    ["retail", "Clothing / Retail"],
    ["salon_spa", "Salon / Spa"],
    ["gym", "Gym / Fitness"],
    ["other", "Other business"],
  ];

  /** @type {Record<string, {section:string,item:string,price:string,ph:string,phPrice:string}>} */
  const MENU_LABELS = {
    restaurant: {
      section: "Menu",
      item: "Dish",
      price: "Price",
      ph: "Grilled Salmon",
      phPrice: "18",
    },
    cafe: {
      section: "Menu",
      item: "Item",
      price: "Price",
      ph: "Cappuccino",
      phPrice: "4.50",
    },
    bar_club: {
      section: "Menu & Entry",
      item: "Item",
      price: "Price",
      ph: "Entry (Fri–Sat)",
      phPrice: "10",
    },
    billiards: {
      section: "Table Pricing",
      item: "Item",
      price: "Price / hr",
      ph: "Pool table",
      phPrice: "12",
    },
    hotel: {
      section: "Rooms & Guest Services",
      item: "Room / Service",
      price: "Rate",
      ph: "Deluxe Mountain View Suite",
      phPrice: "LKR 24,500",
    },
    carwash: {
      section: "Wash & Detailing Packages",
      item: "Package / Service",
      price: "Price",
      ph: "Body Wash & Interior Vacuum",
      phPrice: "LKR 2,000",
    },
    retail: {
      section: "Featured Products",
      item: "Product",
      price: "Price",
      ph: "Denim jacket",
      phPrice: "59",
    },
    salon_spa: {
      section: "Treatments",
      item: "Treatment",
      price: "Price",
      ph: "60-min massage",
      phPrice: "70",
    },
    gym: {
      section: "Membership Plans",
      item: "Plan",
      price: "Price",
      ph: "Monthly membership",
      phPrice: "35",
    },
    other: {
      section: "Price List",
      item: "Item",
      price: "Price",
      ph: "Item name",
      phPrice: "0",
    },
  };

  /** @param {string} category */
  function menuLabels(category) {
    return MENU_LABELS[category] || MENU_LABELS.other;
  }

  /** @param {{type:string,url:string}} link */
  function hrefFor(link) {
    const v = (link.url || "").trim();
    if (v.startsWith("#")) return v;
    switch (link.type) {
      case "phone":
        return "tel:" + v.replace(/[^\d+]/g, "");
      case "email":
        return "mailto:" + v;
      case "whatsapp":
        return "https://wa.me/" + v.replace(/[^\d]/g, "");
      case "wifi":
        return v.startsWith("http") ? v : "#wifi";
      case "location":
        return v.startsWith("http")
          ? v
          : "https://maps.google.com/?q=" + encodeURIComponent(v);
      default:
        return v.startsWith("http") ? v : "https://" + v;
    }
  }

  /* ===================== Showcase Demo Data ===================== */
  /** @type {Record<string, Record<string, any>>} */
  const DEMO_PROFILES = {
    personal: {
      username: "amayaperera",
      // A made-up person, so the demo can show a photo. Sharing it sends
      // people to the Lunex site rather than to a profile that doesn't exist.
      isSample: true,
      accountType: "personal",
      displayName: "Amaya Perera",
      title: "Brand Designer · Studio North",
      bio: "I build calm, confident brands for cafés, hotels and makers. Tap, save my details, and let's talk.",
      avatarUrl: "assets/demo/sample-portrait.jpg",
      coverPhotoUrl: "",
      phone: "+94 729999245",
      email: "lunexnfc@gmail.com",
      website: "lunexnfc.com",
      lineArt: "waves",
      cardStyle: "obsidian",
      tapEffect: "pulse",
      avatarShape: "poster",
      statusText: "Available for new projects",
      ctaLabel: "Order Your Lunex NFC Card",
      ctaUrl: "#products",
      verifiedBadge: true,
      cardFont: "system",
      cardBg: "",
      theme: "mono",
      buttonStyle: "outline",
      links: [
        {
          id: "d1",
          type: "email",
          label: "Email Lunex NFC",
          url: "lunexnfc@gmail.com",
        },
        {
          id: "d2",
          type: "whatsapp",
          label: "WhatsApp · +94 729999245",
          url: "94729999245",
        },
        {
          id: "d3",
          type: "wifi",
          label: "Studio Wi-Fi · Tap to Copy",
          url: "LunexStudio_5G · Pass: lunex2026",
        },
        {
          id: "d4",
          type: "instagram",
          label: "Instagram · @lunexnfc",
          url: "https://www.instagram.com/lunexnfc/?__pwa=1",
        },
        {
          id: "d5",
          type: "website",
          label: "Explore Lunex NFC Products",
          url: "#products",
        },
      ],
    },
    business: {
      username: "lunexcafe",
      accountType: "business",
      displayName: "Lunex Studio Café",
      title: "Specialty Coffee & Bakery",
      bio: "Tap our counter stand to leave a review, browse today's menu, or get directions.",
      avatarUrl: "assets/demo/cafe-logo.svg",
      coverPhotoUrl: "assets/demo/cafe-interior.jpg",
      phone: "+94 729999245",
      email: "lunexnfc@gmail.com",
      website: "lunexnfc.com",
      googleReviewUrl: "#contact",
      address: "123 Studio Ave, Downtown",
      openingHours: "Mon–Fri: 7:30am – 6:30pm\nSat–Sun: 8:30am – 5:00pm",
      lineArt: "orbit",
      cardStyle: "obsidian",
      tapEffect: "flip",
      avatarShape: "squircle",
      statusText: "Free Wi-Fi · Dine in or takeaway",
      ctaLabel: "Reserve a Table",
      ctaUrl: "#contact",
      verifiedBadge: true,
      businessCategory: "cafe",
      menuItems: [
        {
          id: "m1",
          name: "Signature Oat Cortado",
          desc: "Double-shot medium roast with velvety steamed oat milk",
          price: "LKR 1,450",
          photo: "assets/demo/cortado.jpg",
        },
        {
          id: "m2",
          name: "Cold Brew Tonic",
          desc: "18-hour cold brew over tonic, orange peel & crystal ice",
          price: "LKR 1,600",
          photo: "assets/demo/iced-caramel-espresso.jpg",
        },
        {
          id: "m3",
          name: "Almond Butter Croissant",
          desc: "Twice-baked flaky pastry filled with roasted almond frangipane",
          price: "LKR 1,350",
          photo: "assets/demo/almond-croissant.jpg",
        },
      ],
      cardFont: "system",
      cardBg: "",
      theme: "copper",
      buttonStyle: "outline",
      links: [
        {
          id: "b0",
          type: "wifi",
          label: "Free Café Wi-Fi · Tap to Copy",
          url: "LunexCafe_5G · Pass: coffee2026",
        },
        {
          id: "b1",
          type: "whatsapp",
          label: "Order ahead on WhatsApp",
          url: "94729999245",
        },
        {
          id: "b2",
          type: "instagram",
          label: "Follow @lunexnfc",
          url: "https://www.instagram.com/lunexnfc/?__pwa=1",
        },
      ],
    },
    menu: {
      username: "saffronandsteam",
      accountType: "menu",
      displayName: "Saffron & Steam",
      title: "Specialty Café & All-Day Kitchen",
      bio: "Single-origin Ceylon espresso, wood-fired plates, and house-baked desserts.",
      avatarUrl: "",
      coverPhotoUrl: "assets/demo/restaurant-interior.jpg",
      hideAvatar: true,
      phone: "",
      email: "",
      website: "",
      googleReviewUrl: "",
      address: "",
      openingHours: "Daily: 7:30am – 10:30pm",
      lineArt: "horizon",
      cardStyle: "obsidian",
      tapEffect: "pulse",
      avatarShape: "squircle",
      statusText: "Table menu · Order at the counter",
      ctaLabel: "",
      ctaUrl: "",
      verifiedBadge: true,
      businessCategory: "restaurant",
      menuItems: [
        {
          id: "dm1",
          category: "Specialty Coffee",
          name: "Signature Oat Cortado",
          desc: "Double-shot medium roast with velvety steamed oat milk",
          price: "LKR 1,450",
          photo: "assets/demo/cortado.jpg",
        },
        {
          id: "dm2",
          category: "Specialty Coffee",
          name: "Iced Caramel Espresso",
          desc: "Chilled espresso layered over milk, caramel & crystal ice",
          price: "LKR 1,650",
          photo: "assets/demo/iced-caramel-espresso.jpg",
        },
        {
          id: "dm3",
          category: "All-Day Plates",
          name: "Truffle Mushroom Toast",
          desc: "Wild roasted mushrooms, poached egg, herb ricotta & truffle oil",
          price: "LKR 2,850",
          photo: "assets/demo/truffle-mushroom-toast.jpg",
        },
        {
          id: "dm4",
          category: "All-Day Plates",
          name: "Grilled Herb Chicken Bowl",
          desc: "Chargrilled chicken, saffron rice, charred greens & garlic aioli",
          price: "LKR 3,200",
          photo: "assets/demo/herb-chicken-bowl.jpg",
        },
        {
          id: "dm5",
          category: "Desserts",
          name: "Warm Almond Croissant",
          desc: "Twice-baked flaky pastry filled with roasted almond frangipane",
          price: "LKR 1,350",
          photo: "assets/demo/almond-croissant.jpg",
        },
        {
          id: "dm6",
          category: "Desserts",
          name: "Burnt Basque Cheesecake",
          desc: "Caramelized vanilla cheesecake served with berry compote",
          price: "LKR 1,950",
          photo: "assets/demo/basque-cheesecake.jpg",
        },
      ],
      menuPages: [],
      cardFont: "system",
      cardBg: "",
      theme: "gold",
      buttonStyle: "glass",
      links: [],
    },
  };

  /** @type {Record<string, Array<{category:string,name:string,desc:string,price:string}>>} */
  const MENU_STARTER_TEMPLATES = {
    cafe: [
      { category: "Hot Coffee", name: "Cappuccino", desc: "Double espresso with micro-foamed milk", price: "LKR 1,100" },
      { category: "Hot Coffee", name: "Spanish Latte", desc: "Espresso with lightly sweetened condensed milk", price: "LKR 1,350" },
      { category: "Iced Drinks", name: "Iced Americano", desc: "Double shot over crystal ice", price: "LKR 950" },
      { category: "Pastries", name: "Butter Croissant", desc: "Freshly baked French-style pastry", price: "LKR 850" },
    ],
    restaurant: [
      { category: "Starters", name: "Crispy Calamari", desc: "Lightly battered squid rings with chili-lime dip", price: "LKR 2,200" },
      { category: "Mains", name: "Grilled Garlic Prawns", desc: "Served with herb butter rice and seasonal greens", price: "LKR 3,800" },
      { category: "Mains", name: "Wood-Fired Margherita", desc: "San Marzano tomato, fresh mozzarella & basil", price: "LKR 2,650" },
      { category: "Desserts", name: "Molten Chocolate Lava Cake", desc: "Warm dark chocolate cake with vanilla ice cream", price: "LKR 1,650" },
    ],
    hotel: [
      { category: "Breakfast", name: "Highlands Full Breakfast", desc: "Eggs any style, toast, tropical fruit & fresh juice", price: "LKR 2,900" },
      { category: "Room Service", name: "Club Sandwich & Fries", desc: "Toasted triple-decker with grilled chicken & egg", price: "LKR 2,400" },
      { category: "Room Service", name: "Sri Lankan Rice & Curry", desc: "Chef's daily selection of 5 curries & papadam", price: "LKR 2,800" },
      { category: "Beverages", name: "Fresh King Coconut", desc: "Chilled natural thambili delivered to your room", price: "LKR 550" },
    ],
    carwash: [
      { category: "Quick Wash", name: "Body Wash & Interior Vacuum", desc: "Foam wash, rim clean, tire dressing & full cabin vacuum (Car / SUV)", price: "LKR 2,000" },
      { category: "Quick Wash", name: "Wash + Wax Shine", desc: "Full exterior foam wash finished with hydrophobic spray wax", price: "LKR 3,200" },
      { category: "Interior Detailing", name: "Full Interior Shampoo & Steam", desc: "Deep seat shampoo, carpet extraction, dashboard & AC vent sanitization", price: "LKR 9,500" },
      { category: "Paint & Ceramic", name: "Full Body Cut & Polish", desc: "Multi-stage swirl removal & mirror-gloss paint restoration", price: "LKR 18,500" },
      { category: "Paint & Ceramic", name: "9H Ceramic Coating (3-Year)", desc: "Paint correction + 9H ceramic layer for extreme gloss & water beading", price: "LKR 65,000" },
      { category: "Add-Ons", name: "Engine Bay & Undercarriage Wash", desc: "Safe degreaser clean + high-pressure underbody flush", price: "LKR 2,500" },
    ],
    salon_spa: [
      { category: "Hair Care", name: "Precision Haircut & Blow Dry", desc: "Consultation, wash, tailored cut & signature styling", price: "LKR 3,500" },
      { category: "Hair Care", name: "Keratin Smoothing Treatment", desc: "Frizz-free silky shine lasting up to 4 months", price: "LKR 18,000" },
      { category: "Skin & Facial", name: "Hydra-Glow Deep Facial", desc: "Deep pore cleansing, gentle exfoliation & hydration mask", price: "LKR 7,500" },
      { category: "Nails", name: "Gel Manicure & Pedicure", desc: "Cuticle care, shaping, relaxing scrub & long-wear gel polish", price: "LKR 5,200" },
      { category: "Spa & Massage", name: "60-Min Full Body Aromatherapy", desc: "Warm essential oils to relieve tension & restore calm", price: "LKR 8,500" },
    ],
    gym: [
      { category: "Memberships", name: "Monthly Full Access", desc: "Unlimited gym floor, cardio zone & locker room access", price: "LKR 6,500" },
      { category: "Memberships", name: "3-Month Transformation Pass", desc: "Full access + 1 complimentary body composition assessment", price: "LKR 17,500" },
      { category: "Coaching", name: "Personal Training (12 Sessions)", desc: "1-on-1 custom workout & nutrition plan with certified coach", price: "LKR 28,000" },
      { category: "Drop-In", name: "Day Pass", desc: "Single-day full facility access for visitors & travelers", price: "LKR 1,200" },
    ],
    retail: [
      { category: "New Arrivals", name: "Signature Linen Overshirt", desc: "Breathable 100% pure linen · Sizes S–XXL", price: "LKR 6,900" },
      { category: "New Arrivals", name: "Classic Tailored Chino", desc: "Stretch cotton slim-fit trousers in Sand, Navy & Black", price: "LKR 5,800" },
      { category: "Accessories", name: "Handcrafted Leather Wallet", desc: "Full-grain minimalist bifold with RFID protection", price: "LKR 4,500" },
      { category: "Bundles", name: "Weekend Essential Set", desc: "Any 2 tees + 1 tote bag with complimentary gift wrap", price: "LKR 7,400" },
    ],
    billiards: [
      { category: "Table Rates", name: "Standard 8-Ball Pool Table", desc: "Tournament-grade cloth & Aramith balls · Per hour", price: "LKR 1,200 / hr" },
      { category: "Table Rates", name: "VIP Snooker Table", desc: "Private AC lounge seating + dedicated cue rack · Per hour", price: "LKR 1,800 / hr" },
      { category: "Packages", name: "Squad 3-Hour Pass", desc: "3 hours on any pool table + 4 chilled soft drinks", price: "LKR 3,900" },
    ],
    bar_club: [
      { category: "Signature Cocktails", name: "Ceylon Arrack Sour", desc: "Aged coconut arrack, fresh lime, bitters & spice syrup", price: "LKR 2,200" },
      { category: "Signature Cocktails", name: "Passionfruit Mojito", desc: "White rum, fresh mint, local passionfruit & soda", price: "LKR 2,100" },
      { category: "Bar Bites", name: "Devilled Chicken Platter", desc: "Spicy wok-tossed chicken with peppers & crispy fries", price: "LKR 2,800" },
      { category: "Entry & Tables", name: "Weekend VIP Table Booking", desc: "Reserved booth for up to 6 guests (redeemable on bottles)", price: "LKR 25,000" },
    ],
    other: [
      { category: "Popular Services", name: "Standard Consultation / Service", desc: "Tailored service package for individuals & businesses", price: "LKR 3,500" },
      { category: "Popular Services", name: "Premium Full Package", desc: "Complete end-to-end service with priority support", price: "LKR 8,500" },
    ],
  };

  /** @param {string} rawText */
  function parseBulkMenuText(rawText) {
    const lines = String(rawText || "").split(/\r?\n/);
    const out = [];
    let currentCategory = "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/^#+\s*/.test(line)) {
        currentCategory = line.replace(/^#+\s*/, "").trim();
        continue;
      }
      if (/^category\s*:\s*/i.test(line)) {
        currentCategory = line.replace(/^category\s*:\s*/i, "").trim();
        continue;
      }
      if (line.endsWith(":") && !/\d/.test(line)) {
        currentCategory = line.slice(0, -1).trim();
        continue;
      }

      let desc = "";
      let mainPart = line;
      if (line.includes("|")) {
        const pipeParts = line.split("|").map((p) => p.trim());
        if (pipeParts.length >= 3) {
          out.push({
            id: uid(),
            category: currentCategory,
            name: pipeParts[0],
            price: pipeParts[1],
            desc: pipeParts.slice(2).join(" "),
          });
          continue;
        }
        if (pipeParts.length === 2) {
          if (/\d/.test(pipeParts[1]) && !/\d/.test(pipeParts[0])) {
            out.push({
              id: uid(),
              category: currentCategory,
              name: pipeParts[0],
              price: pipeParts[1],
              desc: "",
            });
            continue;
          }
          mainPart = pipeParts[0];
          desc = pipeParts[1];
        }
      }

      let name = mainPart;
      let price = "";
      if (mainPart.includes("\t")) {
        const tabParts = mainPart.split("\t").map((p) => p.trim());
        name = tabParts[0] || "";
        price = tabParts[1] || "";
        if (!desc && tabParts[2]) desc = tabParts[2];
      } else {
        const sepMatch = mainPart.match(/^(.+?)\s+[-–—:]\s+((?:LKR|Rs\.?|\$|€|£)?\s*[\d,]+(?:\.\d+)?.*)$/i);
        if (sepMatch) {
          name = sepMatch[1].trim();
          price = sepMatch[2].trim();
        } else {
          const commaMatch = mainPart.match(/^(.+?),\s*((?:LKR|Rs\.?|\$|€|£)?\s*[\d,]+(?:\.\d+)?.*)$/i);
          if (commaMatch) {
            name = commaMatch[1].trim();
            price = commaMatch[2].trim();
          }
        }
      }
      if (name) {
        out.push({
          id: uid(),
          category: currentCategory,
          name,
          price,
          desc,
        });
      }
    }
    return out;
  }

  /* ===================== State ===================== */
  /** @type {Record<string, any>} */
  const state = {
    route: "landing", // landing | loading | auth | dashboard | public
    mode: "dark",
    authMode: "signup",
    authUsername: "",
    authPassword: "",
    authConfirmPassword: "",
    publicError: false,
    signupType: "personal",
    /** Page designed in the home-page "Design yours" editor, carried into sign-up. */
    tryDraft: /** @type {Record<string, any> | null} */ (null),
    authError: "",
    username: null,
    account: null,
    dashTab: "profile",
    accountError: "",
    publicData: null,
    publicMissing: false,
    demoKey: "personal",
    pendingSplash: false,
    mobilePreviewOpen: false,
    saveState: "saved",
    newLinkType: "whatsapp",
    activeMenuCategory: "All",
    menuQuery: "",
    newMenuPhotoUrl: "",
    orderProduct: { name: "Custom Branded NFC Board", price: 7499, qty: 1 },
  };

  /**
   * @param {string} username
   * @param {string} accountType
   */
  function blankAccount(username, accountType) {
    return {
      username,
      passHash: "",
      accountType: accountType || "personal",
      displayName: "",
      title: "",
      bio: "",
      avatarUrl: "",
      coverPhotoUrl: "",
      phone: "",
      email: "",
      website: "",
      googleReviewUrl: "",
      address: "",
      openingHours: "",
      lineArt: "waves",
      cardStyle: "obsidian",
      tapEffect: "pulse",
      avatarShape: "circle",
      statusText: "",
      ctaLabel: "",
      ctaUrl: "",
      verifiedBadge: false,
      hideAvatar: accountType === "menu",
      businessCategory: "",
      menuItems: [],
      cardFont: "system",
      cardBg: "",
      theme: "copper",
      buttonStyle: "outline",
      links: [],
      views: 0,
      analytics: { actions: {}, links: {} },
      leads: [],
      menuPages: [],
    };
  }

  /** @param {string} username */
  function publicUrlFor(username) {
    return location.origin + "/" + encodeURIComponent(username);
  }

  /**
   * @param {"action" | "link"} kind
   * @param {string} key
   */
  function trackCardClick(kind, key) {
    if (state.route !== "public" || !state.publicData || !key) return;
    const group = kind === "link" ? "links" : "actions";
    saveVisitorChange(
      state.publicData.username,
      (fresh) => {
        fresh.analytics[group][key] = (fresh.analytics[group][key] || 0) + 1;
      },
      "links"
    );
  }

  /** @param {string} raw */
  function parseWifiCredentials(raw) {
    const str = (raw || "").trim();
    if (str.toUpperCase().startsWith("WIFI:")) {
      const sMatch = str.match(/S:([^;]*)/i);
      const pMatch = str.match(/P:([^;]*)/i);
      const tMatch = str.match(/T:([^;]*)/i);
      const ssid = sMatch ? sMatch[1] : "Guest Wi-Fi";
      const password = pMatch ? pMatch[1] : "";
      const authType = (tMatch && tMatch[1]) || (password ? "WPA" : "nopass");
      return { ssid, password, authType, qrString: str };
    }
    let ssid = str;
    let password = "";
    const passMatch = str.match(/(?:pass(?:word)?|pw|key)\s*[:=]\s*([^\s·|,;]+)/i);
    if (passMatch) {
      password = passMatch[1];
      ssid = str
        .slice(0, passMatch.index)
        .replace(/[·|,;\-\s]+$/, "")
        .trim();
    } else if (str.includes("|")) {
      const parts = str.split("|").map((p) => p.trim());
      ssid = parts[0] || str;
      password = parts[1] || "";
    }
    if (!ssid) ssid = "Guest Wi-Fi";
    const escWifi = (v) => String(v).replace(/([\\;,:"])/g, "\\$1");
    const authType = password ? "WPA" : "nopass";
    const qrString = `WIFI:T:${authType};S:${escWifi(ssid)};P:${escWifi(password)};;`;
    return { ssid, password, authType, qrString };
  }

  /* ===================== vCard ===================== */
  /** @param {Record<string, any>} a */
  function downloadVCard(a) {
    if (!a) return;
    const lines = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${a.displayName || ""}`,
      a.title ? `TITLE:${a.title}` : "",
      a.phone ? `TEL:${a.phone}` : "",
      a.email ? `EMAIL:${a.email}` : "",
      a.website
        ? `URL:${a.website.startsWith("http") ? a.website : "https://" + a.website}`
        : "",
      "END:VCARD",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([lines], { type: "text/vcard" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = (a.displayName || a.username || "contact") + ".vcf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /** @param {Record<string, any>} a */
  function initialsOf(a) {
    return (a.displayName || a.username || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || "")
      .join("")
      .toUpperCase();
  }

  /** @param {string} hex */
  function contrastTextFor(hex) {
    try {
      const h = hex.replace("#", "");
      const r = parseInt(h.substr(0, 2), 16);
      const g = parseInt(h.substr(2, 2), 16);
      const b = parseInt(h.substr(4, 2), 16);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return lum > 0.6
        ? { text: "#15161A", dim: "#5B5D66" }
        : { text: "#F5F4F1", dim: "#B7B8BE" };
    } catch (_e) {
      return { text: "#F5F4F1", dim: "#B7B8BE" };
    }
  }

  /** Share of the setup checklist that is done. @param {Record<string, any>} a */
  function calcCompleteness(a) {
    const steps = setupSteps(a);
    if (!steps.length) return 0;
    return Math.round((steps.filter((st) => st.done).length / steps.length) * 100);
  }

  /** @param {string} raw */
  function cleanUsername(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, "");
  }

  /** @param {string} url */
  function normalizeExternalUrl(url) {
    const v = (url || "").trim();
    if (!v) return "#";
    if (
      v.startsWith("#") ||
      v.startsWith("http://") ||
      v.startsWith("https://") ||
      v.startsWith("mailto:") ||
      v.startsWith("tel:")
    ) {
      return v;
    }
    return "https://" + v;
  }

  /* ===================== Card Renderer (iOS-style UI) ===================== */
  const UI_ICON = {
    chevron: `<svg viewBox="0 0 8 13" width="7" height="12" aria-hidden="true"><path d="M1.3 1.3 6.5 6.5l-5.2 5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    external: `<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M3.4 8.6 8.7 3.3M4.2 3.2h4.6v4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    copy: `<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><rect x="6.6" y="6.6" width="10" height="10.6" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M13.2 4.4v-.2a2 2 0 0 0-2-2H5.2a2.4 2.4 0 0 0-2.4 2.4v6.4a2 2 0 0 0 2 2h.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    share: `<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 12.6V2.8M6.6 5.9 10 2.5l3.4 3.4M6.2 8.6H5.4A1.9 1.9 0 0 0 3.5 10.5v5.1a1.9 1.9 0 0 0 1.9 1.9h9.2a1.9 1.9 0 0 0 1.9-1.9v-5.1a1.9 1.9 0 0 0-1.9-1.9h-.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    qr: `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><rect x="2.6" y="2.6" width="5.8" height="5.8" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11.6" y="2.6" width="5.8" height="5.8" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="2.6" y="11.6" width="5.8" height="5.8" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11.6 11.6h2.4v2.4h-2.4zM15.2 15.2h2.2v2.2h-2.2zM11.6 16.6h1.4M16.6 11.6v1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    search: `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.6" cy="8.6" r="5.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m13 13 4.2 4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    close: `<svg viewBox="0 0 14 14" width="11" height="11" aria-hidden="true"><path d="m2 2 10 10M12 2 2 12" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
    heart: `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10 16.8s-6.6-3.9-6.6-8.5A3.7 3.7 0 0 1 10 6a3.7 3.7 0 0 1 6.6 2.3c0 4.6-6.6 8.5-6.6 8.5Z" fill="var(--heart-fill, none)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    pin: `<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 17.6s5.6-5 5.6-9.4a5.6 5.6 0 0 0-11.2 0c0 4.400 5.6 9.4 5.6 9.4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="8.2" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
    clock: `<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 5.9V10l2.8 1.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    star: `<svg class="rate-star" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 2.6l2.84 5.98 6.52.86-4.78 4.52 1.22 6.48L12 17.28l-5.8 3.16 1.22-6.48-4.78-4.52 6.52-.86L12 2.6Z" fill="currentColor"/></svg>`,
    exchange: `<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M3.4 7.2h12.2M12.6 4l3.2 3.2-3.2 3.2M16.6 12.8H4.4M7.4 9.600 4.200 12.800l3.200 3.200" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    person: `<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="10" cy="6.800" r="3.300" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.600 17c.5-3.300 3.100-5 6.400-5s5.900 1.700 6.400 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    photo: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3.200" y="4.800" width="17.600" height="14.400" rx="3" fill="none" stroke="currentColor" stroke-width="1.500"/><circle cx="8.600" cy="9.800" r="1.600" fill="currentColor"/><path d="m4.200 17 4.600-4.600 3.200 3.200 2.600-2.600 5.200 5" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg>`,
    nfc: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7.200 8.400a5.200 5.200 0 0 1 0 7.200M10.600 6a8.600 8.600 0 0 1 0 12M14 3.600a12 12 0 0 1 0 16.800" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    lock: `<svg viewBox="0 0 12 14" width="9" height="11" aria-hidden="true"><rect x="1.500" y="6" width="9" height="7" rx="1.800" fill="currentColor"/><path d="M3.600 6V4.200a2.400 2.400 0 0 1 4.800 0V6" fill="none" stroke="currentColor" stroke-width="1.500"/></svg>`,
  };

  const SAVED_CAT = "__saved";

  /** The card shown beside the sign-up / log-in form: the visitor's own draft
   *  from the home-page editor when they made one, otherwise a sample page. */
  function authPreviewAccount() {
    const isSignup = state.authMode === "signup";
    if (isSignup && state.tryDraft) {
      return { ...state.tryDraft, accountType: state.signupType, username: cleanUsername(state.authUsername) || state.tryDraft.username };
    }
    return DEMO_PROFILES[isSignup ? state.signupType : "personal"] || DEMO_PROFILES.personal;
  }

  /** The account whose card the visitor is currently looking at. */
  function currentCardAccount() {
    if (state.route === "public" && state.publicData) return state.publicData;
    if (state.route === "dashboard" && state.account) return state.account;
    if (state.route === "auth") return authPreviewAccount();
    return DEMO_PROFILES[state.demoKey] || DEMO_PROFILES.personal;
  }

  /** Picks black or white text, whichever reads better on the accent colour. */
  function onAccentFor(hex) {
    try {
      const h = String(hex).replace("#", "");
      const lin = [0, 2, 4].map((i) => {
        const v = parseInt(h.substr(i, 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
      if (Number.isNaN(lum)) return "#141416";
      return 1.05 / (lum + 0.05) > (lum + 0.05) / 0.057 ? "#ffffff" : "#141416";
    } catch (_e) {
      return "#141416";
    }
  }

  /** @param {Record<string, any>} a */
  function isLightCard(a) {
    if (a.cardBg) return contrastTextFor(a.cardBg).text === "#15161A";
    return (a.cardStyle || "obsidian") === "ivory";
  }

  /* ---------- Opening hours (best-effort parser for free text) ---------- */
  const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

  /** @param {string} raw */
  function parseDaySpec(raw) {
    const s = raw.toLowerCase().replace(/\./g, "").trim();
    if (!s) return null;
    if (/^(daily|every ?day|all week|7 days|open daily)$/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
    if (/^weekdays?$/.test(s)) return [1, 2, 3, 4, 5];
    if (/^weekends?$/.test(s)) return [6, 0];
    /** @type {number[]} */
    const out = [];
    for (const part of s.split(/\s*(?:,|&|\band\b)\s*/)) {
      if (!part) continue;
      const ends = part.split(/\s*(?:–|—|-|\bto\b)\s*/).filter(Boolean);
      const idx = ends.map((e) => DAY_KEYS.indexOf(e.slice(0, 3)));
      if (idx.some((i) => i < 0) || idx.length > 2) return null;
      if (idx.length === 1) {
        out.push(idx[0]);
      } else {
        for (let d = idx[0]; ; d = (d + 1) % 7) {
          out.push(d);
          if (d === idx[1]) break;
        }
      }
    }
    return out.length ? out : null;
  }

  /** @param {string} raw @returns {number | null} minutes since midnight */
  function parseClock(raw) {
    const s = raw.toLowerCase().replace(/\./g, "").trim();
    if (s === "midnight") return 0;
    if (s === "noon" || s === "midday") return 720;
    const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    if (h > 24 || min > 59) return null;
    if (m[3]) {
      if (h < 1 || h > 12) return null;
      if (m[3] === "pm" && h !== 12) h += 12;
      if (m[3] === "am" && h === 12) h = 0;
    }
    return h * 60 + min;
  }

  /**
   * @param {string} text
   * @returns {{ok:boolean, rows:Array<{label:string, value:string, days:number[], start:number, end:number, closed:boolean}>}}
   */
  function parseOpeningHours(text) {
    const rows = [];
    const lines = String(text || "")
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return { ok: false, rows };
    for (const line of lines) {
      const m = line.match(
        /^([A-Za-z][A-Za-z\s.,&–—-]*?)\s*[:\-–—]?\s*(closed.*|open 24.*|24\s*(?:hours|hrs|\/\s*7).*|\d.*|noon.*|midnight.*)$/i
      );
      if (!m) return { ok: false, rows: [] };
      const days = parseDaySpec(m[1]);
      if (!days) return { ok: false, rows: [] };
      const value = m[2].trim();
      if (/^closed/i.test(value)) {
        rows.push({ label: m[1].trim(), value, days, start: 0, end: 0, closed: true });
        continue;
      }
      if (/^(open 24|24)/i.test(value)) {
        rows.push({ label: m[1].trim(), value, days, start: 0, end: 1440, closed: false });
        continue;
      }
      const ends = value.split(/\s*(?:–|—|-|\bto\b|\buntil\b)\s*/i).filter(Boolean);
      if (ends.length !== 2) return { ok: false, rows: [] };
      const start = parseClock(ends[0]);
      let end = parseClock(ends[1]);
      if (start === null || end === null) return { ok: false, rows: [] };
      if (end <= start) end += 1440;
      rows.push({ label: m[1].trim(), value, days, start, end, closed: false });
    }
    return { ok: true, rows };
  }

  /** @param {number} mins */
  function formatClock(mins) {
    const m = ((mins % 1440) + 1440) % 1440;
    const h24 = Math.floor(m / 60);
    const mm = m % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${h24 < 12 ? "AM" : "PM"}`;
  }

  /**
   * @param {ReturnType<typeof parseOpeningHours>} parsed
   * @returns {{open:boolean, label:string, today:number} | null}
   */
  function openStatusFor(parsed) {
    if (!parsed.ok) return null;
    const now = new Date();
    const today = now.getDay();
    const mins = now.getHours() * 60 + now.getMinutes();
    const live = parsed.rows.filter((r) => !r.closed);
    for (const r of live) {
      if (r.days.includes(today) && mins >= r.start && mins < r.end) {
        return {
          open: true,
          label: r.end - r.start >= 1440 ? "Open 24 hours" : `Open · Closes ${formatClock(r.end)}`,
          today,
        };
      }
      // A late shift that started yesterday and runs past midnight.
      if (r.days.includes((today + 6) % 7) && mins + 1440 < r.end) {
        return { open: true, label: `Open · Closes ${formatClock(r.end)}`, today };
      }
    }
    for (let offset = 0; offset < 8; offset++) {
      const day = (today + offset) % 7;
      const starts = live
        .filter((r) => r.days.includes(day) && (offset > 0 || r.start > mins))
        .map((r) => r.start)
        .sort((x, y) => x - y);
      if (starts.length) {
        const when =
          offset === 0
            ? ""
            : offset === 1
              ? "tomorrow "
              : DAY_KEYS[day][0].toUpperCase() + DAY_KEYS[day].slice(1) + " ";
        return { open: false, label: `Closed · Opens ${when}${formatClock(starts[0])}`, today };
      }
    }
    return { open: false, label: "Closed", today };
  }

  /* ---------- Visitor picks (saved dishes, kept on this device only) ---------- */
  /** @param {Record<string, any>} a */
  function picksKey(a) {
    return "lunex:picks:" + ((a && a.username) || "demo");
  }

  /** @param {Record<string, any>} a @returns {Set<string>} */
  function loadPicks(a) {
    try {
      const raw = JSON.parse(localStorage.getItem(picksKey(a)) || "[]");
      return new Set(Array.isArray(raw) ? raw.map(String) : []);
    } catch (_e) {
      return new Set();
    }
  }

  /** @param {Record<string, any>} a @param {Set<string>} picks */
  function savePicks(a, picks) {
    try {
      localStorage.setItem(picksKey(a), JSON.stringify(Array.from(picks)));
    } catch (_e) {}
  }

  /** @param {any} m @param {number} idx */
  function dishKey(m, idx) {
    return String((m && (m.id || m.name)) || idx);
  }

  /* ---------- Menu (categories, list, skeleton) ---------- */
  /** @param {Record<string, any>} a */
  function menuCategoriesOf(a) {
    /** @type {string[]} */
    const categories = [];
    for (const m of Array.isArray(a.menuItems) ? a.menuItems : []) {
      const cat = (m.category || "").trim();
      if (cat && !categories.includes(cat)) categories.push(cat);
    }
    return categories;
  }

  /** @param {Record<string, any>} a */
  function activeMenuCatFor(a) {
    const cat = state.activeMenuCategory;
    if (cat === SAVED_CAT) return loadPicks(a).size ? SAVED_CAT : "All";
    return cat && menuCategoriesOf(a).includes(cat) ? cat : "All";
  }

  /* ---------- Small drawing helpers ---------- */
  /** @param {string} d */
  const glyph = (d) =>
    `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const GLYPH = {
    phone: glyph(
      `<path d="M6.2 3.2h2.3l1.2 3.3-1.6 1.2a9.5 9.5 0 0 0 4.2 4.2l1.2-1.6 3.3 1.2v2.3a1.6 1.6 0 0 1-1.7 1.6A12.6 12.6 0 0 1 4.6 4.9a1.6 1.6 0 0 1 1.6-1.7Z"/>`
    ),
    mail: glyph(`<rect x="2.8" y="4.6" width="14.4" height="10.8" rx="2.6"/><path d="m3.8 6.4 6.2 4.7 6.2-4.7"/>`),
    chat: glyph(`<path d="M10 3.2a6.8 6.8 0 0 0-5.9 10.2l-.9 3.4 3.5-.9A6.8 6.8 0 1 0 10 3.2Z"/>`),
    globe: glyph(`<circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c2.4 2 2.4 12 0 14M10 3c-2.4 2-2.4 12 0 14"/>`),
    pin: glyph(`<path d="M10 17.4s5.4-4.8 5.4-9.1a5.4 5.4 0 0 0-10.8 0c0 4.3 5.4 9.1 5.4 9.1Z"/><circle cx="10" cy="8.2" r="1.9"/>`),
    arrow: glyph(`<path d="M6 14 14 6M7.4 6H14v6.6"/>`),
    check: glyph(`<path d="m4.4 10.6 3.6 3.6 7.6-8.4"/>`),
    wifi: glyph(`<path d="M3.2 8.4a9.8 9.8 0 0 1 13.6 0M5.9 11.2a5.9 5.9 0 0 1 8.2 0"/><circle cx="10" cy="14.4" r="1" fill="currentColor"/>`),
    swap: glyph(`<path d="M3.6 7.2h12.2M12.8 4.2l3 3-3 3M16.4 12.8H4.2M7.2 9.8l-3 3 3 3"/>`),
    person: glyph(`<circle cx="10" cy="6.8" r="3.2"/><path d="M3.8 17c.5-3.2 3-5 6.2-5s5.700 1.800 6.200 5"/>`),
    search: glyph(`<circle cx="8.8" cy="8.8" r="5.4"/><path d="m13 13 4 4"/>`),
    heart: glyph(
      `<path class="heart-shape" d="M10 16.6s-6.400-3.800-6.400-8.300A3.600 3.600 0 0 1 10 6a3.600 3.600 0 0 1 6.400 2.300c0 4.500-6.400 8.300-6.400 8.300Z"/>`
    ),
    link: glyph(
      `<path d="M8.4 11.6a3.300 3.300 0 0 0 4.700 0l2.500-2.500a3.300 3.300 0 0 0-4.700-4.700l-.9.9"/><path d="M11.600 8.400a3.300 3.300 0 0 0-4.700 0l-2.500 2.500a3.300 3.300 0 0 0 4.700 4.700l.9-.9"/>`
    ),
    chev: glyph(`<path d="m7.6 4.8 5.200 5.200-5.200 5.200"/>`),
    whatsapp: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="${BRAND_MARK.whatsapp.d}"/></svg>`,
  };

  /** The four-colour Google "G", for the review prompt. */
  const GOOGLE_G = `<svg class="google-g" viewBox="0 0 48 48" width="22" height="22" role="img" aria-label="Google"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

  /** Line glyphs for the plain link types; brands use their own mark. */
  /** @type {Record<string, string>} */
  const ROW_GLYPH = {
    phone: GLYPH.phone,
    email: GLYPH.mail,
    wifi: GLYPH.wifi,
    website: GLYPH.globe,
    location: GLYPH.pin,
    link: GLYPH.link,
  };

  /** The leading icon of a list row. @param {string} type */
  function rowIcon(type) {
    return BRAND_MARK[type]
      ? `<span class="row-ic is-brand">${brandSvg(type)}</span>`
      : `<span class="row-ic">${ROW_GLYPH[type] || GLYPH.link}</span>`;
  }

  /** Splits "LKR 1,450" into a small currency label and the number. @param {string} price */
  function priceHtml(price) {
    const raw = String(price || "").trim();
    const m = raw.match(/^([^\d]*?)\s*(\d[\d.,]*)\s*(.*)$/);
    if (!m) return `<span class="px">${esc(raw)}</span>`;
    return `<span class="px">${m[1] ? `<small>${esc(m[1].trim())}</small>` : ""}${esc(m[2])}${
      m[3] ? `<small class="is-after">${esc(m[3])}</small>` : ""
    }</span>`;
  }

  /**
   * The dishes this visitor has saved, with a total when every price is a plain number.
   * @param {Record<string, any>} a
   */
  function picksInfo(a) {
    const picks = loadPicks(a);
    const entries = (Array.isArray(a.menuItems) ? a.menuItems : [])
      .map(/** @param {any} m @param {number} idx */ (m, idx) => ({ m, idx }))
      .filter(/** @param {{m:any, idx:number}} e */ (e) => picks.has(dishKey(e.m, e.idx)));
    let total = 0;
    let cur = "";
    let ok = entries.length > 0;
    for (const e of entries) {
      const m = String(e.m.price || "").trim().match(/^([^\d]*?)\s*(\d[\d.,]*)\s*$/);
      if (!m) {
        ok = false;
        break;
      }
      const c = m[1].trim();
      if (cur && c && c !== cur) {
        ok = false;
        break;
      }
      cur = cur || c;
      total += parseFloat(m[2].replace(/,/g, "")) || 0;
    }
    return {
      entries,
      totalLabel: ok ? `${cur ? cur + " " : ""}${total.toLocaleString("en-US")}` : "",
    };
  }

  /** Keeps the "My picks" counter in the bottom bar in step. @param {Record<string, any>} a */
  function syncPicksDock(a) {
    const n = picksInfo(a).entries.length;
    $$("[data-picks-dock]").forEach((dock) => {
      dock.classList.toggle("has-picks", n > 0);
      const count = $("[data-picks-count]", dock);
      if (count && count.textContent !== String(n)) {
        count.textContent = String(n);
        count.classList.remove("is-bumped");
        void (/** @type {HTMLElement} */ (count).offsetWidth);
        count.classList.add("is-bumped");
      }
    });
  }

  /** @param {Record<string, any>} a @param {string} activeCat */
  function menuPillsHtml(a, activeCat) {
    const categories = menuCategoriesOf(a);
    if (categories.length < 2) return "";
    const pill = (/** @type {string} */ cat, /** @type {string} */ label) =>
      `<button type="button" role="tab" aria-selected="${activeCat === cat}" class="menu-cat-pill ${
        activeCat === cat ? "is-active" : ""
      }" data-action="set-menu-cat" data-cat="${esc(cat)}">${label}</button>`;
    return (
      `<i class="menu-cat-ind" aria-hidden="true"></i>` +
      [pill("All", "All"), ...categories.map((c) => pill(c, esc(c)))].join("")
    );
  }

  /** Slides the highlight under the active category. */
  function syncMenuIndicators() {
    $$("[data-menu-pills]").forEach((pillsEl) => {
      const ind = /** @type {HTMLElement | null} */ ($(".menu-cat-ind", pillsEl));
      const active = /** @type {HTMLElement | null} */ ($(".menu-cat-pill.is-active", pillsEl));
      if (!ind || !active || !active.offsetWidth) return;
      ind.style.width = active.offsetWidth + "px";
      ind.style.transform = `translateX(${active.offsetLeft}px)`;
      if (!ind.classList.contains("is-ready")) {
        window.requestAnimationFrame(() => ind.classList.add("is-ready"));
      }
    });
  }

  /**
   * Renders just the list of dishes / services. This is the only part of the
   * card that changes when a visitor switches category or searches.
   * @param {Record<string, any>} a
   * @param {string} activeCat
   * @param {string} [query]
   */
  function menuListHtml(a, activeCat, query = "") {
    const isMenuOnly = a.accountType === "menu";
    const rawItems = Array.isArray(a.menuItems) ? a.menuItems : [];
    const rawPages = Array.isArray(a.menuPages) ? a.menuPages : [];
    const picks = isMenuOnly ? loadPicks(a) : new Set();
    const q = query.trim().toLowerCase();

    let entries = rawItems.map(
      /** @param {any} m @param {number} idx */ (m, idx) => ({ m, idx })
    );
    if (activeCat !== "All") {
      entries = entries.filter((e) => (e.m.category || "").trim() === activeCat);
    }
    if (q) {
      entries = entries.filter((e) =>
        [e.m.name, e.m.desc, e.m.category].some((v) =>
          String(v || "").toLowerCase().includes(q)
        )
      );
    }

    if (!entries.length) {
      if (q) {
        return `<div class="menu-empty"><span class="menu-empty-ic">${GLYPH.search}</span><b>Nothing matches “${esc(
          query.trim()
        )}”</b><span>Try another dish, drink or category.</span></div>`;
      }
      if (isMenuOnly && !rawPages.length) {
        return `<div class="menu-empty"><b>No menu items yet</b><span>Add dishes or upload menu photos in your dashboard.</span></div>`;
      }
      return "";
    }

    const soldTag = `<span class="menu-soldout-tag">Sold out</span>`;
    const imgTag = (/** @type {any} */ m) =>
      `<img src="${esc(m.photo)}" alt="${esc(
        m.name
      )}" loading="lazy" decoding="async" onload="this.classList.add('is-loaded')" onerror="this.parentNode.classList.add('is-broken')">`;

    /** One dish: photo, name, a line of description, price. */
    /** @param {{m:any, idx:number}} e @param {number} n */
    const dishRow = ({ m, idx }, n) => {
      const on = picks.has(dishKey(m, idx));
      return `
          <div class="dish ${m.soldOut ? "is-sold-out" : ""} ${m.photo ? "has-photo" : ""}" role="button" tabindex="0" data-action="open-dish" data-dish="${idx}" style="--i:${n}">
            ${m.photo ? `<div class="dish-photo">${imgTag(m)}</div>` : ""}
            <div class="dish-main">
              <div class="dish-name">${esc(m.name)}</div>
              ${m.desc ? `<div class="dish-desc">${esc(m.desc)}</div>` : ""}
              ${
                m.soldOut || m.price
                  ? `<div class="dish-meta">${m.soldOut ? soldTag : priceHtml(m.price)}</div>`
                  : ""
              }
            </div>
            ${
              isMenuOnly
                ? `<button type="button" class="dish-fav-btn ${on ? "is-on" : ""}" data-action="toggle-pick" data-dish="${idx}" aria-pressed="${on}" aria-label="Save ${esc(
                    m.name
                  )} to My picks">${GLYPH.heart}</button>`
                : ""
            }
          </div>`;
    };

    /** A tall photo card for the short menu on business pages. */
    /** @param {{m:any, idx:number}} e @param {number} n */
    const shelfCard = ({ m, idx }, n) => `
          <div class="shelf-card ${m.soldOut ? "is-sold-out" : ""} ${m.photo ? "" : "is-plain"}" role="button" tabindex="0" data-action="open-dish" data-dish="${idx}" style="--i:${n}">
            ${m.photo ? `<div class="shelf-photo">${imgTag(m)}</div>` : ""}
            <div class="shelf-text">
              <b>${esc(m.name)}</b>
              ${m.soldOut ? soldTag : m.price ? priceHtml(m.price) : ""}
            </div>
          </div>`;

    if (!isMenuOnly && rawItems.some(/** @param {any} m */ (m) => m.photo)) {
      return `<div class="menu-shelf">${entries.map(shelfCard).join("")}</div>`;
    }

    const grouped = activeCat === "All" && !q && menuCategoriesOf(a).length > 0;
    if (!grouped) {
      return `<div class="menu-cat-group"><div class="cx-list dish-list">${entries.map(dishRow).join("")}</div></div>`;
    }

    /** @type {Map<string, Array<{m:any, idx:number}>>} */
    const groups = new Map();
    for (const e of entries) {
      const key = (e.m.category || "Menu").trim() || "Menu";
      if (!groups.has(key)) groups.set(key, []);
      /** @type {Array<{m:any, idx:number}>} */ (groups.get(key)).push(e);
    }
    let n = 0;
    return Array.from(groups.entries())
      .map(
        ([catName, list], gi) => `
              <div class="menu-cat-group">
                <div class="menu-cat-heading" style="--i:${gi}"><h3>${esc(catName)}</h3><span class="cx-count">${
                  list.length
                }</span></div>
                <div class="cx-list dish-list">${list.map((e) => dishRow(e, n++)).join("")}</div>
              </div>`
      )
      .join("");
  }

  /** Placeholder rows shown while a category "loads". @param {Record<string, any>} a */
  function menuSkeletonHtml(a) {
    const isMenuOnly = a.accountType === "menu";
    const rawItems = Array.isArray(a.menuItems) ? a.menuItems : [];
    const hasPhotos = rawItems.some(/** @param {any} m */ (m) => m.photo);
    if (!isMenuOnly && hasPhotos) {
      return `<div class="menu-shelf is-skeleton">${Array.from({ length: 3 })
        .map(() => `<div class="shelf-card sk"></div>`)
        .join("")}</div>`;
    }
    return `<div class="menu-cat-group">
        ${
          isMenuOnly && activeMenuCatFor(a) === "All" && !(state.menuQuery || "").trim()
            ? `<div class="sk sk-line sk-heading" style="width:46%"></div>`
            : ""
        }
        <div class="cx-list dish-list">${Array.from({ length: 4 })
          .map(
            (_v, i) =>
              `<div class="dish is-skeleton ${hasPhotos ? "has-photo" : ""}">${
                hasPhotos ? `<div class="dish-photo sk"></div>` : ""
              }<div class="dish-main"><div class="sk sk-line" style="width:${
                [72, 58, 80, 64][i]
              }%"></div><div class="sk sk-line sk-thin" style="width:${[92, 84, 70, 88][i]}%"></div><div class="sk sk-line sk-thin" style="width:${
                [48, 62, 40, 54][i]
              }%"></div></div></div>`
          )
          .join("")}</div>
      </div>`;
  }

  /** @param {Record<string, any>} a */
  function menuSectionHtml(a) {
    const isMenuOnly = a.accountType === "menu";
    const rawItems = Array.isArray(a.menuItems) ? a.menuItems : [];
    const rawPages = Array.isArray(a.menuPages) ? a.menuPages : [];
    const activeCat = activeMenuCatFor(a);
    const pills = menuPillsHtml(a, activeCat);
    const query = isMenuOnly ? state.menuQuery || "" : "";

    const pagesGalleryHtml = rawPages.length
      ? `<div class="menu-pages-gallery">
            <div class="cx-label">${rawItems.length ? "Full menu pages" : "Tap a page to zoom"}</div>
            <div class="menu-pages-rail">
            ${rawPages
              .map(
                /** @param {string} url @param {number} idx */
                (url, idx) => `
              <button type="button" class="menu-page-card" data-action="open-menu-lightbox" data-img="${esc(
                url
              )}" aria-label="View menu page ${idx + 1}">
                <img src="${esc(url)}" alt="Menu page ${idx + 1}" loading="lazy">
                <span class="menu-page-zoom-pill">Page ${idx + 1}</span>
              </button>`
              )
              .join("")}
            </div>
          </div>`
      : "";

    return `
      <section class="cx-menu ${isMenuOnly ? "is-full" : ""}" data-menu-root>
        ${
          !isMenuOnly
            ? `<div class="cx-head"><h2 class="cx-title">${esc(
                menuLabels(a.businessCategory).section
              )}</h2><span class="cx-count">${rawItems.length || rawPages.length}</span></div>`
            : ""
        }
        <div class="menu-sticky" ${pills ? "" : "hidden"}>
          <div class="menu-cat-pills" role="tablist" aria-label="Menu categories" data-menu-pills>${pills}</div>
        </div>
        <div class="menu-list" data-menu-list aria-live="polite">${menuListHtml(a, activeCat, query)}</div>
        ${pagesGalleryHtml}
      </section>`;
  }

  /**
   * Updates only the dish list (and the category highlight) of every visible
   * menu, without re-rendering the card around it.
   * @param {{skeleton?: boolean}} [opts]
   */
  function refreshMenuLists(opts = {}) {
    const a = currentCardAccount();
    if (!a) return;
    const activeCat = activeMenuCatFor(a);
    const query = a.accountType === "menu" ? state.menuQuery || "" : "";
    $$("[data-menu-root]").forEach((rootEl) => {
      const root = /** @type {HTMLElement & {_skTimer?: number, _pinned?: boolean}} */ (rootEl);
      const list = /** @type {HTMLElement | null} */ ($("[data-menu-list]", root));
      const pillsEl = /** @type {HTMLElement | null} */ ($("[data-menu-pills]", root));
      const sticky = /** @type {HTMLElement | null} */ ($(".menu-sticky", root));
      if (!list) return;
      if (pillsEl) {
        // Move the highlight instead of redrawing the tabs, so it can glide.
        const tabs = $$(".menu-cat-pill", pillsEl);
        if (tabs.length !== menuCategoriesOf(a).length + 1) {
          pillsEl.innerHTML = menuPillsHtml(a, activeCat);
        } else {
          tabs.forEach((tab) => {
            const on = tab.getAttribute("data-cat") === activeCat;
            tab.classList.toggle("is-active", on);
            tab.setAttribute("aria-selected", String(on));
          });
        }
        if (sticky) sticky.hidden = !pillsEl.children.length;
        const activePill = /** @type {HTMLElement | null} */ ($(".menu-cat-pill.is-active", pillsEl));
        if (activePill) {
          pillsEl.scrollTo({
            left: activePill.offsetLeft - (pillsEl.clientWidth - activePill.offsetWidth) / 2,
            behavior: reducedMotion ? "auto" : "smooth",
          });
        }
      }
      syncMenuIndicators();
      window.clearTimeout(root._skTimer);
      const paint = () => {
        list.classList.remove("is-loading");
        if (!root._pinned) list.style.minHeight = "";
        list.innerHTML = menuListHtml(a, activeCat, query);
        list.classList.remove("is-fresh");
        void list.offsetWidth;
        list.classList.add("is-fresh");
      };
      if (!opts.skeleton || reducedMotion) return paint();

      // If the visitor has scrolled into the list (category bar pinned),
      // keep the bar pinned and bring the top of the new list right under it.
      const scroller = /** @type {HTMLElement | null} */ (root.closest(".phone-screen"));
      const phone = scroller && scroller.closest(".phone");
      const zoom = phone ? parseFloat(getComputedStyle(phone).zoom) || 1 : 1;
      const overshoot = sticky
        ? (sticky.getBoundingClientRect().bottom - list.getBoundingClientRect().top) / zoom
        : 0;
      root._pinned = overshoot > 1;
      const targetTop = (scroller ? scroller.scrollTop : window.scrollY) - overshoot;
      list.style.minHeight = root._pinned
        ? "calc(var(--screen-h, 100dvh) - var(--nav-h) - 64px)"
        : Math.min(list.offsetHeight, 420) + "px";
      list.classList.add("is-loading");
      list.innerHTML = menuSkeletonHtml(a);
      if (root._pinned) {
        if (scroller) scroller.scrollTop = targetTop;
        else window.scrollTo({ top: targetTop, behavior: "instant" });
      }
      root._skTimer = window.setTimeout(paint, 420);
    });
  }

  /** Shell classes and inline tokens shared by the card and its skeleton. @param {Record<string, any>} a */
  function cardShellAttrs(a) {
    const accent = accentOf(a);
    const textFonts = ["system", "grotesk", "poppins", "nunito"];
    const display = fontStackOf(a);
    // Serif, mono and dot-matrix choices style the headlines; small text stays easy to read.
    const ui = textFonts.includes(a.cardFont || "system") ? display : CARD_FONTS[0].stack;
    const bg = a.cardBg
      ? (() => {
          const c = contrastTextFor(a.cardBg);
          return `background:${esc(a.cardBg)};--text:${c.text};--text-dim:${c.dim};--card-solid:${esc(a.cardBg)};`;
        })()
      : "";
    const kind = a.accountType === "menu" ? "menu" : a.accountType === "business" ? "biz" : "personal";
    return {
      cls: `theme-${esc(a.cardStyle || "obsidian")} kind-${kind} btn-${esc(a.buttonStyle || "outline")}${
        isLightCard(a) ? " is-light" : ""
      }`,
      style: `--accent:${accent};--on-accent:${onAccentFor(accent)};--card-font:${display};--ui-font:${ui};${bg}`,
    };
  }

  /**
   * The Lunex opening screen: wordmark, a thin progress line and the page address.
   * Shared by the loading view (line slides while waiting) and the reveal over a
   * freshly opened card (line fills, then the whole screen fades away).
   * @param {string} logo @param {string} caption @param {boolean} [waiting]
   * @param {string} [fromLogo] logo already on screen, cross-faded out (dark loader → light card)
   */
  function splashStageHtml(logo, caption, waiting = false, fromLogo = "") {
    const mark = fromLogo
      ? `<span class="lx-splash-mark"><img class="lx-splash-logo" src="${logo}" alt="" width="818" height="292"><img class="lx-splash-logo is-from" src="${fromLogo}" alt="" width="818" height="292"></span>`
      : `<img class="lx-splash-logo" src="${logo}" alt="" width="818" height="292">`;
    return `<div class="lx-splash${waiting ? " is-waiting" : ""}">
        ${mark}
        <span class="lx-splash-bar"><i></i></span>
        <span class="lx-splash-url">${esc(caption)}</span>
      </div>`;
  }

  /** Full-card placeholder used while the demo phone "loads" a tapped page. @param {Record<string, any>} a */
  function cardSkeletonHtml(a) {
    const isMenuOnly = a.accountType === "menu";
    const shell = cardShellAttrs(a);
    const body = isMenuOnly
      ? `<div class="sk-pills"><span class="sk"></span><span class="sk"></span><span class="sk"></span></div>
          ${menuSkeletonHtml(a)}`
      : `<div class="sk sk-line" style="width:92%"></div>
          <div class="sk sk-line" style="width:70%"></div>
          <div class="sk sk-tile" style="height:84px"></div>
          <div class="sk-grid"><span class="sk sk-tile"></span><span class="sk sk-tile"></span></div>
          <div class="sk sk-tile" style="height:150px"></div>`;
    return `
      <div class="card-shell is-skeleton ${shell.cls}" style='${shell.style}' aria-hidden="true">
        <div class="cx-hero is-skeleton">
          <div class="cx-hero-media sk"></div>
          <div class="cx-hero-text">
            <div class="sk sk-line sk-title" style="width:64%"></div>
            <div class="sk sk-line sk-title" style="width:44%"></div>
            <div class="sk sk-line" style="width:52%;margin-top:14px"></div>
          </div>
        </div>
        <div class="cx-body">${body}</div>
      </div>`;
  }

  /**
   * @param {Record<string, any>} a
   * @param {{isDemo?: boolean, animateSplash?: boolean, splashFromLoading?: boolean, showVcard?: boolean, entering?: boolean}} [opts]
   */
  function renderCardInner(a, opts = {}) {
    const accent = accentOf(a);
    const isMenuOnly = a.accountType === "menu";
    const isBiz = a.accountType === "business";
    const shell = cardShellAttrs(a);
    const displayName = a.displayName || (isMenuOnly ? "Your Restaurant" : "Your Name");
    const links = Array.isArray(a.links) ? a.links : [];
    const avatarInner = a.avatarUrl ? `<img src="${esc(a.avatarUrl)}" alt="">` : esc(initialsOf(a));
    const hideAvatar = Boolean(a.hideAvatar) && (isMenuOnly || isBiz);
    const showVcard = !isMenuOnly && opts.showVcard !== false;
    const vcardAction = opts.isDemo ? "dl-vcard-demo" : "dl-vcard";
    let blockNo = 0;
    const block = () => `style="--i:${blockNo++}"`;

    /* ----- Header: poster, cover photo, or a colour wash ----- */
    const isPoster = !isMenuOnly && !isBiz && a.avatarShape === "poster" && a.avatarUrl && !a.coverPhotoUrl;
    const heroPhoto = isPoster ? a.avatarUrl : a.coverPhotoUrl || "";
    const heroKind = isPoster ? "poster" : heroPhoto ? "cover" : "plain";
    const nameWords = displayName.trim().split(/\s+/);
    const stackName =
      isPoster && nameWords.length > 1 && nameWords.length < 4 && nameWords.every((/** @type {string} */ w) => w.length <= 12);
    const longestLine = stackName
      ? Math.max(...nameWords.map((/** @type {string} */ w) => w.length))
      : displayName.length;
    const nameSize = Math.max(27, Math.min(isPoster ? 58 : 44, Math.floor(318 / (Math.max(longestLine, 4) * 0.56))));
    const nameHtml = stackName ? nameWords.map(esc).join("<br>") : esc(displayName);

    const verifiedHtml = a.verifiedBadge
      ? `<span class="verified-seal" title="Verified Lunex NFC Profile" role="img" aria-label="Verified"><svg viewBox="0 0 24 24" width="20" height="20" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" fill="#0A84FF"/><path d="M7.9 12.4l2.7 2.7 5.5-5.7" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
      : "";

    const statusChip = a.statusText
      ? `<span class="cx-chip"><span class="status-dot"></span>${esc(a.statusText)}</span>`
      : "";

    /* ----- Opening hours ----- */
    const parsedHours = a.openingHours ? parseOpeningHours(a.openingHours) : { ok: false, rows: [] };
    const openStatus = openStatusFor(parsedHours);
    const boardHtml = openStatus
      ? (() => {
          const parts = openStatus.label.split(" · ");
          return `<span class="cx-chip is-hours ${openStatus.open ? "is-open" : "is-closed"}"><span class="status-dot"></span><b>${esc(
            parts[0]
          )}</b>${parts[1] ? `<span>${esc(parts[1])}</span>` : ""}</span>`;
        })()
      : "";

    const heroMedia = heroPhoto
      ? `<img class="cx-hero-img" src="${esc(heroPhoto)}" alt="" onload="this.classList.add('is-loaded')">`
      : `<div class="cx-hero-wash"></div>${
          a.lineArt && a.lineArt !== "none" ? lineArtSvg(a.lineArt, `style="color:${accent}"`) : ""
        }<span class="cx-hero-mono" aria-hidden="true">${esc(initialsOf(a))}</span>`;

    const medallion =
      isPoster || hideAvatar || (isMenuOnly && !a.avatarUrl)
        ? ""
        : `<div class="cx-medal"><div class="card-avatar">${avatarInner}</div></div>`;

    const hero = `
        <header class="cx-hero hero-${heroKind}">
          <div class="cx-hero-media">${heroMedia}</div>
          <div class="cx-hero-shade"></div>
          <div class="cx-hero-text">
            ${medallion}
            <h1 class="card-title-row" style="--name-size:${nameSize}px"><span class="card-name">${nameHtml}</span>${verifiedHtml}</h1>
            ${a.title ? `<div class="cx-role">${esc(a.title)}</div>` : ""}
            ${isMenuOnly && a.bio ? `<p class="cx-tagline">${esc(a.bio)}</p>` : ""}
            ${statusChip || boardHtml ? `<div class="cx-chips">${boardHtml}${statusChip}</div>` : ""}
          </div>
        </header>`;

    /* ----- About ----- */
    const aboutBlock =
      a.bio && !isMenuOnly ? `<section class="cx-about" ${block()}><p>${esc(a.bio)}</p></section>` : "";

    /* ----- Featured action (personal cards; businesses get it in the bottom bar) ----- */
    const hasCta = !isMenuOnly && a.ctaLabel && a.ctaUrl;
    const ctaAttrs = hasCta
      ? `href="${esc(normalizeExternalUrl(a.ctaUrl))}" ${
          a.ctaUrl.trim().startsWith("#") ? "" : 'target="_blank" rel="noopener"'
        } data-track-kind="action" data-track-key="spotlight"`
      : "";
    const spotBlock =
      hasCta && !isBiz
        ? `<div class="cx-list" ${block()}><a class="cx-row is-feature" ${ctaAttrs}>
            <span class="row-ic is-accent">${GLYPH.arrow}</span>
            <span class="row-text"><b>${esc(a.ctaLabel)}</b><span>Featured</span></span>
            <span class="row-end">${GLYPH.chev}</span>
          </a></div>`
        : "";

    /* ----- Review prompt ----- */
    const reviewBlock =
      isBiz && a.googleReviewUrl
        ? `<a class="cx-review" href="${esc(a.googleReviewUrl)}" ${
            a.googleReviewUrl.startsWith("#") ? "" : 'target="_blank" rel="noopener"'
          } data-track-kind="action" data-track-key="review" ${block()}>
            <span class="review-top"><span class="review-q">How was your visit?</span>${GOOGLE_G}</span>
            <span class="review-stars" aria-hidden="true">${[0, 1, 2, 3, 4]
              .map((i) => `<i style="--s:${i}">${UI_ICON.star}</i>`)
              .join("")}</span>
            <span class="review-sub">Tap a star to review us on Google</span>
          </a>`
        : "";

    /* ----- Menu ----- */
    const rawMenuItems = Array.isArray(a.menuItems) ? a.menuItems : [];
    const rawMenuPages = Array.isArray(a.menuPages) ? a.menuPages : [];
    const showMenu =
      isMenuOnly || (isBiz && a.businessCategory && (rawMenuItems.length || rawMenuPages.length));
    const menuBlock = showMenu ? menuSectionHtml(a) : "";

    /* ----- Visit: map tile + hours ----- */
    const mapBlock =
      isBiz && a.address
        ? `<a class="cx-map" href="${esc(
            hrefFor({ type: "location", url: a.address })
          )}" target="_blank" rel="noopener" data-track-kind="action" data-track-key="directions" ${block()}>
            <span class="map-art" aria-hidden="true"><i class="map-pin">${GLYPH.pin}</i></span>
            <span class="map-info">
              <b>${esc(a.address)}</b>
              <span class="cx-kicker">Find us here</span>
            </span>
            <span class="map-go">Directions</span>
          </a>`
        : "";

    const hoursBlock =
      isBiz && a.openingHours
        ? (() => {
            if (!parsedHours.ok || !openStatus) {
              return `<section class="cx-hours" ${block()}><span class="cx-kicker">Hours</span><div class="hours-raw">${esc(
                a.openingHours
              )}</div></section>`;
            }
            const order = [1, 2, 3, 4, 5, 6, 0];
            const now = new Date();
            const nowPct = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;
            const rowFor = (/** @type {number} */ d) =>
              parsedHours.rows.find((r) => r.days.includes(d));
            const todayRow = rowFor(openStatus.today);
            const cols = order
              .map((d) => {
                const r = rowFor(d);
                const open = r && !r.closed;
                const top = open ? (r.start / 1440) * 100 : 0;
                const height = open ? ((Math.min(r.end, 1440) - r.start) / 1440) * 100 : 0;
                return `<div class="hours-day ${d === openStatus.today ? "is-today" : ""} ${open ? "" : "is-shut"}">
                    <span class="hours-track">${
                      open ? `<i style="top:${top.toFixed(1)}%;height:${height.toFixed(1)}%"></i>` : ""
                    }${d === openStatus.today ? `<u style="top:${nowPct.toFixed(1)}%"></u>` : ""}</span>
                    <span class="hours-letter">${"SMTWTFS"[d]}</span>
                  </div>`;
              })
              .join("");
            return `<section class="cx-hours" ${block()}>
                <div class="hours-today">
                  <span class="cx-kicker">Today</span>
                  <b>${
                    todayRow && !todayRow.closed
                      ? todayRow.end - todayRow.start >= 1440
                        ? "Open 24 hours"
                        : `${formatClock(todayRow.start)} – ${formatClock(todayRow.end)}`
                      : "Closed"
                  }</b>
                </div>
                <div class="hours-week" aria-hidden="true">${cols}</div>
                <div class="hours-list">${parsedHours.rows
                  .map(
                    (r) =>
                      `<div class="${r.days.includes(openStatus.today) ? "is-today" : ""}"><span>${esc(
                        r.label
                      )}</span><span>${esc(r.value)}</span></div>`
                  )
                  .join("")}</div>
              </section>`;
          })()
        : "";

    /* ----- Links: one grouped list, a row per link ----- */
    const linkRows = links
      .map(
        /** @param {any} l */
        (l) => {
          const rawUrl = (l.url || "").trim();
          const isWifi = l.type === "wifi" && !rawUrl.startsWith("http") && !rawUrl.startsWith("#");
          const isInternal = isWifi || rawUrl.startsWith("#");
          const label = l.label || (LINK_TYPES.find((t) => t[0] === l.type) || [])[1] || "Link";
          // "Instagram · @handle" reads as a title with a detail line under it.
          const [head, ...rest] = String(label).split(" · ");
          const detail = rest.join(" · ");
          return `
      <a class="cx-row" href="${esc(hrefFor(l))}" ${isInternal ? "" : 'target="_blank" rel="noopener"'} ${
        isWifi ? `data-wifi-copy="${esc(rawUrl)}"` : ""
      } data-track-kind="link" data-track-key="${esc(l.id || l.label || l.type)}">
        ${rowIcon(l.type)}
        <span class="row-text"><b>${esc(head)}</b>${detail ? `<span>${esc(detail)}</span>` : ""}</span>
        <span class="row-end" aria-hidden="true">${isWifi ? `<em>QR</em>` : ""}${GLYPH.chev}</span>
      </a>`;
        }
      )
      .join("");
    const linksBlock =
      isMenuOnly || !links.length
        ? isMenuOnly
          ? ""
          : `<section ${block()}><div class="cx-label">Links</div><div class="cx-note">No links added yet.</div></section>`
        : `<section ${block()}><div class="cx-label">Links</div><div class="cx-list cx-links">${linkRows}</div></section>`;

    /* ----- Contact details: tap a row to act, copy at the trailing end ----- */
    const fields = [];
    if (a.phone) {
      fields.push({ label: isBiz ? "Phone" : "Mobile", value: a.phone, href: hrefFor({ type: "phone", url: a.phone }), key: "info_phone", ext: false });
    }
    if (a.email) {
      fields.push({ label: "Email", value: a.email, href: hrefFor({ type: "email", url: a.email }), key: "info_email", ext: false });
    }
    if (a.website) {
      fields.push({
        label: "Website",
        value: String(a.website).replace(/^https?:\/\//i, "").replace(/\/$/, ""),
        href: normalizeExternalUrl(a.website),
        key: "info_website",
        ext: true,
      });
    }
    const passBlock =
      !isMenuOnly && fields.length
        ? `<section ${block()}>
            <div class="cx-label">Contact</div>
            <div class="cx-list cx-kv">
              ${fields
                .map(
                  (f) => `<div class="cx-row kv-row">
                  <a class="kv-main" href="${esc(f.href)}" ${
                    f.ext ? 'target="_blank" rel="noopener"' : ""
                  } data-track-kind="action" data-track-key="${f.key}">
                    <span class="kv-key">${f.label}</span>
                    <span class="kv-val">${esc(f.value)}</span>
                  </a>
                  <button type="button" class="kv-copy" data-action="copy-value" data-value="${esc(
                    f.value
                  )}" data-copy-label="${f.label.toLowerCase()}" aria-label="Copy ${f.label.toLowerCase()}">${UI_ICON.copy}</button>
                </div>`
                )
                .join("")}
            </div>
          </section>`
        : "";

    /* ----- Bottom bar: one tinted action, plus icon shortcuts ----- */
    const waLink = links.find(/** @param {any} l */ (l) => l.type === "whatsapp");
    /** @type {Array<{label:string, href:string, external:boolean, key:string, icon:string} | null>} */
    const shortcuts = [
      isBiz && a.address
        ? { label: "Directions", href: hrefFor({ type: "location", url: a.address }), external: true, key: "directions", icon: GLYPH.pin }
        : null,
      a.phone ? { label: "Call", href: hrefFor({ type: "phone", url: a.phone }), external: false, key: "quick_phone", icon: GLYPH.phone } : null,
      waLink ? { label: "WhatsApp", href: hrefFor(waLink), external: true, key: "quick_whatsapp", icon: GLYPH.whatsapp } : null,
      a.email ? { label: "Email", href: hrefFor({ type: "email", url: a.email }), external: false, key: "quick_email", icon: GLYPH.mail } : null,
    ];
    const shortcutBtns = /** @type {Array<{label:string, href:string, external:boolean, key:string, icon:string}>} */ (
      shortcuts.filter(Boolean)
    )
      .slice(0, isBiz ? 3 : 2)
      .map(
        (q) =>
          `<a class="dock-btn" href="${esc(q.href)}" ${
            q.external ? 'target="_blank" rel="noopener"' : ""
          } data-track-kind="action" data-track-key="${q.key}" aria-label="${q.label}" title="${q.label}">${q.icon}</a>`
      )
      .join("");
    const saveBtn = (/** @type {string} */ cls, /** @type {string} */ label) =>
      `<button type="button" class="${cls}" data-action="${vcardAction}" data-track-kind="action" data-track-key="vcard"><span class="save-ic">${GLYPH.person}${GLYPH.check}</span><span data-save-label>${label}</span></button>`;

    let dock = "";
    if (isMenuOnly) {
      const searching = Boolean(state.menuQuery);
      const canSearch = rawMenuItems.length > 3;
      dock = rawMenuItems.length
        ? `<div class="cx-dock is-menu ${searching ? "is-searching" : ""} ${
            picksInfo(a).entries.length ? "has-picks" : ""
          }" data-picks-dock>
            <div class="dock-row">
              <button type="button" class="dock-primary dock-picks" data-action="open-picks">
                <span class="save-ic">${GLYPH.heart}</span><span>My picks</span><b data-picks-count>${
                  picksInfo(a).entries.length
                }</b>
              </button>
              ${
                canSearch
                  ? `<div class="dock-group"><button type="button" class="dock-btn" data-action="open-menu-search" aria-label="Search the menu" title="Search">${GLYPH.search}</button></div>`
                  : ""
              }
            </div>
            ${
              canSearch
                ? `<label class="menu-search dock-search">
                    <span class="menu-search-ic">${GLYPH.search}</span>
                    <input type="search" data-menu-search placeholder="Search the menu" value="${esc(
                      state.menuQuery || ""
                    )}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Search the menu">
                    <button type="button" class="dock-search-close" data-action="close-menu-search" aria-label="Close search">${UI_ICON.close}</button>
                  </label>`
                : ""
            }
          </div>`
        : "";
    } else {
      const primary =
        hasCta && isBiz
          ? `<a class="dock-primary" ${ctaAttrs}><span>${esc(a.ctaLabel)}</span>${GLYPH.arrow}</a>`
          : showVcard
            ? saveBtn("dock-primary", "Save contact")
            : "";
      const exchangeBtn =
        showVcard && !isBiz
          ? `<button type="button" class="dock-btn" data-action="open-lead-modal" aria-label="Share your contact" title="Share yours">${GLYPH.swap}</button>`
          : "";
      const group = exchangeBtn + shortcutBtns;
      dock =
        primary || group
          ? `<div class="cx-dock"><div class="dock-row">${primary}${
              group ? `<div class="dock-group">${group}</div>` : ""
            }</div></div>`
          : "";
    }
    const bizSave =
      showVcard && isBiz && hasCta ? saveBtn("cx-save", "Save to contacts") : "";

    const splashOverlay = opts.animateSplash
      ? `<div class="nfc-tap-splash${opts.splashFromLoading ? " from-loading" : ""}" aria-hidden="true">${splashStageHtml(
          isLightCard(a) ? LOGO_DARK : LOGO_WHITE,
          displayUrlFor(a.username),
          false,
          // The loading screen is dark; on a light card, fade from it instead of jumping.
          opts.splashFromLoading && isLightCard(a) ? LOGO_WHITE : ""
        )}</div>`
      : "";

    const body = isMenuOnly
      ? menuBlock
      : isBiz
        ? `${reviewBlock}${menuBlock}${aboutBlock}${mapBlock}${hoursBlock}${linksBlock}${passBlock}${bizSave}`
        : `${aboutBlock}${spotBlock}${linksBlock}${passBlock}`;

    return `
      <div class="card-shell ${shell.cls} tap-${esc(a.tapEffect || "pulse")} avatar-${esc(a.avatarShape || "circle")}${
        opts.animateSplash ? " is-tap-entering" : ""
      }${opts.entering || opts.animateSplash ? " is-entering" : ""}${heroPhoto ? " has-photo-hero" : ""}${
        dock ? " has-dock" : ""
      }" style='${shell.style}'>
        ${splashOverlay}
        <div class="card-ambient-glow"></div>
        <div class="card-nav">
          <div class="card-nav-edge"></div>
          <div class="card-nav-title" aria-hidden="true">${
            hideAvatar || (isMenuOnly && !a.avatarUrl) ? "" : `<span class="card-nav-avatar">${avatarInner}</span>`
          }<span class="card-nav-name">${esc(displayName)}</span></div>
          <div class="card-top-tools">
            <button type="button" class="card-tool-btn" data-action="share-card" title="Share card" aria-label="Share card">${UI_ICON.share}</button>
            <button type="button" class="card-tool-btn" data-action="toggle-card-qr" title="Show QR Code" aria-label="Show QR Code">${UI_ICON.qr}</button>
          </div>
        </div>
        ${hero}
        <div class="cx-body">${body}</div>
        <div class="card-foot">${isMenuOnly ? "Digital menu by" : "Digital identity by"} <a href="${esc(
          location.pathname
        )}" data-action="go-home">Lunex NFC</a></div>
        ${dock}
      </div>`;
  }

  /** Drives everything that follows the scroll position: the compact title, the header parallax. */
  function syncCardScrollState() {
    /** @param {HTMLElement | null} shell @param {number} top */
    const sync = (shell, top) => {
      if (!shell) return;
      const nav = $(".card-nav", shell);
      const name = $(".cx-hero .card-name", shell);
      const nameBox = name ? name.getBoundingClientRect() : null;
      const scrolled =
        nav && nameBox && nameBox.height > 0
          ? nameBox.bottom < nav.getBoundingClientRect().bottom + 6
          : top > 150;
      shell.classList.toggle("is-scrolled", scrolled);
      shell.style.setProperty("--sy", String(Math.max(0, Math.min(top, 520))));
    };
    $$(".phone-screen").forEach((screen) =>
      sync(/** @type {HTMLElement | null} */ ($(".card-shell", screen)), screen.scrollTop)
    );
    const pageShell = /** @type {HTMLElement | null} */ ($(".card-page > .card-shell"));
    if (pageShell) sync(pageShell, Math.max(0, -pageShell.getBoundingClientRect().top));
    syncMenuIndicators();
  }

  /* ===================== Offer popup ===================== */
  /** Popup layouts the owner picks from. `art` is the little drawing in the picker. */
  const OFFER_TEMPLATES = [
    { id: "deal", label: "Big deal", desc: "The discount, extra large" },
    { id: "photo", label: "Photo", desc: "Your poster or a photo" },
    { id: "ticket", label: "Coupon", desc: "A code to show or copy" },
    { id: "note", label: "Simple", desc: "News in a few words" },
  ];

  const OFFER_REPEAT = [
    ["always", "Every time the card opens"],
    ["day", "Once a day per person"],
    ["once", "Only once per person"],
  ];

  /**
   * Ready-made wording, by kind of business. Loading one never publishes it.
   * @type {Record<string, Array<Record<string, string>>>}
   */
  const OFFER_EXAMPLES = {
    billiards: [
      { name: "Happy hour", template: "deal", deal: "20% OFF", title: "Happy hour on every table", text: "Weekdays, 2pm to 5pm. Walk in, or message us to book your table." },
      { name: "Student discount", template: "ticket", deal: "15% OFF", title: "Student discount", text: "Show this and your student ID at the counter.", code: "STUDENT15" },
      { name: "Tournament", template: "photo", deal: "This Saturday", title: "8-ball tournament", text: "Starts at 6pm. Places are limited, so sign up early." },
    ],
    food: [
      { name: "Happy hour", template: "deal", deal: "1 + 1", title: "Buy one, get one free", text: "On selected drinks, every day from 4pm to 6pm." },
      { name: "First visit", template: "ticket", deal: "10% OFF", title: "Off your first visit", text: "Show this to your server before you order.", code: "WELCOME10" },
      { name: "New on the menu", template: "photo", deal: "New", title: "Try our new special", text: "Here for a short time only." },
    ],
    other: [
      { name: "Discount", template: "deal", deal: "20% OFF", title: "Weekend offer", text: "This Saturday and Sunday only." },
      { name: "Coupon", template: "ticket", deal: "10% OFF", title: "Off your first visit", text: "Show this at the counter.", code: "WELCOME10" },
      { name: "News", template: "note", deal: "New", title: "We have something new", text: "Ask us about it on your next visit." },
    ],
  };

  /** @param {Record<string, any>} a */
  function offerExamplesFor(a) {
    const cat = a.businessCategory || "";
    if (a.accountType === "menu" || ["restaurant", "cafe", "bar_club"].includes(cat)) return OFFER_EXAMPLES.food;
    return OFFER_EXAMPLES[cat] || OFFER_EXAMPLES.other;
  }

  /** The account's offer with every field present. @param {Record<string, any>} a */
  function offerOf(a) {
    const o = (a && a.offer) || {};
    const text = (/** @type {string} */ key) => (typeof o[key] === "string" ? o[key] : "");
    return {
      on: o.on === true,
      template: OFFER_TEMPLATES.some((t) => t.id === o.template) ? o.template : "deal",
      deal: text("deal"),
      title: text("title"),
      text: text("text"),
      code: text("code"),
      photo: text("photo"),
      ctaLabel: text("ctaLabel"),
      ctaUrl: text("ctaUrl"),
      start: text("start"),
      end: text("end"),
      repeat: OFFER_REPEAT.some(([id]) => id === o.repeat) ? o.repeat : "always",
    };
  }

  /** Something worth showing: a headline, or a poster in the Photo layout. @param {ReturnType<typeof offerOf>} o */
  function offerReady(o) {
    return Boolean(o.title.trim() || (o.template === "photo" && o.photo));
  }

  /** Today as YYYY-MM-DD on this device, to compare with the date fields. */
  function localDay(offset = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /** "Sat, 3 Jan" @param {string} day */
  function shortDay(day) {
    const d = new Date(day + "T00:00:00");
    if (isNaN(d.getTime())) return day;
    return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  }

  /**
   * @param {ReturnType<typeof offerOf>} o
   * @returns {"off" | "empty" | "ended" | "scheduled" | "live"}
   */
  function offerStatus(o) {
    if (!o.on) return "off";
    if (!offerReady(o)) return "empty";
    if (o.end && o.end < localDay()) return "ended";
    if (o.start && o.start > localDay()) return "scheduled";
    return "live";
  }

  /** @param {ReturnType<typeof offerOf>} o */
  function offerEndsText(o) {
    if (!o.end) return "";
    if (o.end === localDay()) return "Ends today";
    if (o.end === localDay(1)) return "Ends tomorrow";
    return "Until " + shortDay(o.end);
  }

  /**
   * The button's address. WhatsApp chats open with the offer's name already typed.
   * @param {ReturnType<typeof offerOf>} o
   */
  function offerHref(o) {
    const url = normalizeExternalUrl(o.ctaUrl);
    if (/^https:\/\/wa\.me\/\d+\/?$/.test(url)) {
      const name = [o.deal, o.title].map((s) => s.trim()).filter(Boolean).join(" · ");
      return `${url}?text=${encodeURIComponent(`Hi! I'd like to know more about this offer: ${name || "your current offer"}`)}`;
    }
    return url;
  }

  /**
   * The popup card itself.
   * @param {Record<string, any>} a
   * @param {{preview?: boolean}} [opts]
   */
  function offerCardHtml(a, opts = {}) {
    const o = offerOf(a);
    const deal = o.deal.trim();
    const ends = offerEndsText(o);
    // Long wording steps the big figure down so it stays on one or two lines.
    const longest = Math.max(1, ...deal.split(/\s+/).map((w) => w.length));
    const dealSize = Math.max(26, Math.min(76, Math.floor(250 / (Math.max(longest, deal.length / 2) * 0.6))));

    const chip = deal && o.template !== "deal" && o.template !== "ticket" ? `<span class="offer-chip">${esc(deal)}</span>` : "";
    const media =
      o.template === "deal" && deal
        ? `<div class="offer-figure" style="--deal-size:${dealSize}px"><span>${esc(deal)}</span></div>`
        : o.template === "photo" && o.photo
          ? `<img class="offer-photo" src="${esc(o.photo)}" alt="${esc(o.title || "Current offer")}">`
          : o.template === "photo" && opts.preview
            ? `<div class="offer-photo is-blank">${UI_ICON.photo}<span>Your photo goes here</span></div>`
            : "";

    const words = `
      <div class="offer-words">
        ${chip}
        ${o.template === "ticket" && deal ? `<span class="offer-ticket-deal" style="--deal-size:${Math.min(54, dealSize)}px">${esc(deal)}</span>` : ""}
        ${o.title.trim() ? `<h2 class="offer-title">${esc(o.title)}</h2>` : ""}
        ${o.text.trim() ? `<p class="offer-text">${esc(o.text)}</p>` : ""}
        ${ends ? `<span class="offer-ends">${UI_ICON.clock}${esc(ends)}</span>` : ""}
      </div>`;

    const code =
      o.template === "ticket" && o.code.trim()
        ? `<button type="button" class="offer-code" data-action="copy-value" data-value="${esc(o.code.trim())}" data-copy-label="code" data-track-kind="action" data-track-key="offer_code" aria-label="Copy code ${esc(o.code.trim())}">
            <b>${esc(o.code.trim())}</b><span>${UI_ICON.copy}Copy</span>
          </button>`
        : "";

    const hasLink = Boolean(o.ctaUrl.trim());
    const button = hasLink
      ? `<a class="sheet-btn offer-cta" href="${esc(offerHref(o))}" ${
          /^(tel:|mailto:|#)/.test(offerHref(o)) ? "" : 'target="_blank" rel="noopener"'
        } data-track-kind="action" data-track-key="offer">${esc(o.ctaLabel.trim() || "Get this offer")}</a>`
      : `<button type="button" class="sheet-btn offer-cta" data-action="close-offer">${esc(o.ctaLabel.trim() || "Got it")}</button>`;

    return `
      <div class="offer-card is-${o.template}${media ? " has-media" : ""}" role="dialog" aria-modal="true" aria-label="${esc(
        o.title || o.deal || "Current offer"
      )}" tabindex="-1">
        <button type="button" class="offer-close" data-action="close-offer" aria-label="Close offer">${UI_ICON.close}</button>
        <div class="offer-scroll">${media}${words}</div>
        <div class="offer-foot">${code}${button}</div>
      </div>`;
  }

  /**
   * Puts the popup over a card: the live page, or the phone in the dashboard.
   * @param {Record<string, any>} a
   * @param {Element} host
   * @param {{preview?: boolean, animate?: boolean}} [opts]
   */
  function mountOffer(a, host, opts = {}) {
    const old = $(":scope > .offer-pop", host);
    if (old) old.remove();
    const accent = accentOf(a);
    const overlay = document.createElement("div");
    overlay.className = `ios-sheet-backdrop offer-pop theme-${a.cardStyle || "obsidian"} ${
      host === document.body ? "is-fixed" : "is-in-phone"
    }${isLightCard(a) ? " is-light" : ""}${opts.animate ? "" : " is-still"}`;
    overlay.style.setProperty("--accent", accent);
    overlay.style.setProperty("--on-accent", onAccentFor(accent));
    overlay.style.setProperty("--card-font", fontStackOf(a));
    if (a.cardBg) overlay.style.setProperty("--card-solid", a.cardBg);
    overlay.innerHTML = offerCardHtml(a, opts);
    host.appendChild(overlay);
    return overlay;
  }

  /** @param {Element} [origin] */
  function closeOffer(origin) {
    const el = /** @type {HTMLElement | null} */ ((origin && origin.closest(".offer-pop")) || $("body > .offer-pop"));
    if (!el || el.classList.contains("is-closing")) return;
    if (reducedMotion) {
      el.remove();
      return;
    }
    el.classList.remove("is-still");
    el.classList.add("is-closing");
    window.setTimeout(() => el.remove(), 240);
  }

  /** Has this visitor already seen this offer, by the owner's "show it" rule? @param {Record<string, any>} a */
  function offerSeen(a) {
    const o = offerOf(a);
    if (o.repeat === "always") return false;
    const key = "lunex_offer_" + a.username;
    // Rewriting the offer makes it new again.
    const mark = [o.template, o.deal, o.title, o.text, o.code, o.photo, o.start, o.end].join("|");
    try {
      const seen = JSON.parse(localStorage.getItem(key) || "null");
      if (seen && seen.mark === mark && (o.repeat === "once" || seen.day === localDay())) return true;
      localStorage.setItem(key, JSON.stringify({ mark, day: localDay() }));
    } catch (_e) {}
    return false;
  }

  /** On a live card: shows the running offer once the opening screen has cleared. */
  function showPublicOffer() {
    const a = state.publicData;
    if (!a || offerStatus(offerOf(a)) !== "live") return;
    const tryShow = () => {
      if (state.route !== "public" || state.publicData !== a) return;
      // Never on top of something the visitor just opened.
      if ($("#lunex-sheet") || $("#lunex-menu-lightbox")) {
        window.setTimeout(tryShow, 1200);
        return;
      }
      if (offerSeen(a)) return;
      const overlay = mountOffer(a, document.body, { animate: true });
      const card = /** @type {HTMLElement | null} */ ($(".offer-card", overlay));
      if (card) card.focus({ preventScroll: true });
    };
    window.setTimeout(tryShow, reducedMotion ? 300 : 1300);
  }

  /** In the dashboard's Offers tab the popup stays open in the preview phones. @param {boolean} [animate] */
  function syncOfferPreview(animate) {
    if (state.route !== "dashboard" || state.dashTab !== "offers") return;
    ["#preview-screen", "#mobile-preview-screen"].forEach((sel) => {
      const phone = $(sel) && /** @type {Element} */ ($(sel)).closest(".phone");
      const host = phone && $(".phone-overlays", phone);
      if (!host) return;
      const o = offerOf(state.account);
      const old = $(".offer-scroll", host);
      const top = old ? old.scrollTop : 0;
      if (offerReady(o) || o.deal || o.text || o.template === "photo") {
        const overlay = mountOffer(state.account, host, { preview: true, animate });
        const scroll = $(".offer-scroll", overlay);
        if (scroll) scroll.scrollTop = top;
      } else {
        host.innerHTML = "";
      }
    });
  }

  /** One line for the dashboard: is the popup showing right now? @param {ReturnType<typeof offerOf>} o */
  function offerStatusHtml(o) {
    /** @type {Record<string, [string, string, string]>} */
    const lines = {
      off: ["", "Popup is off", offerReady(o) ? "Turn it on when you’re ready." : "Write your offer, then turn it on."],
      empty: ["is-off", "Not showing yet", "Add a headline so there is something to show."],
      ended: ["is-off", "This offer has ended", `It stopped after ${shortDay(o.end)}. Change the end date to run it again.`],
      scheduled: ["", "Scheduled", `It starts on ${shortDay(o.start)}.`],
      live: ["is-ok", "Live on your card", offerEndsText(o) || "It runs until you turn it off."],
    };
    const [dot, head, detail] = lines[offerStatus(o)];
    return `<b><i class="dx-dot ${dot}"></i>${head}</b><span>${esc(detail)}</span>`;
  }

  /** Changes the offer in memory and in the preview. @param {Record<string, any>} patch */
  function patchOffer(patch) {
    state.account.offer = { ...offerOf(state.account), ...patch };
    const line = $("[data-offer-status]");
    if (line) line.innerHTML = offerStatusHtml(offerOf(state.account));
    syncOfferPreview();
  }

  /**
   * Posters are kept whole (no cropping), just made small enough to open fast on a phone.
   * @param {File} file
   * @returns {Promise<Blob>}
   */
  function shrinkImage(file, max = 1200) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * k));
        canvas.height = Math.max(1, Math.round(img.height * k));
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("No canvas"));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/jpeg", 0.88);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Unreadable image"));
      };
      img.src = url;
    });
  }

  /* ---------- Realistic phone frame ---------- */
  const STATUS_ICONS = `<svg class="sb-signal" viewBox="0 0 18 12" width="18" height="12"><rect x="0" y="8" width="3" height="4" rx="0.8"/><rect x="5" y="5.500" width="3" height="6.500" rx="0.8"/><rect x="10" y="3" width="3" height="9" rx="0.8"/><rect x="15" y="0" width="3" height="12" rx="0.8"/></svg><svg class="sb-wifi" viewBox="0 0 17 12" width="17" height="12"><path d="M8.500 2.400c2.300 0 4.400.900 6 2.400l1.100-1.200A10.300 10.300 0 0 0 8.500.700 10.300 10.300 0 0 0 1.400 3.600l1.100 1.200a8.600 8.600 0 0 1 6-2.400Zm0 3.500c1.400 0 2.700.500 3.700 1.400l1.100-1.200a7 7 0 0 0-9.600 0l1.100 1.200c1-.900 2.300-1.400 3.700-1.400Zm0 3.400c-.700 0-1.300.300-1.800.700l1.800 1.900 1.800-1.900c-.500-.400-1.100-.700-1.800-.700Z"/></svg><svg class="sb-battery" viewBox="0 0 28 13" width="28" height="13"><rect x="0.500" y="0.500" width="24" height="12" rx="3.800" fill="none" stroke="currentColor" stroke-opacity="0.4"/><rect x="2" y="2" width="21" height="9" rx="2.500"/><path d="M26 4.500v4c.800-.300 1.500-1.100 1.500-2s-.700-1.700-1.500-2Z" fill-opacity="0.45"/></svg>`;

  function statusBarTime() {
    const now = new Date();
    const h = now.getHours() % 12 === 0 ? 12 : now.getHours() % 12;
    return `${h}:${String(now.getMinutes()).padStart(2, "0")}`;
  }

  /** @param {string} username */
  function displayUrlFor(username) {
    const host = /^(localhost|127\.|\[::1\])/.test(location.host) ? "lunexnfc.com" : location.host;
    return host + "/" + (username || "");
  }

  /**
   * @param {string} screenId
   * @param {string} inner
   * @param {{url?: string, cls?: string}} [opts]
   */
  function phoneFrameHtml(screenId, inner, opts = {}) {
    return `<div class="phone ${opts.cls || ""}">
        <i class="phone-btn pb-action"></i><i class="phone-btn pb-volup"></i><i class="phone-btn pb-voldown"></i><i class="phone-btn pb-power"></i>
        <div class="phone-bezel">
          <div class="phone-screen" id="${screenId}">${inner}</div>
          <div class="phone-statusbar" aria-hidden="true"><span class="sb-time" data-sb-time>${statusBarTime()}</span><span class="sb-right">${STATUS_ICONS}</span></div>
          <div class="phone-island" aria-hidden="true"><i></i></div>
          <div class="phone-bottom-fade" aria-hidden="true"></div>
          <div class="phone-overlays"></div>
          <div class="phone-urlbar" aria-hidden="true">${UI_ICON.lock}<span data-phone-url>${esc(
            opts.url || "lunexnfc.com"
          )}</span></div>
          <div class="phone-home" aria-hidden="true"></div>
          <div class="phone-glare" aria-hidden="true"></div>
        </div>
      </div>`;
  }

  window.setInterval(() => {
    const t = statusBarTime();
    $$("[data-sb-time]").forEach((el) => {
      if (el.textContent !== t) el.textContent = t;
    });
  }, 15000);

  /* ===================== Bottom Sheets (Wi-Fi QR, Lead Capture, Dish, Share QR) ===================== */
  /**
   * Sheets opened from a card inside a phone preview slide up inside that
   * phone; on a live card they slide up from the bottom of the page.
   * @param {Element | null | undefined} origin
   */
  function overlayHostFor(origin) {
    const phone = origin && origin.closest ? origin.closest(".phone") : null;
    return (phone && $(".phone-overlays", phone)) || document.body;
  }

  /** @param {boolean} [immediate] */
  function closeSheet(immediate) {
    const el = $("#lunex-sheet");
    $$(".card-shell.is-behind").forEach((sh) => sh.classList.remove("is-behind"));
    if (!el) return;
    if (immediate || reducedMotion) {
      el.remove();
      return;
    }
    if (el.classList.contains("is-closing")) return;
    el.classList.add("is-closing");
    window.setTimeout(() => el.remove(), 280);
  }

  /**
   * @param {{title: string, body: string, origin?: Element | null, kind?: string}} cfg
   */
  function openSheet(cfg) {
    closeSheet(true);
    const host = overlayHostFor(cfg.origin);
    const shell = /** @type {HTMLElement | null} */ (
      (cfg.origin && cfg.origin.closest && cfg.origin.closest(".card-shell")) ||
        (host !== document.body
          ? $(".card-shell", /** @type {Element} */ (host.closest(".phone")))
          : $(".card-page .card-shell"))
    );
    const overlay = document.createElement("div");
    overlay.id = "lunex-sheet";
    overlay.className = `ios-sheet-backdrop ${host === document.body ? "is-fixed" : "is-in-phone"} ${
      shell && shell.classList.contains("is-light") ? "is-light" : ""
    } kind-${cfg.kind || "plain"}`;
    if (shell) {
      overlay.style.setProperty("--accent", shell.style.getPropertyValue("--accent") || "#ffffff");
      overlay.style.setProperty("--on-accent", shell.style.getPropertyValue("--on-accent") || "#141416");
      overlay.style.setProperty("--card-font", shell.style.getPropertyValue("--card-font") || "inherit");
      overlay.style.setProperty("--ui-font", shell.style.getPropertyValue("--ui-font") || "inherit");
    }
    overlay.innerHTML = `
      <div class="ios-sheet" role="dialog" aria-modal="true" aria-label="${esc(cfg.title)}">
        <div class="ios-sheet-grabber" data-sheet-drag><span></span></div>
        <div class="ios-sheet-head" data-sheet-drag>
          <span class="ios-sheet-title">${esc(cfg.title)}</span>
          <button type="button" class="ios-sheet-close" data-action="close-sheet" aria-label="Close">${UI_ICON.close}</button>
        </div>
        <div class="ios-sheet-body">${cfg.body}</div>
      </div>`;
    if (shell && !reducedMotion) {
      // The page steps back from the point the visitor is looking at.
      const scroller = shell.closest(".phone-screen");
      const focusY = scroller
        ? scroller.scrollTop + scroller.clientHeight / 2
        : window.innerHeight / 2 - shell.getBoundingClientRect().top;
      shell.style.transformOrigin = `50% ${Math.round(focusY)}px`;
      shell.classList.add("is-behind");
    }
    host.appendChild(overlay);
    return overlay;
  }

  // Drag a sheet down by its grabber to dismiss it.
  (() => {
    /** @type {{sheet: HTMLElement, startY: number, dy: number} | null} */
    let drag = null;
    document.addEventListener("pointerdown", (e) => {
      const target = /** @type {HTMLElement | null} */ (e.target);
      if (!target || !target.closest("[data-sheet-drag]") || target.closest("button")) return;
      const sheet = /** @type {HTMLElement | null} */ (target.closest(".ios-sheet"));
      if (!sheet) return;
      drag = { sheet, startY: e.clientY, dy: 0 };
      sheet.classList.add("is-dragging");
    });
    document.addEventListener("pointermove", (e) => {
      if (!drag) return;
      drag.dy = Math.max(0, e.clientY - drag.startY);
      drag.sheet.style.transform = `translateY(${drag.dy}px)`;
    });
    const end = () => {
      if (!drag) return;
      const { sheet, dy } = drag;
      drag = null;
      sheet.classList.remove("is-dragging");
      sheet.style.transform = "";
      if (dy > 90) closeSheet();
    };
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  })();

  function closeWifiModal() {
    const el = $("#lunex-sheet");
    if (el && el.classList.contains("kind-wifi")) closeSheet();
  }

  function closeLeadModal() {
    const el = $("#lunex-sheet");
    if (el && el.classList.contains("kind-lead")) closeSheet();
  }

  function closeMenuPhotoLightbox() {
    const el = $("#lunex-menu-lightbox");
    if (el) el.remove();
  }

  /**
   * @param {string} imgUrl
   * @param {Element | null} [origin]
   */
  function openMenuPhotoLightbox(imgUrl, origin) {
    if (!imgUrl) return;
    closeMenuPhotoLightbox();
    const host = overlayHostFor(origin);
    const overlay = document.createElement("div");
    overlay.id = "lunex-menu-lightbox";
    overlay.className = `menu-lightbox-overlay ${host === document.body ? "modal-overlay" : "is-in-phone"}`;
    overlay.innerHTML = `
      <div class="menu-lightbox-wrap">
        <button type="button" class="modal-close-btn menu-lightbox-close" data-action="close-menu-lightbox" aria-label="Close">✕</button>
        <img src="${esc(imgUrl)}" alt="Menu full view" class="menu-lightbox-img">
      </div>`;
    host.appendChild(overlay);
  }

  /**
   * @param {HTMLElement | null} holder
   * @param {string} text
   * @param {number} size
   */
  function paintQr(holder, text, size) {
    const QRCtor = /** @type {any} */ (window).QRCode;
    if (!holder) return;
    if (!QRCtor) {
      holder.textContent = "QR unavailable";
      return;
    }
    try {
      new QRCtor(holder, {
        text,
        width: size,
        height: size,
        colorDark: "#0E0F13",
        colorLight: "#ffffff",
      });
    } catch (_e) {
      holder.textContent = "QR unavailable";
    }
  }

  /**
   * @param {string} raw
   * @param {string} [label]
   * @param {Element | null} [origin]
   */
  function openWifiModal(raw, label, origin) {
    const creds = parseWifiCredentials(raw);
    const overlay = openSheet({
      title: "Join Wi-Fi",
      kind: "wifi",
      origin,
      body: `
        <div class="tray-qr">
          <div class="sheet-qr" id="wifi-qr-holder"></div>
          <div class="tray-qr-side">
            <span class="cx-kicker">Scan to join</span>
            <b>${esc(creds.ssid)}</b>
            <span>Point a camera at the code and the phone joins by itself.</span>
          </div>
        </div>
        <div class="tray-rows">
          <div class="tray-row"><span class="cx-kicker">Network</span><b>${esc(creds.ssid)}</b></div>
          ${
            creds.password
              ? `<div class="tray-row"><span class="cx-kicker">Password</span><b class="is-mono">${esc(creds.password)}</b></div>`
              : `<div class="tray-row"><span class="cx-kicker">Security</span><b>Open network</b></div>`
          }
        </div>
        ${
          creds.password
            ? `<button type="button" class="sheet-btn" data-action="copy-wifi-pass" data-pass="${esc(
                creds.password
              )}">${UI_ICON.copy}<span>Copy password</span></button>`
            : ""
        }`,
    });
    paintQr($("#wifi-qr-holder", overlay), creds.qrString, 132);
    void label;
  }

  /** @param {Element | null} [origin] */
  function openLeadModal(origin) {
    const isPublic = state.route === "public" && Boolean(state.publicData);
    const targetAcc = currentCardAccount();
    const ownerName =
      (targetAcc && (targetAcc.displayName || "@" + targetAcc.username)) || "this profile";

    openSheet({
      title: "Share your contact",
      kind: "lead",
      origin,
      body: `
        <p class="sheet-lede">Send your details to ${esc(ownerName)} so you can stay in touch.</p>
        <form data-form="lead-capture" class="lead-form">
          <div class="tray-rows tray-form">
            <label class="tray-field"><span class="cx-kicker">Name</span><input id="lead-name" name="name" type="text" placeholder="Alex Rivera" autocomplete="name" required></label>
            <label class="tray-field"><span class="cx-kicker">Phone</span><input id="lead-phone" name="phone" type="tel" placeholder="+94 72 000 0000" autocomplete="tel" required></label>
            <label class="tray-field"><span class="cx-kicker">Email</span><input id="lead-email" name="email" type="email" placeholder="Optional" autocomplete="email"></label>
            <label class="tray-field"><span class="cx-kicker">Note</span><textarea id="lead-note" name="note" rows="2" placeholder="Met at the conference — let's connect!"></textarea></label>
          </div>
          ${
            !isPublic
              ? `<div class="lead-demo-hint">Preview mode: on a live NFC card, this saves directly to your dashboard.</div>`
              : ""
          }
          <button type="submit" class="sheet-btn">${GLYPH.swap}<span>Send my contact</span></button>
        </form>`,
    });
  }

  /**
   * @param {number} idx
   * @param {Element | null} [origin]
   */
  function openDishSheet(idx, origin) {
    const a = currentCardAccount();
    const items = a && Array.isArray(a.menuItems) ? a.menuItems : [];
    const m = items[idx];
    if (!m) return;
    const canPick = a.accountType === "menu";
    const picked = canPick && loadPicks(a).has(dishKey(m, idx));
    openSheet({
      title: (m.category || "").trim() || menuLabels(a.businessCategory).item,
      kind: "dish",
      origin,
      body: `
        ${
          m.photo
            ? `<div class="dish-sheet-photo" data-action="open-menu-lightbox" data-img="${esc(m.photo)}" title="Tap to zoom"><img src="${esc(
                m.photo
              )}" alt="${esc(m.name)}" onload="this.classList.add('is-loaded')"></div>`
            : ""
        }
        <div class="dish-sheet-info">
          <h3 class="dish-sheet-name">${esc(m.name)}</h3>
          <div class="dish-sheet-meta">
            ${m.price ? priceHtml(m.price) : ""}
            ${
              m.soldOut
                ? `<span class="menu-soldout-tag">Sold out</span>`
                : `<span class="dish-sheet-avail"><span class="status-dot"></span>Available today</span>`
            }
          </div>
          ${m.desc ? `<p class="dish-sheet-desc">${esc(m.desc)}</p>` : ""}
        </div>
        ${
          canPick
            ? `<button type="button" class="sheet-btn dish-pick-btn ${
                picked ? "is-on" : ""
              }" data-action="toggle-pick" data-dish="${idx}" aria-pressed="${picked}">${GLYPH.heart}<span>${
                picked ? "Saved to My picks" : "Add to My picks"
              }</span></button>`
            : ""
        }`,
    });
  }

  /** @param {Record<string, any>} a */
  function picksSheetBody(a) {
    const info = picksInfo(a);
    return info.entries.length
      ? `
        <p class="sheet-lede">Show this list to your server when you're ready to order.</p>
        <div class="tray-rows">
          ${info.entries
            .map(
              ({ m, idx }) => `<div class="pick-row">
                ${m.photo ? `<span class="pick-thumb"><img src="${esc(m.photo)}" alt=""></span>` : ""}
                <span class="pick-name">${esc(m.name)}</span>
                ${m.price ? priceHtml(m.price) : ""}
                <button type="button" class="pick-remove" data-action="toggle-pick" data-dish="${idx}" aria-label="Remove ${esc(
                  m.name
                )}">${UI_ICON.close}</button>
              </div>`
            )
            .join("")}
        </div>
        ${
          info.totalLabel
            ? `<div class="pick-total"><span class="cx-kicker">${info.entries.length} item${
                info.entries.length === 1 ? "" : "s"
              } · estimate</span><b>${esc(info.totalLabel)}</b></div>`
            : ""
        }
        <button type="button" class="sheet-btn is-quiet" data-action="clear-picks">Clear list</button>`
      : `<div class="menu-empty"><span class="menu-empty-ic">${GLYPH.heart}</span><b>No picks yet</b><span>Tap the heart beside a dish and it shows up here.</span></div>`;
  }

  /** The visitor's saved dishes, ready to show the server. @param {Element | null} [origin] */
  function openPicksSheet(origin) {
    const a = currentCardAccount();
    if (!a) return;
    openSheet({ title: "My picks", kind: "picks", origin, body: picksSheetBody(a) });
  }

  /** The one celebratory moment: the save button confirms itself. @param {Element} btn */
  function markContactSaved(btn) {
    const lab = btn && $("[data-save-label]", btn);
    if (!lab || btn.classList.contains("is-done")) return;
    const before = lab.textContent;
    btn.classList.add("is-done");
    lab.textContent = "Saved";
    window.setTimeout(() => {
      btn.classList.remove("is-done");
      lab.textContent = before;
    }, 2600);
  }

  /** Where sharing a card should send people. @param {Record<string, any>} a */
  function cardUrlFor(a) {
    return a && a.isSample ? location.origin + "/" : publicUrlFor(a.username);
  }

  /** @param {Element | null} [origin] */
  function openCardQrSheet(origin) {
    const a = currentCardAccount();
    if (!a) return;
    const overlay = openSheet({
      title: "Share this card",
      kind: "qr",
      origin,
      body: `
        <div class="tray-pass">
          <div class="tray-pass-head">
            <span class="tray-pass-avatar">${a.avatarUrl ? `<img src="${esc(a.avatarUrl)}" alt="">` : esc(initialsOf(a))}</span>
            <span class="tray-pass-id"><b>${esc(a.displayName || a.username || "")}</b><span>${esc(
              displayUrlFor(a.username || "")
            )}</span></span>
          </div>
          <div class="sheet-qr" id="public-qr-holder"></div>
          <span class="cx-kicker">Scan with any phone camera</span>
        </div>
        <button type="button" class="sheet-btn" data-action="share-card">${UI_ICON.share}<span>Share link</span></button>`,
    });
    paintQr($("#public-qr-holder", overlay), cardUrlFor(a), 176);
  }

  /* ===================== Portal Views ===================== */
  /** Line icons for the portal, drawn on the same 20px grid as the card's glyphs. */
  const DASH_ICON = {
    profile: GLYPH.person,
    menu: glyph(`<path d="M6 3v5.2a1.8 1.8 0 0 0 3.6 0V3M7.8 10v7M13.6 17V3c-1.7.9-2.6 2.7-2.6 5.2v2.300h2.600"/>`),
    store: glyph(
      `<path d="M3.6 8.2 4.8 4h10.4l1.200 4.200M4.600 8.800V16h10.800V8.800M3.600 8.200a2.130 2.130 0 0 0 4.270 0 2.130 2.130 0 0 0 4.260 0 2.130 2.130 0 0 0 4.270 0"/>`
    ),
    links: GLYPH.link,
    design: glyph(
      `<circle cx="10" cy="10" r="6.8"/><path d="M10 3.2v13.6a6.800 6.800 0 0 0 0-13.600Z" fill="currentColor" stroke="none"/>`
    ),
    analytics: glyph(`<path d="M4.4 16.400V9.800M10 16.400V3.600M15.600 16.400v-4.600"/>`),
    share: glyph(
      `<path d="M10 12.400V3M6.800 6 10 2.800 13.200 6M6 8.800h-.600a1.800 1.800 0 0 0-1.800 1.800v4.800a1.800 1.800 0 0 0 1.800 1.800h9.200a1.800 1.800 0 0 0 1.800-1.800v-4.800a1.800 1.800 0 0 0-1.800-1.800H14"/>`
    ),
    account: glyph(`<rect x="4.200" y="9" width="11.600" height="7.800" rx="2.200"/><path d="M6.800 9V6.600a3.200 3.200 0 0 1 6.400 0V9"/>`),
    up: glyph(`<path d="m5.400 12.200 4.600-4.600 4.600 4.600"/>`),
    down: glyph(`<path d="m5.400 7.800 4.600 4.600 4.600-4.600"/>`),
    left: glyph(`<path d="m12.200 5.400-4.600 4.600 4.600 4.600"/>`),
    right: glyph(`<path d="m7.800 5.400 4.600 4.600-4.600 4.600"/>`),
    trash: glyph(
      `<path d="M4.400 6h11.200M8 6V4.400h4V6M5.800 6l.6 9.300a1.400 1.400 0 0 0 1.400 1.300h4.400a1.400 1.400 0 0 0 1.400-1.300L14.200 6"/>`
    ),
    plus: glyph(`<path d="M10 4.400v11.200M4.400 10h11.200"/>`),
    close: glyph(`<path d="m5.400 5.400 9.200 9.200M14.600 5.400l-9.200 9.200"/>`),
    copy: glyph(
      `<rect x="7" y="7" width="9.600" height="9.600" rx="2.200"/><path d="M13 4.600v-.2a1.800 1.800 0 0 0-1.800-1.800H5.400a2 2 0 0 0-2 2v5.800a1.800 1.800 0 0 0 1.800 1.800h.2"/>`
    ),
    open: GLYPH.arrow,
    photo: glyph(
      `<rect x="2.800" y="4.200" width="14.400" height="11.600" rx="2.600"/><circle cx="7.200" cy="8.200" r="1.300"/><path d="m3.600 14.200 3.800-3.800 2.600 2.600 2.200-2.200 4.200 4"/>`
    ),
    replay: glyph(`<path d="M4.200 10a5.800 5.800 0 1 0 1.900-4.300"/><path d="M4 3.400v3.200h3.200"/>`),
    eye: glyph(`<path d="M2.600 10s2.700-5 7.400-5 7.400 5 7.400 5-2.700 5-7.400 5-7.400-5-7.400-5Z"/><circle cx="10" cy="10" r="2.200"/>`),
    sun: glyph(
      `<circle cx="10" cy="10" r="3.200"/><path d="M10 2.800v1.800M10 15.400v1.800M2.800 10h1.800M15.400 10h1.800M4.900 4.900l1.300 1.300M13.800 13.800l1.300 1.300M4.900 15.100l1.300-1.300M13.800 6.200l1.300-1.300"/>`
    ),
    moon: glyph(`<path d="M16.400 11.800A6.800 6.800 0 1 1 8.200 3.600a5.400 5.400 0 0 0 8.200 8.200Z"/>`),
    download: glyph(`<path d="M10 3.200v9.200M6.600 9.200 10 12.600l3.400-3.400M4 16.400h12"/>`),
    home: glyph(`<path d="M3.400 9.400 10 3.800l6.600 5.600M5.200 8.200V16h9.600V8.200"/>`),
    logout: glyph(
      `<path d="M8 3.800H5.600A1.600 1.600 0 0 0 4 5.400v9.200a1.600 1.600 0 0 0 1.600 1.600H8M12.400 13.200l3.200-3.200-3.200-3.200M15.400 10H8"/>`
    ),
    check: GLYPH.check,
    star: `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 2.600l2.300 4.800 5.300.7-3.900 3.700 1 5.200L10 14.400 5.300 17l1-5.200-3.900-3.700 5.300-.7L10 2.600Z" fill="currentColor"/></svg>`,
    phone: GLYPH.phone,
    mail: GLYPH.mail,
    chat: GLYPH.chat,
    pin: GLYPH.pin,
    lock: UI_ICON.lock,
    tag: glyph(
      `<path d="M3.400 9.200V4.800a1.400 1.400 0 0 1 1.400-1.400h4.400a2 2 0 0 1 1.400.600l5.600 5.600a1.800 1.800 0 0 1 0 2.500l-4 4a1.800 1.800 0 0 1-2.500 0L4 10.600a2 2 0 0 1-.600-1.400Z"/><circle cx="7.200" cy="7.200" r=".9" fill="currentColor"/>`
    ),
    bolt: glyph(`<path d="M10.800 2.800 4.600 11h4.600l-.8 6.200 6.200-8.200h-4.600l.8-6.200Z"/>`),
  };

  /** Small drawings of each popup layout for the template picker. @type {Record<string, string>} */
  const OFFER_ART = {
    deal: `<i class="oa-fill"><b>%</b></i><i class="oa-line"></i><i class="oa-line is-short"></i><i class="oa-btn"></i>`,
    photo: `<i class="oa-fill is-photo">${UI_ICON.photo}</i><i class="oa-line"></i><i class="oa-btn"></i>`,
    ticket: `<b>15%</b><i class="oa-line is-short"></i><i class="oa-cut"></i><i class="oa-code"></i>`,
    note: `<i class="oa-line is-tag"></i><i class="oa-line is-head"></i><i class="oa-line"></i><i class="oa-line is-short"></i><i class="oa-btn"></i>`,
  };

  const PAGE_TYPES = [
    {
      id: "personal",
      label: "Personal profile",
      desc: "Your contact card — photo, links and one-tap save.",
      icon: DASH_ICON.profile,
    },
    {
      id: "business",
      label: "Business page",
      desc: "Reviews, menu or price list, hours, map and links.",
      icon: DASH_ICON.store,
    },
    {
      id: "menu",
      label: "Digital menu",
      desc: "A menu-only page for tables, counters and rooms.",
      icon: DASH_ICON.menu,
    },
  ];

  /** @param {string} type */
  function pageTypeOf(type) {
    return PAGE_TYPES.find((t) => t.id === type) || PAGE_TYPES[0];
  }

  /** Light / dark switch for the portal. */
  function modeToggleBtn() {
    const light = state.mode === "light";
    return `<button type="button" class="dx-ib mode-toggle" data-action="toggle-mode" title="Switch to ${
      light ? "dark" : "light"
    } mode" aria-label="Switch to ${light ? "dark" : "light"} mode">${light ? DASH_ICON.moon : DASH_ICON.sun}</button>`;
  }

  /** @param {boolean} visible */
  function eyeIconSvg(visible) {
    return visible
      ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.11 1 12c.73-1.74 1.9-3.36 3.39-4.7M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.89 11 8a11.05 11.05 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
      : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  }

  /** Same leading icon the card uses for a link of this type. @param {string} type */
  function dxLinkIcon(type) {
    return BRAND_MARK[type]
      ? `<span class="dx-ic is-brand">${brandSvg(type)}</span>`
      : `<span class="dx-ic">${ROW_GLYPH[type] || GLYPH.link}</span>`;
  }

  /** What to type for each kind of link. @type {Record<string, {ph: string, hint: string}>} */
  const LINK_HINTS = {
    phone: { ph: "+94 77 123 4567", hint: "Opens the dialler with this number." },
    email: { ph: "you@business.com", hint: "Opens a new email to this address." },
    whatsapp: { ph: "+94 77 123 4567", hint: "Your WhatsApp number with country code." },
    wifi: { ph: "Guest_WiFi · Pass: welcome2026", hint: "Network name, then “Pass:” and the password. Guests get a join QR." },
    website: { ph: "yourbusiness.com", hint: "Any web address." },
    location: { ph: "42 Flower Road, Colombo 07", hint: "An address or a Google Maps link." },
    instagram: { ph: "instagram.com/yourname", hint: "Your profile link." },
    linkedin: { ph: "linkedin.com/in/yourname", hint: "Your profile or company page link." },
    facebook: { ph: "facebook.com/yourpage", hint: "Your page or profile link." },
    x: { ph: "x.com/yourname", hint: "Your profile link." },
    youtube: { ph: "youtube.com/@yourchannel", hint: "Your channel or a video link." },
    tiktok: { ph: "tiktok.com/@yourname", hint: "Your profile link." },
    link: { ph: "example.com/page", hint: "Any other link — booking page, catalogue, portfolio." },
  };

  /**
   * The setup checklist for an account: what a finished page of this type needs.
   * @param {Record<string, any>} a
   * @returns {Array<{label: string, done: boolean, tab: string, focus: string}>}
   */
  function setupSteps(a) {
    if (!a) return [];
    const has = (/** @type {any} */ v) => Boolean(v && String(v).trim());
    const field = (/** @type {string} */ name) => `[data-field="${name}"]`;
    const hasLinks = (a.links || []).length > 0;
    const hasItems = (a.menuItems || []).length > 0;
    if (a.accountType === "menu") {
      return [
        { label: "Name your restaurant", done: has(a.displayName), tab: "profile", focus: field("displayName") },
        { label: "Add a cuisine or subtitle", done: has(a.title), tab: "profile", focus: field("title") },
        { label: "Write a welcome note", done: has(a.bio), tab: "profile", focus: field("bio") },
        { label: "Upload a cover photo", done: has(a.coverPhotoUrl), tab: "profile", focus: '[data-step="cover"]' },
        { label: "Add your first menu items", done: hasItems, tab: "menu", focus: '[data-step="add-item"] [name="name"]' },
        { label: "Set a status line", done: has(a.statusText), tab: "profile", focus: field("statusText") },
      ];
    }
    if (a.accountType === "business") {
      return [
        { label: "Add your business name", done: has(a.displayName), tab: "profile", focus: field("displayName") },
        { label: "Add a category or tagline", done: has(a.title), tab: "profile", focus: field("title") },
        { label: "Write a short About", done: has(a.bio), tab: "profile", focus: field("bio") },
        {
          label: "Upload your logo",
          done: has(a.avatarUrl) || Boolean(a.hideAvatar),
          tab: "profile",
          focus: '[data-step="avatar"]',
        },
        { label: "Upload a cover photo", done: has(a.coverPhotoUrl), tab: "profile", focus: '[data-step="cover"]' },
        { label: "Add a phone number or email", done: has(a.phone) || has(a.email), tab: "profile", focus: field("phone") },
        { label: "Paste your Google review link", done: has(a.googleReviewUrl), tab: "profile", focus: field("googleReviewUrl") },
        { label: "Add your address or opening hours", done: has(a.address) || has(a.openingHours), tab: "profile", focus: field("address") },
        { label: "Add your first link", done: hasLinks, tab: "links", focus: '#add-link-form [name="url"]' },
      ];
    }
    return [
      { label: "Add your name", done: has(a.displayName), tab: "profile", focus: field("displayName") },
      { label: "Add your title or company", done: has(a.title), tab: "profile", focus: field("title") },
      { label: "Write a short bio", done: has(a.bio), tab: "profile", focus: field("bio") },
      { label: "Upload a profile photo", done: has(a.avatarUrl), tab: "profile", focus: '[data-step="avatar"]' },
      { label: "Add a phone number or email", done: has(a.phone) || has(a.email), tab: "profile", focus: field("phone") },
      { label: "Add your first link", done: hasLinks, tab: "links", focus: '#add-link-form [name="url"]' },
      {
        label: "Add a status line or featured button",
        done: has(a.statusText) || has(a.ctaLabel) || has(a.coverPhotoUrl),
        tab: "profile",
        focus: field("statusText"),
      },
    ];
  }

  /** Plain-language reading of the opening hours box. @param {string} text */
  function hoursHintHtml(text) {
    if (!text || !text.trim()) return "One line per day or range, like <b>Mon–Fri: 9am–6pm</b>.";
    const parsed = parseOpeningHours(text);
    const status = openStatusFor(parsed);
    if (!parsed.ok || !status) {
      return `<span class="dx-hint-warn">We couldn’t read these as times, so they’ll show exactly as typed.</span> Try one line per day, like <b>Mon–Fri: 9am–6pm</b>.`;
    }
    return `<span class="dx-hint-ok"><i class="dx-dot ${status.open ? "is-ok" : "is-off"}"></i>Reads as: ${esc(
      status.label
    )}</span> Your card shows this automatically.`;
  }

  /** The tabs this kind of account can use. @param {Record<string, any>} a */
  function dashTabsFor(a) {
    const isMenuOnly = a.accountType === "menu";
    const isBiz = a.accountType === "business";
    const isFood = isMenuOnly || ["", "restaurant", "cafe", "bar_club"].includes(a.businessCategory || "");
    const taps = a.views || 0;
    return [
      { id: "profile", label: isMenuOnly ? "Page details" : "Profile", icon: DASH_ICON.profile, value: "" },
      isMenuOnly || isBiz
        ? {
            id: "menu",
            label: isFood ? "Menu" : "Price list",
            icon: DASH_ICON.menu,
            value: String((a.menuItems || []).length || ""),
          }
        : null,
      isMenuOnly ? null : { id: "links", label: "Links", icon: DASH_ICON.links, value: String((a.links || []).length || "") },
      {
        id: "offers",
        label: "Offers",
        icon: DASH_ICON.tag,
        value: { live: "Live", scheduled: "Scheduled", ended: "Ended", empty: "", off: "" }[offerStatus(offerOf(a))],
      },
      { id: "design", label: "Design", icon: DASH_ICON.design, value: "" },
      {
        id: "analytics",
        label: "Analytics",
        icon: DASH_ICON.analytics,
        value: taps ? taps.toLocaleString() : "",
      },
      { id: "share", label: "Share", icon: DASH_ICON.share, value: "" },
      { id: "account", label: "Account", icon: DASH_ICON.account, value: "" },
    ].filter(Boolean);
  }

  const SAVE_STATES = {
    saved: "All changes saved",
    saving: "Saving…",
    dirty: "Unsaved changes",
    error: "Couldn’t save",
  };

  /** Updates the save indicator in place. @param {"saved" | "saving" | "dirty" | "error"} next */
  function setSaveState(next) {
    state.saveState = next;
    $$("[data-save-state]").forEach((el) => {
      el.className = `dx-save is-${next}`;
      const text = $("span", el);
      if (text) text.textContent = SAVE_STATES[next];
    });
  }

  function viewAuth() {
    const s = state;
    const isSignup = s.authMode === "signup";
    const demo = authPreviewAccount();
    const handle = cleanUsername(s.authUsername);
    const urlHost = displayUrlFor("");
    return `
    <div class="auth">
      <div class="auth-pane">
        <div class="auth-bar">
          <a class="dash-logo" href="/" data-action="go-home" aria-label="Lunex NFC home"><img src="${currentBrandLogo()}" alt="Lunex NFC"></a>
          ${modeToggleBtn()}
        </div>
        <div class="auth-box">
          <h1 class="auth-heading">${isSignup ? "Create your page" : "Welcome back"}</h1>
          <p class="auth-sub">${
            isSignup
              ? "Pick a page type and a username. You can change everything else later."
              : "Log in to edit your card. Changes go live the moment you save."
          }</p>
          <div class="dx-seg auth-seg">
            <button type="button" class="dx-seg-opt ${isSignup ? "is-on" : ""}" data-action="set-auth-mode" data-mode="signup" aria-pressed="${isSignup}">Sign up</button>
            <button type="button" class="dx-seg-opt ${!isSignup ? "is-on" : ""}" data-action="set-auth-mode" data-mode="login" aria-pressed="${!isSignup}">Log in</button>
          </div>
          <form data-form="auth" class="auth-form">
            ${
              isSignup
                ? `
            <div class="dx-label"><span>What are you creating?</span></div>
            <div class="dx-tile dx-choices">
              ${PAGE_TYPES.map(
                (t) => `
              <button type="button" class="dx-row dx-choice ${
                s.signupType === t.id ? "is-on" : ""
              }" data-action="set-signup-type" data-type="${t.id}" aria-pressed="${s.signupType === t.id}">
                <span class="dx-ic">${t.icon}</span>
                <span class="dx-row-text"><b>${t.label}</b><span>${t.desc}</span></span>
                <span class="dx-radio" aria-hidden="true">${DASH_ICON.check}</span>
              </button>`
              ).join("")}
            </div>
            <div class="dx-label"><span>Your login</span></div>`
                : ""
            }
            <div class="dx-tile">
              <label class="dx-row dx-field">
                <span class="dx-key">Username</span>
                <span class="dx-affix">${esc(urlHost)}</span>
                <input class="dx-input" id="auth-username" name="username" value="${esc(
                  s.authUsername || ""
                )}" placeholder="yourname" autocomplete="username" autocapitalize="none" spellcheck="false" required>
              </label>
              <div class="dx-row dx-field">
                <label class="dx-key" for="auth-password">Password</label>
                <input class="dx-input" id="auth-password" name="password" type="password" value="${esc(
                  s.authPassword || ""
                )}" placeholder="At least 4 characters" autocomplete="${
                  isSignup ? "new-password" : "current-password"
                }" required minlength="4">
                <button type="button" class="pw-toggle-btn" data-action="toggle-password" data-target="auth-password" aria-label="Show password" aria-pressed="false" title="Show password">
                  ${eyeIconSvg(false)}
                </button>
              </div>
              ${
                isSignup
                  ? `
              <div class="dx-row dx-field">
                <label class="dx-key" for="auth-confirm-password">Confirm</label>
                <input class="dx-input" id="auth-confirm-password" name="confirmPassword" type="password" value="${esc(
                  s.authConfirmPassword || ""
                )}" placeholder="Type it again" autocomplete="new-password" required minlength="4">
                <button type="button" class="pw-toggle-btn" data-action="toggle-password" data-target="auth-confirm-password" aria-label="Show confirm password" aria-pressed="false" title="Show confirm password">
                  ${eyeIconSvg(false)}
                </button>
              </div>`
                  : ""
              }
            </div>
            ${isSignup ? `<div id="pw-match-hint" class="pw-match-hint" aria-live="polite"></div>` : ""}
            ${s.authError ? `<div class="err-msg" role="alert">${esc(s.authError)}</div>` : ""}
            <button class="btn btn-primary btn-lg btn-block" type="submit">${
              isSignup ? "Create my page" : "Log in"
            }</button>
          </form>
          <button type="button" class="auth-back" data-action="go-home">${DASH_ICON.left}<span>Back to the Lunex NFC website</span></button>
        </div>
      </div>
      <div class="auth-stage">
        <div class="auth-stage-cap">
          <b>${
            isSignup && s.tryDraft
              ? "The page you designed"
              : isSignup
                ? `This is a ${pageTypeOf(s.signupType).label.toLowerCase()}`
                : "Your card, always editable"
          }</b>
          <span>${
            isSignup && s.tryDraft
              ? "Create your login and it goes live exactly like this. Add a photo and more links next."
              : isSignup
                ? "A sample, so you can see where you’re headed. Scroll it and tap around."
                : "A sample card. Yours opens the same way on every tap."
          }</span>
        </div>
        ${phoneFrameHtml("auth-demo-screen", renderCardInner(demo, { isDemo: true }), {
          url: displayUrlFor(handle || demo.username),
          cls: "auth-phone",
        })}
      </div>
    </div>`;
  }

  function viewDashboard() {
    const a = state.account;
    const publicUrl = publicUrlFor(a.username);
    const isMenuOnly = a.accountType === "menu";
    const isBiz = a.accountType === "business";
    const tabs = /** @type {Array<{id: string, label: string, icon: string, value: string}>} */ (dashTabsFor(a));
    if (!tabs.some((t) => t.id === state.dashTab)) state.dashTab = "profile";
    const tab = state.dashTab;
    const accentHex = accentOf(a);
    const playSplash = Boolean(state.pendingSplash);
    state.pendingSplash = false;
    // The tab only fades in when it is new, not on every edit.
    const freshTab = state.shownTab !== tab;
    state.shownTab = tab;

    const steps = setupSteps(a);
    const doneCount = steps.filter((s) => s.done).length;
    const readiness = calcCompleteness(a);
    const nextStep = steps.find((s) => !s.done);

    /* ---------- Small builders: every block is a label over a tile ---------- */
    /**
     * @param {string} label
     * @param {string} body
     * @param {{aside?: string, hint?: string, spot?: string, step?: string, cls?: string}} [o]
     */
    const sec = (label, body, o = {}) => `
      <section class="dx-sec ${o.cls || ""}" ${o.spot ? `data-spot="${o.spot}"` : ""} ${o.step ? `data-step="${o.step}"` : ""}>
        ${label ? `<div class="dx-label"><span>${label}</span>${o.aside || ""}</div>` : ""}
        ${body}
        ${o.hint ? `<p class="dx-hint">${o.hint}</p>` : ""}
      </section>`;

    /**
     * A settings row: what it is on the left, the value on the right.
     * @param {string} key @param {string} name @param {string} ph
     * @param {{type?: string, attrs?: string}} [o]
     */
    const fieldRow = (key, name, ph, o = {}) => `
      <label class="dx-row dx-field">
        <span class="dx-key">${key}</span>
        <input class="dx-input" ${o.type ? `type="${o.type}"` : ""} data-field="${name}" value="${esc(
          a[name] || ""
        )}" placeholder="${esc(ph)}" ${o.attrs || ""}>
      </label>`;

    /** @param {string} key @param {string} name @param {string} ph @param {number} [rows] */
    const areaRow = (key, name, ph, rows = 3) => `
      <label class="dx-row dx-field is-stack">
        <span class="dx-key">${key}</span>
        <textarea class="dx-input" rows="${rows}" data-field="${name}" placeholder="${esc(ph)}">${esc(a[name] || "")}</textarea>
      </label>`;

    /** @param {string} icon @param {string} action @param {string} title @param {string} [attrs] */
    const iconBtn = (icon, action, title, attrs = "") =>
      `<button type="button" class="dx-ib" data-action="${action}" ${attrs} title="${title}" aria-label="${title}">${icon}</button>`;

    const check = `<span class="dx-check" aria-hidden="true">${DASH_ICON.check}</span>`;

    let title = "";
    let sub = "";
    let main = "";

    /* ============================ Profile ============================ */
    if (tab === "profile") {
      title = isMenuOnly ? "Page details" : "Profile";
      sub = isMenuOnly
        ? "The name, photo and welcome note at the top of your menu."
        : "Everything people see at the top of your card.";

      const statusPresets = isMenuOnly
        ? ["Kitchen Open · Table Menu", "Breakfast Menu", "Lunch & Dinner", "24/7 Room Service"]
        : isBiz
          ? ["Open now", "Walk-ins welcome", "Tap for menu", "Book a table"]
          : ["Available for work", "Open to collaborate", "In a meeting", "Let's connect"];

      const todo = steps.filter((s) => !s.done);
      const setupBlock = todo.length
        ? sec(
            "Finish setting up",
            `<div class="dx-tile">
              <div class="dx-row dx-setup-head">
                <span class="dx-row-text"><b>${doneCount} of ${steps.length} done</b><span>A complete page gets saved and tapped more.</span></span>
                <span class="dx-pct">${readiness}%</span>
              </div>
              <div class="dx-meter is-inset" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${readiness}"><i style="width:${readiness}%"></i></div>
              ${todo
                .slice(0, 3)
                .map(
                  (s) => `
              <button type="button" class="dx-row dx-step" data-action="goto-step" data-tab="${s.tab}" data-focus='${s.focus}'>
                <span class="dx-step-dot" aria-hidden="true"></span>
                <span class="dx-row-text"><b>${s.label}</b></span>
                <span class="dx-row-end">${GLYPH.chev}</span>
              </button>`
                )
                .join("")}
            </div>`,
            { aside: todo.length > 3 ? `<span class="dx-aside">${todo.length - 3} more after these</span>` : "" }
          )
        : "";

      const typeBlock = sec(
        "Page type",
        `<div class="dx-opts dx-opts-3">
          ${PAGE_TYPES.map(
            (t) => `
          <button type="button" class="dx-opt dx-opt-type ${a.accountType === t.id ? "is-on" : ""}" data-action="set-account-type" data-type="${t.id}" aria-pressed="${a.accountType === t.id}">
            <span class="dx-ic">${t.icon}</span>
            <b>${t.label}</b>
            <span>${t.desc}</span>
            ${check}
          </button>`
          ).join("")}
        </div>`
      );

      const avatarOn = !((isMenuOnly || isBiz) && a.hideAvatar);
      const headerBlock = sec(
        "Header",
        `<div class="dx-tile">
          <div class="dx-row dx-media" data-step="cover">
            <div class="dx-media-thumb is-cover" id="cover-preview-wrap">${
              a.coverPhotoUrl ? `<img src="${esc(a.coverPhotoUrl)}" alt="">` : DASH_ICON.photo
            }</div>
            <span class="dx-row-text"><b>Cover photo</b><span>${
              a.coverPhotoUrl ? "Fills the top of your page." : "A wide photo of your space, work or product."
            }</span><span class="dx-status" id="cover-upload-status"></span></span>
            <span class="dx-row-btns">
              <label class="btn btn-ghost btn-sm">${a.coverPhotoUrl ? "Replace" : "Upload"}<input type="file" accept="image/*" data-action="cover-file" hidden></label>
              ${a.coverPhotoUrl ? `<button type="button" class="btn btn-quiet btn-sm" data-action="clear-cover">Remove</button>` : ""}
            </span>
          </div>
          ${
            avatarOn
              ? `
          <div class="dx-row dx-media" data-step="avatar">
            <div class="dx-media-thumb is-avatar ${a.avatarShape === "squircle" ? "is-squircle" : ""}" id="avatar-preview-wrap">${
              a.avatarUrl ? `<img src="${esc(a.avatarUrl)}" alt="">` : `<em>${esc(initialsOf(a))}</em>`
            }</div>
            <span class="dx-row-text"><b>${isMenuOnly || isBiz ? "Logo" : "Profile photo"}</b><span>${
              a.avatarUrl ? "Shown beside your name." : "A square image works best."
            }</span><span class="dx-status" id="avatar-upload-status"></span></span>
            <span class="dx-row-btns">
              <label class="btn btn-ghost btn-sm">${a.avatarUrl ? "Replace" : "Upload"}<input type="file" accept="image/*" data-action="avatar-file" hidden></label>
              ${a.avatarUrl ? `<button type="button" class="btn btn-quiet btn-sm" data-action="clear-avatar">Remove</button>` : ""}
            </span>
          </div>`
              : ""
          }
          ${
            isMenuOnly || isBiz
              ? `
          <label class="dx-row dx-switch-row" data-step="${avatarOn ? "" : "avatar"}">
            <span class="dx-row-text"><b>Show logo on the page</b><span>Turn off for a clean, full-photo header.</span></span>
            <input type="checkbox" class="dx-switch" data-action="toggle-hide-avatar" ${a.hideAvatar ? "" : "checked"}>
          </label>`
              : ""
          }
          ${fieldRow(
            isMenuOnly ? "Name" : isBiz ? "Business name" : "Name",
            "displayName",
            isMenuOnly ? "Saffron & Steam" : isBiz ? "Studio Co." : "Alex Rivera"
          )}
          ${fieldRow(
            isMenuOnly ? "Subtitle" : isBiz ? "Tagline" : "Title",
            "title",
            isMenuOnly ? "Specialty café & all-day kitchen" : isBiz ? "Coffee shop · Since 2019" : "Founder, Studio Co."
          )}
          ${areaRow(
            isMenuOnly ? "Welcome note" : isBiz ? "About" : "Bio",
            "bio",
            isMenuOnly
              ? "Freshly prepared daily. Ask your server about allergies."
              : isBiz
                ? "A line or two about the business"
                : "One or two lines about you"
          )}
        </div>`,
        { spot: "top" }
      );

      const bizBlock = isBiz
        ? sec(
            "Business",
            `<div class="dx-tile">
              <label class="dx-row dx-field">
                <span class="dx-key">Business type</span>
                <select class="dx-input" data-field="businessCategory">
                  ${BUSINESS_CATEGORIES.map(
                    ([id, label]) => `<option value="${id}" ${a.businessCategory === id ? "selected" : ""}>${label}</option>`
                  ).join("")}
                </select>
              </label>
              <label class="dx-row dx-field">
                <span class="dx-key dx-key-g">${GOOGLE_G}<span>Review link</span></span>
                <input class="dx-input" data-field="googleReviewUrl" value="${esc(a.googleReviewUrl)}" placeholder="https://g.page/r/.../review" inputmode="url">
              </label>
            </div>`,
            {
              spot: "review",
              hint: "The business type sets up the right menu or price list. For the review link: find your business on Google Maps → Share → “Write a review”. It becomes the star prompt at the top of your card.",
            }
          )
        : "";

      const contactBlock = !isMenuOnly
        ? sec(
            "Contact",
            `<div class="dx-tile">
              ${fieldRow("Phone", "phone", "+94 72 999 9245", { type: "tel" })}
              ${fieldRow("Email", "email", "you@business.com", { type: "email" })}
              ${fieldRow("Website", "website", "yourbusiness.com", { attrs: 'inputmode="url"' })}
            </div>`,
            {
              spot: "contact",
              hint: isBiz
                ? "Shown as tappable rows, and used for the call button in the bottom bar."
                : "Shown as tappable rows, saved with your contact, and used for the call and email shortcuts.",
            }
          )
        : "";

      const visitBlock = isBiz
        ? sec(
            "Location & hours",
            `<div class="dx-tile">
              ${fieldRow("Address", "address", "123 Main St, Your City")}
              ${areaRow("Opening hours", "openingHours", "Mon–Fri: 9am–6pm\nSat: 10am–4pm\nSun: Closed", 3)}
            </div>`,
            { spot: "visit", hint: `<span data-hours-hint>${hoursHintHtml(a.openingHours)}</span>` }
          )
        : "";

      const statusBlock = sec(
        "Status & badge",
        `<div class="dx-tile">
          ${fieldRow("Status line", "statusText", isMenuOnly ? "Kitchen Open · Table Menu" : isBiz ? "Walk-ins welcome" : "Available for work")}
          <div class="dx-row dx-chiprow">
            ${statusPresets
              .map(
                (txt) =>
                  `<button type="button" class="dx-chip ${a.statusText === txt ? "is-on" : ""}" data-action="set-status-preset" data-status="${esc(
                    txt
                  )}">${esc(txt)}</button>`
              )
              .join("")}
            ${a.statusText ? `<button type="button" class="dx-chip is-quiet" data-action="set-status-preset" data-status="">Clear</button>` : ""}
          </div>
          <label class="dx-row dx-switch-row">
            <span class="dx-row-text"><b>Verified badge</b><span>A blue tick beside your name.</span></span>
            <input type="checkbox" class="dx-switch" data-action="toggle-verified" ${a.verifiedBadge ? "checked" : ""}>
          </label>
        </div>`,
        { spot: "top", hint: "The status line sits under your name with a green dot." }
      );

      const ctaBlock = !isMenuOnly
        ? sec(
            "Featured button",
            `<div class="dx-tile">
              ${fieldRow("Label", "ctaLabel", isBiz ? "Reserve a table" : "Book a 15-min call")}
              ${fieldRow("Opens", "ctaUrl", "https://cal.com/you or a WhatsApp link", { attrs: 'inputmode="url"' })}
            </div>`,
            {
              spot: "cta",
              hint: isBiz
                ? "One highlighted action — bookings, orders, a catalogue. It becomes the main button in the bottom bar."
                : "One highlighted action — a booking page, portfolio or calendar. It sits above your links.",
            }
          )
        : "";

      main = `${setupBlock}${typeBlock}${headerBlock}${bizBlock}${contactBlock}${visitBlock}${statusBlock}${ctaBlock}`;
    } else if (tab === "menu") {
      /* ============================ Menu / price list ============================ */
      const labels = menuLabels(a.businessCategory);
      const isFoodBiz = isMenuOnly || ["restaurant", "cafe", "bar_club"].includes(a.businessCategory);
      const isCarWash = !isMenuOnly && a.businessCategory === "carwash";
      const needsType = isBiz && !a.businessCategory;
      const itemLabel = isMenuOnly ? "Dish / item" : labels.item;
      const priceLabel = isMenuOnly ? "Price" : labels.price;
      const namePh = isMenuOnly ? "Signature Oat Cortado" : labels.ph;
      const pricePh = isMenuOnly ? "LKR 1,450" : labels.phPrice;
      const bizCatLabel = (BUSINESS_CATEGORIES.find((c) => c[0] === a.businessCategory) || [])[1] || "Business";
      const items = Array.isArray(a.menuItems) ? a.menuItems : [];
      const pages = Array.isArray(a.menuPages) ? a.menuPages : [];
      const soldOut = items.filter((/** @type {any} */ m) => m && m.soldOut).length;

      title = isMenuOnly ? "Menu" : labels.section;
      sub = isFoodBiz
        ? "Dishes, prices and photos. Edit anything in place — the card updates as you type."
        : "Items, prices and photos. Edit anything in place — the card updates as you type.";

      const catPh = isFoodBiz
        ? "Specialty Coffee, Mains"
        : isCarWash
          ? "Exterior Wash, Ceramic Coating"
          : a.businessCategory === "salon_spa"
            ? "Hair Care, Facial, Nails, Spa"
            : a.businessCategory === "gym"
              ? "Monthly Plans, Personal Training"
              : a.businessCategory === "retail"
                ? "New Arrivals, Accessories"
                : a.businessCategory === "billiards"
                  ? "Table Rates, Packages"
                  : a.businessCategory === "hotel"
                    ? "Rooms, Transfers, Dining"
                    : "Category / group";
      const descPh = isFoodBiz
        ? "Served with garlic herb butter"
        : isCarWash
          ? "Snow foam wash, tire dressing & interior vacuum"
          : a.businessCategory === "salon_spa"
            ? "Wash, cut, blow dry & styling"
            : a.businessCategory === "gym"
              ? "Unlimited gym floor & cardio access"
              : "What's included in this service or item";
      const bulkPh = isCarWash
        ? "# Exterior Wash&#10;Body Wash &amp; Vacuum - LKR 2,000 | Foam wash + interior vacuum&#10;Wax &amp; Polish - LKR 6,500&#10;# Detailing&#10;Full Interior Detailing - LKR 12,000"
        : a.businessCategory === "salon_spa"
          ? "# Hair Care&#10;Haircut &amp; Blow Dry - LKR 3,500 | Wash, cut &amp; styling&#10;# Spa&#10;60-Min Aromatherapy - LKR 8,500"
          : a.businessCategory === "gym"
            ? "# Memberships&#10;Monthly Full Access - LKR 6,500&#10;Personal Training (12 Sessions) - LKR 28,000"
            : isFoodBiz
              ? "# Coffee&#10;Cappuccino - LKR 1,200 | Double shot with oat milk&#10;Iced Latte - LKR 1,450&#10;# Desserts&#10;Almond Croissant - LKR 1,100"
              : "# Services&#10;Standard Package - LKR 2,500 | Short description&#10;Premium Package - LKR 5,000";

      const sampleChips = isMenuOnly
        ? `<button type="button" class="dx-chip" data-action="load-menu-template" data-tpl="cafe">${DASH_ICON.plus}Café sample</button>
           <button type="button" class="dx-chip" data-action="load-menu-template" data-tpl="restaurant">${DASH_ICON.plus}Restaurant sample</button>
           <button type="button" class="dx-chip" data-action="load-menu-template" data-tpl="hotel">${DASH_ICON.plus}Hotel sample</button>`
        : `<button type="button" class="dx-chip" data-action="load-menu-template" data-tpl="${esc(
            a.businessCategory || "other"
          )}">${DASH_ICON.plus}${esc(bizCatLabel)} sample</button>`;

      if (needsType) {
        main = sec(
          "Start here",
          `<div class="dx-tile">
            <div class="dx-row dx-empty">
              <span class="dx-ic">${DASH_ICON.store}</span>
              <span class="dx-row-text"><b>Choose your business type</b><span>It sets up the right section — a menu, treatments, plans or a price list — with a starter you can edit.</span></span>
            </div>
            <label class="dx-row dx-field">
              <span class="dx-key">Business type</span>
              <select class="dx-input" data-field="businessCategory">
                ${BUSINESS_CATEGORIES.map(
                  ([id, label]) => `<option value="${id}" ${a.businessCategory === id ? "selected" : ""}>${label}</option>`
                ).join("")}
              </select>
            </label>
          </div>`
        );
      } else {
        const itemRows = items
          .map(
            /** @param {any} m @param {number} i */
            (m, i) => `
            <div class="dx-row dx-item ${m.soldOut ? "is-out" : ""}">
              <div class="dx-thumb" role="button" tabindex="0" data-action="menu-photo-trigger" data-i="${i}" title="${
                m.photo ? "Change photo" : "Add a photo"
              }" aria-label="${m.photo ? "Change photo" : "Add a photo"}">
                ${m.photo ? `<img src="${esc(m.photo)}" alt="">` : DASH_ICON.photo}
                <input type="file" accept="image/*" data-action="menu-photo-file" data-i="${i}" hidden>
              </div>
              <div class="dx-item-fields">
                <div class="dx-item-top">
                  <input class="dx-inline is-name" data-menufield="name" data-i="${i}" value="${esc(m.name)}" placeholder="${esc(namePh)}" aria-label="${esc(itemLabel)} name">
                  <input class="dx-inline is-price" data-menufield="price" data-i="${i}" value="${esc(m.price || "")}" placeholder="${esc(pricePh)}" aria-label="${esc(priceLabel)}">
                </div>
                <input class="dx-inline is-desc" data-menufield="desc" data-i="${i}" value="${esc(m.desc || "")}" placeholder="Short description (optional)" aria-label="Description">
                <input class="dx-inline is-cat" data-menufield="category" data-i="${i}" value="${esc(m.category || "")}" placeholder="Category — ${esc(catPh)}" aria-label="Category">
              </div>
              <div class="dx-item-actions">
                <button type="button" class="dx-chip dx-stock ${m.soldOut ? "is-out" : ""}" data-action="toggle-menu-soldout" data-i="${i}" aria-pressed="${Boolean(
                  m.soldOut
                )}" title="${m.soldOut ? "Mark available" : "Mark sold out"}"><i class="dx-dot ${m.soldOut ? "is-off" : "is-ok"}"></i>${
                  m.soldOut ? "Sold out" : "Available"
                }</button>
                <span class="dx-ib-group">
                  ${iconBtn(DASH_ICON.up, "move-menu-item", "Move up", `data-i="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""}`)}
                  ${iconBtn(DASH_ICON.down, "move-menu-item", "Move down", `data-i="${i}" data-dir="1" ${i === items.length - 1 ? "disabled" : ""}`)}
                  ${iconBtn(DASH_ICON.trash, "del-menu-item", "Remove", `data-i="${i}"`)}
                </span>
              </div>
            </div>`
          )
          .join("");

        const listBlock = sec(
          "Items",
          `<div class="dx-tile">
            ${
              itemRows ||
              `<div class="dx-row dx-empty">
                <span class="dx-ic">${DASH_ICON.menu}</span>
                <span class="dx-row-text"><b>Nothing here yet</b><span>Add an item below, paste your whole list, or start from a sample.</span></span>
              </div>`
            }
            <div class="dx-row dx-chiprow"><span class="dx-chiprow-label">Start from</span>${sampleChips}</div>
          </div>`,
          {
            spot: "menu",
            aside: items.length
              ? `<span class="dx-aside">${items.length} item${items.length === 1 ? "" : "s"}${soldOut ? ` · ${soldOut} sold out` : ""}</span>`
              : "",
          }
        );

        const addBlock = sec(
          `Add ${itemLabel.toLowerCase().startsWith("i") ? "an" : "a"} ${itemLabel.toLowerCase()}`,
          `<form data-form="add-menu-item" class="dx-tile">
            <div class="dx-row dx-media">
              <div class="dx-media-thumb is-dish new-dish-photo-preview">${
                state.newMenuPhotoUrl ? `<img src="${esc(state.newMenuPhotoUrl)}" alt="">` : DASH_ICON.photo
              }</div>
              <span class="dx-row-text"><b>Photo</b><span>${
                isFoodBiz ? "Dishes with a photo get picked more." : "Optional — shown beside this item."
              }</span><span class="dx-status" id="new-dish-photo-status"></span></span>
              <span class="dx-row-btns">
                <label class="btn btn-ghost btn-sm">${state.newMenuPhotoUrl ? "Replace" : "Upload"}<input type="file" accept="image/*" data-action="new-menu-photo-file" hidden></label>
                ${state.newMenuPhotoUrl ? `<button type="button" class="btn btn-quiet btn-sm" data-action="clear-new-menu-photo">Remove</button>` : ""}
              </span>
            </div>
            <label class="dx-row dx-field"><span class="dx-key">${esc(itemLabel)}</span><input class="dx-input" name="name" placeholder="${esc(namePh)}" required></label>
            <label class="dx-row dx-field"><span class="dx-key">${esc(priceLabel)}</span><input class="dx-input" name="price" placeholder="${esc(pricePh)}"></label>
            <label class="dx-row dx-field"><span class="dx-key">Category</span><input class="dx-input" name="category" placeholder="${esc(catPh)}"></label>
            <label class="dx-row dx-field"><span class="dx-key">Description</span><input class="dx-input" name="desc" placeholder="${esc(descPh)}"></label>
            <div class="dx-row dx-row-foot"><button class="btn btn-primary" type="submit">Add ${esc(itemLabel.toLowerCase())}</button></div>
          </form>`,
          { step: "add-item", spot: "menu" }
        );

        const bulkBlock = sec(
          "Paste a whole list",
          `<form data-form="bulk-add-menu" class="dx-tile">
            <label class="dx-row dx-field is-stack">
              <span class="dx-key">One item per line</span>
              <textarea class="dx-input is-code" name="bulkText" rows="6" placeholder="${bulkPh}" required></textarea>
            </label>
            <div class="dx-row dx-row-foot"><button class="btn btn-ghost" type="submit">Import all items</button></div>
          </form>`,
          {
            spot: "menu",
            hint: "Start a line with <code>#</code> for a category heading, then write items as <code>Name - Price | Description</code>.",
          }
        );

        const pagesBlock = sec(
          isFoodBiz ? "Printed menu photos" : "Rate card & brochure photos",
          `<div class="dx-tile">
            <div class="dx-row dx-media">
              <span class="dx-ic">${DASH_ICON.photo}</span>
              <span class="dx-row-text"><b>${pages.length ? `${pages.length} page${pages.length === 1 ? "" : "s"}` : "No pages yet"}</b><span>${
                isFoodBiz
                  ? "Already have a designed menu? Add full-page photos — guests tap to zoom."
                  : "Already have a designed rate card? Add photos — customers tap to zoom."
              }</span><span class="dx-status" id="menu-pages-status"></span></span>
              <span class="dx-row-btns">
                <label class="btn btn-ghost btn-sm">Upload photos<input type="file" accept="image/*" multiple data-action="menu-pages-file" hidden></label>
              </span>
            </div>
            ${
              pages.length
                ? `<div class="dx-row dx-pages">
                    ${pages
                      .map(
                        (/** @type {string} */ url, /** @type {number} */ idx) => `
                    <div class="dx-page">
                      <img src="${esc(url)}" alt="Page ${idx + 1}">
                      <div class="dx-page-bar">
                        <span>Page ${idx + 1}</span>
                        <span class="dx-ib-group">
                          ${iconBtn(DASH_ICON.left, "move-menu-page", "Move left", `data-i="${idx}" data-dir="-1" ${idx === 0 ? "disabled" : ""}`)}
                          ${iconBtn(DASH_ICON.right, "move-menu-page", "Move right", `data-i="${idx}" data-dir="1" ${idx === pages.length - 1 ? "disabled" : ""}`)}
                          ${iconBtn(DASH_ICON.trash, "del-menu-page", "Remove", `data-i="${idx}"`)}
                        </span>
                      </div>
                    </div>`
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </div>`,
          { spot: "menu" }
        );

        main = `${listBlock}${addBlock}${bulkBlock}${pagesBlock}`;
      }
    } else if (tab === "links") {
      /* ============================ Links ============================ */
      title = "Links";
      sub = "Every link is a row on your card. Add as many as you like and put the important ones first.";
      const links = a.links || [];
      const newType = LINK_TYPES.some((t) => t[0] === state.newLinkType) ? state.newLinkType : "whatsapp";
      const typeName = (/** @type {string} */ id) => (LINK_TYPES.find((t) => t[0] === id) || [])[1] || "Link";

      const rows = links
        .map(
          /** @param {any} l @param {number} i */
          (l, i) => `
          <div class="dx-row dx-item dx-linkrow">
            ${dxLinkIcon(l.type)}
            <div class="dx-item-fields">
              <input class="dx-inline is-name" data-linkfield="label" data-i="${i}" value="${esc(l.label || "")}" placeholder="${esc(
                typeName(l.type)
              )}" aria-label="Link label">
              <input class="dx-inline is-desc" data-linkfield="url" data-i="${i}" value="${esc(l.url || "")}" placeholder="${esc(
                (LINK_HINTS[l.type] || LINK_HINTS.link).ph
              )}" aria-label="${esc(typeName(l.type))} link" spellcheck="false">
            </div>
            <div class="dx-item-actions">
              <span class="dx-ib-group">
                ${iconBtn(DASH_ICON.up, "move-link", "Move up", `data-i="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""}`)}
                ${iconBtn(DASH_ICON.down, "move-link", "Move down", `data-i="${i}" data-dir="1" ${i === links.length - 1 ? "disabled" : ""}`)}
                ${iconBtn(DASH_ICON.trash, "del-link", "Remove", `data-i="${i}"`)}
              </span>
            </div>
          </div>`
        )
        .join("");

      const listBlock = sec(
        "Your links",
        `<div class="dx-tile">${
          rows ||
          `<div class="dx-row dx-empty">
            <span class="dx-ic">${DASH_ICON.links}</span>
            <span class="dx-row-text"><b>No links yet</b><span>Pick a platform below to add your first one.</span></span>
          </div>`
        }</div>`,
        {
          spot: "links",
          aside: links.length ? `<span class="dx-aside">${links.length} link${links.length === 1 ? "" : "s"} · edit in place</span>` : "",
        }
      );

      const addBlock = sec(
        "Add a link",
        `<form data-form="add-link" id="add-link-form" class="dx-tile">
          <div class="dx-row dx-platforms" role="group" aria-label="Link type">
            ${LINK_TYPES.map(
              ([id, label]) => `
            <button type="button" class="dx-platform ${newType === id ? "is-on" : ""}" data-action="quick-link-type" data-linktype="${id}" aria-pressed="${
              newType === id
            }" title="${esc(label)}">
              ${dxLinkIcon(id)}<span>${esc(label)}</span>
            </button>`
            ).join("")}
            <input type="hidden" name="type" value="${newType}">
          </div>
          <label class="dx-row dx-field"><span class="dx-key">Label</span><input class="dx-input" name="label" placeholder="${esc(
            typeName(newType)
          )}" data-link-label></label>
          <label class="dx-row dx-field"><span class="dx-key" data-link-key>${esc(typeName(newType))}</span><input class="dx-input" name="url" placeholder="${esc(
            LINK_HINTS[newType].ph
          )}" required spellcheck="false" autocapitalize="none"></label>
          <div class="dx-row dx-row-foot">
            <span class="dx-foot-note" data-link-hint>${esc(LINK_HINTS[newType].hint)}</span>
            <button class="btn btn-primary" type="submit">Add link</button>
          </div>
        </form>`,
        {
          spot: "links",
          hint: "A WhatsApp link also adds a WhatsApp shortcut to the bar at the bottom of your card. Write a label like “Instagram · @you” to show a second line.",
        }
      );

      main = `${listBlock}${addBlock}`;
    } else if (tab === "design") {
      /* ============================ Design ============================ */
      title = "Design";
      sub = "Finish, colour and type. Every choice shows on the phone straight away.";
      const curStyle = a.cardStyle || "obsidian";
      const curTap = a.tapEffect || "pulse";
      const curShape = a.avatarShape || "circle";
      const customAccent = Boolean(a.theme && a.theme[0] === "#");
      const bgPresets = ["#FFFFFF", "#0B0B0D", "#F4EFE6", "#101820"];
      const customBg = Boolean(a.cardBg && !bgPresets.includes(a.cardBg));
      const shapes = AVATAR_SHAPES.filter((sh) => sh.id !== "poster" || (!isBiz && !isMenuOnly));

      const finishBlock = sec(
        "Finish",
        `<div class="dx-opts dx-opts-5">
          ${CARD_THEMES.map(
            (t) => `
          <button type="button" class="dx-opt ${curStyle === t.id ? "is-on" : ""}" data-action="set-cardstyle" data-cardstyle="${t.id}" aria-pressed="${
            curStyle === t.id
          }">
            <span class="dx-mini mini-${t.id}" style="--mini-bg:${t.bg};--mini-ink:${t.ink};--accent:${accentHex}">
              <i class="m-av"></i><i class="m-l1"></i><i class="m-l2"></i><i class="m-row"></i><i class="m-btn"></i>
            </span>
            <b>${t.label}</b>
            <span>${t.desc}</span>
            ${check}
          </button>`
          ).join("")}
        </div>`,
        { hint: a.cardBg ? "A custom background is on, so the finish only changes the texture. Reset the background below to see the finish colours." : "" }
      );

      const accentBlock = sec(
        "Accent colour",
        `<div class="dx-tile dx-pad">
          <div class="dx-swatches">
            ${THEMES.map(
              (t) =>
                `<button type="button" class="dx-swatch ${a.theme === t.id ? "is-on" : ""}" style="--sw:${t.hex};--sw-ink:${onAccentFor(
                  t.hex
                )}" data-action="set-theme" data-theme="${t.id}" title="${t.id}" aria-label="${t.id}" aria-pressed="${a.theme === t.id}">${DASH_ICON.check}</button>`
            ).join("")}
            <label class="dx-swatch is-custom ${customAccent ? "is-on" : ""}" style="${
              customAccent ? `--sw:${esc(a.theme)};--sw-ink:${onAccentFor(a.theme)}` : ""
            }" title="Custom colour">
              ${customAccent ? DASH_ICON.check : DASH_ICON.plus}
              <input type="color" data-action="set-custom-theme" value="${customAccent ? esc(a.theme) : "#C68B59"}" aria-label="Custom accent colour">
            </label>
          </div>
        </div>`,
        { hint: "Used for the main button, highlights and your banner art." }
      );

      const fontBlock = sec(
        "Typeface",
        `<div class="dx-opts dx-opts-7">
          ${CARD_FONTS.map(
            (f) => `
          <button type="button" class="dx-opt dx-opt-font ${(a.cardFont || "system") === f.id ? "is-on" : ""}" data-action="set-cardfont" data-font="${f.id}" aria-pressed="${
            (a.cardFont || "system") === f.id
          }">
            <span class="dx-aa" style='${f.preview}'>Aa</span>
            <b>${f.label}</b>
            ${check}
          </button>`
          ).join("")}
        </div>`,
        { hint: "Serif, mono and dot-matrix style the headlines; small text stays easy to read." }
      );

      const headerBlock = sec(
        "Header",
        `<div class="dx-sublabel">${isBiz || isMenuOnly ? "Logo shape" : "Photo style"}</div>
        <div class="dx-opts dx-opts-3">
          ${shapes
            .map(
              (sh) => `
          <button type="button" class="dx-opt dx-opt-row ${curShape === sh.id ? "is-on" : ""}" data-action="set-avatarshape" data-shape="${sh.id}" aria-pressed="${
            curShape === sh.id
          }">
            <span class="dx-shape shape-${sh.id}"></span>
            <b>${sh.id === "poster" ? "Full poster" : sh.label}</b>
            ${check}
          </button>`
            )
            .join("")}
        </div>
        <div class="dx-sublabel">Banner art</div>
        <div class="dx-opts dx-opts-4">
          ${LINE_ART_OPTIONS.map(
            ([id, label]) => `
          <button type="button" class="dx-opt dx-opt-art ${(a.lineArt || "none") === id ? "is-on" : ""}" data-action="set-lineart" data-lineart="${id}" aria-pressed="${
            (a.lineArt || "none") === id
          }">
            <span class="dx-art" style="color:${accentHex}">${id === "none" ? "" : lineArtSvg(id)}</span>
            <b>${label}</b>
            ${check}
          </button>`
          ).join("")}
        </div>`,
        {
          spot: "top",
          hint: a.coverPhotoUrl
            ? "Banner art is hidden while a cover photo is set — remove the cover in Profile to see it."
            : curShape === "poster" && !a.avatarUrl
              ? "Full poster needs a profile photo — upload one in Profile."
              : "Banner art draws behind your name when there’s no cover photo.",
        }
      );

      const linkStyleBlock = !isMenuOnly
        ? sec(
            "Links style",
            `<div class="dx-opts dx-opts-4">
              ${BUTTON_STYLES.map(
                (bs) => `
              <button type="button" class="dx-opt dx-opt-links ${(a.buttonStyle || "outline") === bs.id ? "is-on" : ""}" data-action="set-btnstyle" data-style="${bs.id}" aria-pressed="${
                (a.buttonStyle || "outline") === bs.id
              }">
                <span class="dx-linkmini is-${bs.id}" style="--accent:${accentHex}"><i></i><i></i></span>
                <b>${bs.id === "outline" ? "Grouped" : bs.id === "filled" ? "Tinted" : bs.id === "glass" ? "Frosted" : "Pills"}</b>
                ${check}
              </button>`
              ).join("")}
            </div>`,
            { spot: "links" }
          )
        : "";

      const bgSwatch = (/** @type {string} */ hex, /** @type {string} */ label) =>
        `<button type="button" class="dx-swatch ${(a.cardBg || "") === hex ? "is-on" : ""}" style="--sw:${hex || "#0d0d0f"};--sw-ink:${
          contrastTextFor(hex || "#0d0d0f").text
        }" data-action="set-cardbg" data-bg="${hex}" title="${label}" aria-label="${label}" aria-pressed="${(a.cardBg || "") === hex}">${
          DASH_ICON.check
        }</button>`;
      const bgBlock = sec(
        "Background",
        `<div class="dx-tile dx-pad">
          <div class="dx-swatches">
            ${bgSwatch("", "Use the finish colour")}
            ${bgSwatch("#FFFFFF", "White")}
            ${bgSwatch("#0B0B0D", "Black")}
            ${bgSwatch("#F4EFE6", "Paper")}
            ${bgSwatch("#101820", "Midnight")}
            <label class="dx-swatch is-custom ${customBg ? "is-on" : ""}" style="${
              customBg ? `--sw:${esc(a.cardBg)};--sw-ink:${contrastTextFor(a.cardBg).text}` : ""
            }" title="Custom background">
              ${customBg ? DASH_ICON.check : DASH_ICON.plus}
              <input type="color" data-action="set-custom-cardbg" value="${a.cardBg && a.cardBg[0] === "#" ? esc(a.cardBg) : "#16181D"}" aria-label="Custom background colour">
            </label>
          </div>
        </div>`,
        {
          aside: a.cardBg ? `<button type="button" class="dx-aside-btn" data-action="set-cardbg" data-bg="">Reset to finish</button>` : "",
          hint: "Overrides the finish colour. Text switches between light and dark so it stays readable.",
        }
      );

      const tapBlock = sec(
        "Opening animation",
        `<div class="dx-tile">
          ${TAP_EFFECTS.map(
            (eff) => `
          <button type="button" class="dx-row dx-choice ${curTap === eff.id ? "is-on" : ""}" data-action="set-tapeffect" data-tapeffect="${eff.id}" aria-pressed="${
            curTap === eff.id
          }">
            <span class="dx-row-text"><b>${eff.label}</b><span>${eff.desc}</span></span>
            <span class="dx-radio" aria-hidden="true">${DASH_ICON.check}</span>
          </button>`
          ).join("")}
        </div>`,
        { hint: "How the page arrives after an NFC tap. Choosing one replays it on the phone." }
      );

      main = `${finishBlock}${accentBlock}${fontBlock}${headerBlock}${linkStyleBlock}${bgBlock}${tapBlock}`;
    } else if (tab === "share") {
      /* ============================ Share ============================ */
      title = "Share";
      sub = "One permanent link. Write it to your NFC card once — every edit after that shows up automatically.";
      const waText = encodeURIComponent(`${a.displayName || "My card"} — ${publicUrl}`);
      main = `
        ${sec(
          "Your link",
          `<div class="dx-tile">
            <div class="dx-row dx-linkbar">
              <span class="dx-ic">${DASH_ICON.lock}</span>
              <span class="dx-url" title="${esc(publicUrl)}">${esc(publicUrl)}</span>
              <button type="button" class="btn btn-primary btn-sm" data-action="copy-link">${DASH_ICON.copy}Copy</button>
            </div>
            <a class="dx-row dx-nav-row" href="${esc(publicUrl)}" target="_blank" rel="noopener">
              <span class="dx-ic">${DASH_ICON.open}</span>
              <span class="dx-row-text"><b>Open live card</b><span>See exactly what people get when they tap.</span></span>
              <span class="dx-row-end">${GLYPH.chev}</span>
            </a>
            <button type="button" class="dx-row dx-nav-row" data-action="share-my-link">
              <span class="dx-ic">${DASH_ICON.share}</span>
              <span class="dx-row-text"><b>Share…</b><span>Send the link from this device.</span></span>
              <span class="dx-row-end">${GLYPH.chev}</span>
            </button>
            <a class="dx-row dx-nav-row" href="https://wa.me/?text=${waText}" target="_blank" rel="noopener">
              <span class="dx-ic is-brand">${brandSvg("whatsapp")}</span>
              <span class="dx-row-text"><b>Send on WhatsApp</b><span>Opens a chat with your link ready.</span></span>
              <span class="dx-row-end">${GLYPH.chev}</span>
            </a>
          </div>`
        )}
        ${sec(
          "QR code & contact file",
          `<div class="dx-tile">
            <div class="dx-row dx-qr">
              <div class="dx-qr-box"><div id="qr-holder"></div></div>
              <div class="dx-qr-side">
                <span class="dx-row-text"><b>Scan to open</b><span>Print it on a table tent, a receipt or a poster. It points to the same link.</span></span>
                <span class="dx-row-btns">
                  <button type="button" class="btn btn-ghost btn-sm" data-action="download-qr">${DASH_ICON.download}QR as PNG</button>
                  ${
                    isMenuOnly
                      ? ""
                      : `<button type="button" class="btn btn-ghost btn-sm" data-action="dl-vcard-dash">${DASH_ICON.download}vCard (.vcf)</button>`
                  }
                </span>
              </div>
            </div>
          </div>`
        )}
        ${sec(
          "Write it to your NFC card",
          `<div class="dx-tile">
            ${[
              ["Open <b>NFC Tools</b> on iPhone or Android", "Tap Write → Add a record → URL / URI."],
              ["Paste your link and tap <b>Write</b>", "Hold your Lunex card to the back of the phone until it confirms."],
              ["That’s it — you never rewrite it", "Profile, menu and design changes sync on their own."],
            ]
              .map(
                ([head, detail], i) => `
            <div class="dx-row">
              <span class="dx-ic dx-num">${i + 1}</span>
              <span class="dx-row-text"><b>${head}</b><span>${detail}</span></span>
            </div>`
              )
              .join("")}
          </div>`,
          { hint: "Cards ordered from Lunex arrive already written with this link." }
        )}`;
    } else if (tab === "offers") {
      /* ============================ Offers ============================ */
      const o = offerOf(a);
      const blank = !o.deal && !o.title && !o.text && !o.code && !o.photo;
      title = "Offers";
      sub = "A popup that greets people when they open your card.";

      /** @param {string} key @param {string} name @param {string} ph @param {{type?: string, attrs?: string}} [f] */
      const offerRow = (key, name, ph, f = {}) => `
        <label class="dx-row dx-field">
          <span class="dx-key">${key}</span>
          <input class="dx-input" ${f.type ? `type="${f.type}"` : ""} data-offerfield="${name}" value="${esc(
            /** @type {any} */ (o)[name]
          )}" placeholder="${esc(ph)}" ${f.attrs || ""}>
        </label>`;

      const waLink = (a.links || []).find((/** @type {any} */ l) => l.type === "whatsapp" && l.url);
      const ctaPresets = [
        waLink ? ["Message us", hrefFor(waLink), "WhatsApp"] : null,
        a.phone ? ["Call us", hrefFor({ type: "phone", url: a.phone }), "Call"] : null,
        a.address ? ["Get directions", hrefFor({ type: "location", url: a.address }), "Directions"] : null,
        a.ctaLabel && a.ctaUrl ? [a.ctaLabel, a.ctaUrl, a.ctaLabel] : null,
      ].filter(Boolean);

      main = `
        ${sec(
          "",
          `<div class="dx-tile">
            <label class="dx-row dx-switch-row">
              <span class="dx-row-text offer-status" data-offer-status role="status">${offerStatusHtml(o)}</span>
              <input type="checkbox" class="dx-switch" data-action="toggle-offer" aria-label="Show the offer popup" ${o.on ? "checked" : ""}>
            </label>
          </div>`
        )}
        ${sec(
          "Template",
          `<div class="dx-opts dx-opts-4">
            ${OFFER_TEMPLATES.map(
              (t) => `
            <button type="button" class="dx-opt ${o.template === t.id ? "is-on" : ""}" data-action="set-offer-template" data-template="${t.id}" aria-pressed="${o.template === t.id}">
              <span class="offer-art is-${t.id}" aria-hidden="true">${OFFER_ART[t.id]}</span>
              <b>${t.label}</b>
              <span>${t.desc}</span>
              ${check}
            </button>`
            ).join("")}
          </div>`
        )}
        ${sec(
          "Your offer",
          `<div class="dx-tile">
            ${
              blank
                ? `<div class="dx-row dx-chiprow"><span class="dx-chiprow-label">Start from</span>${offerExamplesFor(a)
                    .map((ex, i) => `<button type="button" class="dx-chip" data-action="load-offer-example" data-i="${i}">${DASH_ICON.plus}${esc(ex.name)}</button>`)
                    .join("")}</div>`
                : ""
            }
            ${
              o.template === "photo"
                ? `<div class="dx-row dx-media">
                    <div class="dx-media-thumb is-cover">${o.photo ? `<img src="${esc(o.photo)}" alt="">` : DASH_ICON.photo}</div>
                    <span class="dx-row-text"><b>Poster or photo</b><span>Shown whole, never cropped. If the poster says it all, leave the rest empty.</span><span class="dx-status" id="offer-photo-status"></span></span>
                    <span class="dx-row-btns">
                      <label class="btn btn-ghost btn-sm">${o.photo ? "Replace" : "Upload"}<input type="file" accept="image/*" data-action="offer-photo-file" hidden></label>
                      ${o.photo ? `<button type="button" class="btn btn-quiet btn-sm" data-action="clear-offer-photo">Remove</button>` : ""}
                    </span>
                  </div>`
                : ""
            }
            ${offerRow(o.template === "deal" || o.template === "ticket" ? "Discount" : "Tag", "deal", o.template === "deal" || o.template === "ticket" ? "20% OFF" : "This weekend", { attrs: 'maxlength="24"' })}
            ${offerRow("Headline", "title", "Happy hour on every table", { attrs: 'maxlength="70"' })}
            <label class="dx-row dx-field is-stack">
              <span class="dx-key">Details</span>
              <textarea class="dx-input" rows="3" maxlength="240" data-offerfield="text" placeholder="When it runs, who it’s for and how to get it">${esc(o.text)}</textarea>
            </label>
            ${o.template === "ticket" ? offerRow("Code", "code", "STUDENT15", { attrs: 'maxlength="20" autocapitalize="characters" autocomplete="off"' }) : ""}
          </div>`,
          { aside: blank ? "" : `<button type="button" class="dx-aside-btn" data-action="clear-offer">Start over</button>` }
        )}
        ${sec(
          "Button",
          `<div class="dx-tile">
            ${
              ctaPresets.length
                ? `<div class="dx-row dx-chiprow">${ctaPresets
                    .map(
                      (p) =>
                        `<button type="button" class="dx-chip ${o.ctaUrl === /** @type {string[]} */ (p)[1] ? "is-on" : ""}" data-action="set-offer-cta" data-label="${esc(
                          /** @type {string[]} */ (p)[0]
                        )}" data-url="${esc(/** @type {string[]} */ (p)[1])}">${esc(/** @type {string[]} */ (p)[2])}</button>`
                    )
                    .join("")}${o.ctaUrl ? `<button type="button" class="dx-chip is-quiet" data-action="set-offer-cta" data-label="" data-url="">No link</button>` : ""}</div>`
                : ""
            }
            ${offerRow("Label", "ctaLabel", o.ctaUrl ? "Get this offer" : "Got it", { attrs: 'maxlength="28"' })}
            ${offerRow("Opens", "ctaUrl", "A web address (optional)", { attrs: 'inputmode="url" autocapitalize="off"' })}
          </div>`,
          { hint: "Without a link, the button just closes the popup. WhatsApp opens with the offer’s name already typed." }
        )}
        ${sec(
          "When to show it",
          `<div class="dx-tile">
            ${offerRow("Starts", "start", "", { type: "date" })}
            ${offerRow("Ends", "end", "", { type: "date" })}
            <label class="dx-row dx-field">
              <span class="dx-key">Show it</span>
              <select class="dx-input" data-offerfield="repeat">
                ${OFFER_REPEAT.map(([id, label]) => `<option value="${id}" ${o.repeat === id ? "selected" : ""}>${label}</option>`).join("")}
              </select>
            </label>
          </div>`,
          { hint: "Dates are optional. The offer runs through the whole end date, then stops by itself." }
        )}`;
    } else if (tab === "analytics") {
      /* ============================ Analytics ============================ */
      title = "Analytics";
      sub = isMenuOnly ? "How often your menu is opened." : "What people tap, and who shared their details with you.";
      const an = a.analytics || { actions: {}, links: {} };
      const act = an.actions || {};
      const lnk = an.links || {};
      const leads = Array.isArray(a.leads) ? a.leads : [];
      const views = a.views || 0;
      const num = (/** @type {any} */ n) => Number(n) || 0;

      /** @type {Array<[string, string, string]>} */
      const actionDefs = [
        ["review", "Google review prompt", DASH_ICON.star],
        ["spotlight", a.ctaLabel ? `Featured · ${a.ctaLabel}` : "Featured button", DASH_ICON.bolt],
        ["offer", "Offer popup button", DASH_ICON.tag],
        ["offer_code", "Offer code copied", DASH_ICON.copy],
        ["vcard", "Save contact", DASH_ICON.profile],
        ["directions", "Directions", DASH_ICON.pin],
        ["quick_phone", "Call shortcut", DASH_ICON.phone],
        ["quick_whatsapp", "WhatsApp shortcut", DASH_ICON.chat],
        ["quick_email", "Email shortcut", DASH_ICON.mail],
        ["quick_website", "Website shortcut", GLYPH.globe],
        ["info_phone", "Contact row · Phone", DASH_ICON.phone],
        ["info_email", "Contact row · Email", DASH_ICON.mail],
        ["info_website", "Contact row · Website", GLYPH.globe],
      ];
      const always = new Set(["vcard", "quick_phone"]);
      if (isBiz) ["review", "directions"].forEach((k) => always.add(k));
      if (a.ctaLabel) always.add("spotlight");
      const actionRows = actionDefs
        .filter(([key]) => always.has(key) || num(act[key]) > 0)
        .map(([key, label, icon]) => ({ label, count: num(act[key]), icon: `<span class="dx-ic">${icon}</span>`, badge: "" }));

      const linkRows = (a.links || []).map((/** @type {any} */ l) => {
        const key = l.id || l.label || l.type;
        const typeLab = (LINK_TYPES.find((t) => t[0] === l.type) || [])[1] || "Link";
        return {
          label: String(l.label || typeLab).split(" · ")[0],
          badge: l.label && String(l.label).split(" · ")[0] !== typeLab ? typeLab : "",
          count: num(lnk[key]),
          icon: dxLinkIcon(l.type),
        };
      });

      const byCount = (/** @type {{count: number}} */ x, /** @type {{count: number}} */ y) => y.count - x.count;
      linkRows.sort(byCount);
      actionRows.sort(byCount);

      const totalButtonTaps =
        Object.values(act).reduce((s, n) => s + num(n), 0) + Object.values(lnk).reduce((s, n) => s + num(n), 0);
      const maxCount = Math.max(1, ...actionRows.map((r) => r.count), ...linkRows.map((r) => r.count));
      const rate = views ? Math.round((totalButtonTaps / views) * 100) : null;
      const showLeads = a.accountType === "personal" || leads.length > 0;

      /** @param {{label: string, count: number, icon: string, badge: string}} r */
      const barRow = (r) => `
        <div class="dx-row dx-bar-row" title="${esc(r.label)}: ${r.count.toLocaleString()} tap${r.count === 1 ? "" : "s"}">
          ${r.icon}
          <div class="dx-bar-main">
            <div class="dx-bar-head">
              <span class="dx-bar-label">${esc(r.label)}${r.badge ? `<em>${esc(r.badge)}</em>` : ""}</span>
              <span class="dx-bar-count">${r.count.toLocaleString()}</span>
            </div>
            <div class="dx-meter"><i style="width:${r.count ? Math.max(1.5, (r.count / maxCount) * 100).toFixed(1) : 0}%"></i></div>
          </div>
        </div>`;

      /** @param {string} value @param {string} label @param {string} note */
      const stat = (value, label, note) => `
        <div class="dx-tile dx-stat">
          <span class="dx-stat-label">${label}</span>
          <b class="dx-stat-val">${value}</b>
          <span class="dx-stat-note">${note}</span>
        </div>`;

      const leadsHtml = leads.length
        ? leads
            .slice()
            .reverse()
            .map(
              (/** @type {any} */ ld, /** @type {number} */ revIdx) => {
                const origIdx = leads.length - 1 - revIdx;
                const dateStr = ld.createdAt
                  ? new Date(ld.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })
                  : "";
                const tel = (ld.phone || "").replace(/[^\d+]/g, "");
                return `
              <div class="dx-row dx-lead">
                <span class="dx-ic is-round">${esc(initialsOf({ displayName: ld.name || "Visitor" }))}</span>
                <div class="dx-row-text">
                  <b>${esc(ld.name || "Visitor")}${dateStr ? `<em>${esc(dateStr)}</em>` : ""}</b>
                  <span>${ld.phone ? `<a href="tel:${esc(tel)}">${esc(ld.phone)}</a>` : ""}${
                    ld.phone && ld.email ? " · " : ""
                  }${ld.email ? `<a href="mailto:${esc(ld.email)}">${esc(ld.email)}</a>` : ""}</span>
                  ${ld.note ? `<p class="dx-lead-note">${esc(ld.note)}</p>` : ""}
                </div>
                <span class="dx-ib-group">
                  ${ld.phone ? `<a class="dx-ib" href="tel:${esc(tel)}" title="Call" aria-label="Call">${DASH_ICON.phone}</a>` : ""}
                  ${
                    ld.phone
                      ? `<a class="dx-ib" href="https://wa.me/${esc(ld.phone.replace(/[^\d]/g, ""))}" target="_blank" rel="noopener" title="Message on WhatsApp" aria-label="Message on WhatsApp">${GLYPH.whatsapp}</a>`
                      : ""
                  }
                  ${iconBtn(DASH_ICON.trash, "del-lead", "Delete contact", `data-i="${origIdx}"`)}
                </span>
              </div>`;
              }
            )
            .join("")
        : `<div class="dx-row dx-empty">
            <span class="dx-ic">${GLYPH.swap}</span>
            <span class="dx-row-text"><b>No contacts yet</b><span>${
"When someone taps the swap button on your card and sends their details, they land here."
            }</span></span>
          </div>`;

      main = `
        <div class="dx-stats">
          ${stat(views.toLocaleString(), "Card taps", "Times your page was opened")}
          ${
            isMenuOnly
              ? stat(String((a.menuItems || []).length), "Menu items", `${(a.menuItems || []).filter((/** @type {any} */ m) => m && m.soldOut).length} marked sold out`)
              : `${stat(totalButtonTaps.toLocaleString(), "Button & link taps", "Everything tapped on the page")}
                 ${stat(rate === null ? "—" : rate + "%", "Tap-through", rate === null ? "Shows after your first tap" : "Button taps per 100 opens")}
                 ${showLeads ? stat(leads.length.toLocaleString(), "Contacts", "People who shared their details") : ""}`
          }
        </div>
        ${
          isMenuOnly
            ? ""
            : `${sec(
                "Links",
                `<div class="dx-tile">${
                  linkRows.length
                    ? linkRows.map(barRow).join("")
                    : `<div class="dx-row dx-empty"><span class="dx-ic">${DASH_ICON.links}</span><span class="dx-row-text"><b>No links to track</b><span>Add links in the Links tab and their taps show here.</span></span></div>`
                }</div>`,
                { aside: `<span class="dx-aside">Taps, most first</span>` }
              )}
              ${sec("Buttons & shortcuts", `<div class="dx-tile">${actionRows.map(barRow).join("")}</div>`, {
                aside: `<span class="dx-aside">Taps, most first</span>`,
              })}
              ${
                showLeads
                  ? sec("Contacts shared with you", `<div class="dx-tile">${leadsHtml}</div>`, {
                      aside: leads.length
                        ? `<button type="button" class="dx-aside-btn" data-action="export-leads">${DASH_ICON.download}Export CSV</button>`
                        : "",
                    })
                  : ""
              }`
        }`;
    } else if (tab === "account") {
      /* ============================ Account ============================ */
      title = "Account";
      sub = "Your login and how this editor looks.";
      main = `
        ${sec(
          "Signed in",
          `<div class="dx-tile">
            <div class="dx-row">
              <span class="dx-ic is-round">${a.avatarUrl ? `<img src="${esc(a.avatarUrl)}" alt="">` : esc(initialsOf(a))}</span>
              <span class="dx-row-text"><b>@${esc(a.username)}</b><span>${pageTypeOf(a.accountType).label} · ${esc(displayUrlFor(a.username))}</span></span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="logout">${DASH_ICON.logout}Log out</button>
            </div>
          </div>`
        )}
        ${sec(
          "Change password",
          `<form data-form="change-password" class="dx-tile">
            <label class="dx-row dx-field"><span class="dx-key">Current</span><input class="dx-input" type="password" name="current" autocomplete="current-password" placeholder="Your current password" required></label>
            <label class="dx-row dx-field"><span class="dx-key">New</span><input class="dx-input" type="password" name="new1" autocomplete="new-password" minlength="4" placeholder="At least 4 characters" required></label>
            <label class="dx-row dx-field"><span class="dx-key">Confirm</span><input class="dx-input" type="password" name="new2" autocomplete="new-password" minlength="4" placeholder="Type it again" required></label>
            <div class="dx-row dx-row-foot">
              ${state.accountError ? `<span class="dx-foot-note err-msg" role="alert">${esc(state.accountError)}</span>` : `<span class="dx-foot-note"></span>`}
              <button class="btn btn-primary" type="submit">Update password</button>
            </div>
          </form>`
        )}
        ${sec(
          "Editor",
          `<div class="dx-tile">
            <div class="dx-row">
              <span class="dx-ic">${state.mode === "light" ? DASH_ICON.sun : DASH_ICON.moon}</span>
              <span class="dx-row-text"><b>Appearance</b><span>Only changes this editor, not your card.</span></span>
              <span class="dx-seg is-sm">
                <button type="button" class="dx-seg-opt ${state.mode !== "light" ? "is-on" : ""}" data-action="set-mode" data-mode="dark" aria-pressed="${state.mode !== "light"}">Dark</button>
                <button type="button" class="dx-seg-opt ${state.mode === "light" ? "is-on" : ""}" data-action="set-mode" data-mode="light" aria-pressed="${state.mode === "light"}">Light</button>
              </span>
            </div>
            <button type="button" class="dx-row dx-nav-row" data-action="go-home">
              <span class="dx-ic">${DASH_ICON.home}</span>
              <span class="dx-row-text"><b>Lunex website</b><span>Order cards and stands, or get help.</span></span>
              <span class="dx-row-end">${GLYPH.chev}</span>
            </button>
          </div>`
        )}`;
    }

    /* ---------- Shell: side list, editor, phone ---------- */
    const saveChip = `<span class="dx-save is-${state.saveState}" data-save-state role="status"><i class="dx-dot"></i><span>${
      SAVE_STATES[state.saveState] || SAVE_STATES.saved
    }</span></span>`;

    const navRow = (/** @type {{id: string, label: string, icon: string, value: string}} */ t) => `
      <a class="dx-row dx-nav-row ${tab === t.id ? "is-on" : ""}" data-action="set-tab" data-tab="${t.id}" href="#" ${
        tab === t.id ? 'aria-current="page"' : ""
      }>
        <span class="dx-ic">${t.icon}</span>
        <span class="dx-row-text"><b>${t.label}</b></span>
        <span class="dx-row-end">${t.value ? `<span class="dx-nav-val">${esc(t.value)}</span>` : ""}${GLYPH.chev}</span>
      </a>`;

    const userAvatar = a.avatarUrl ? `<img src="${esc(a.avatarUrl)}" alt="">` : esc(initialsOf(a));

    const readyTile = nextStep
      ? `<button type="button" class="dx-tile ds-ready" data-action="goto-step" data-tab="${nextStep.tab}" data-focus='${nextStep.focus}'>
          <span class="ds-ready-top"><b>Setup</b><span>${doneCount} of ${steps.length}</span></span>
          <span class="dx-meter"><i style="width:${readiness}%"></i></span>
          <span class="ds-ready-next"><span>Next: ${nextStep.label}</span>${GLYPH.chev}</span>
        </button>`
      : `<button type="button" class="dx-tile ds-ready is-done" data-action="set-tab" data-tab="share">
          <span class="ds-ready-top"><b>Your page is ready</b><span class="dx-dot is-ok"></span></span>
          <span class="ds-ready-next"><span>Share it or write it to your card</span>${GLYPH.chev}</span>
        </button>`;

    /** @param {string} screenId @param {string} cls */
    const phone = (screenId, cls) =>
      phoneFrameHtml(screenId, renderCardInner(a, { animateSplash: playSplash }), {
        url: displayUrlFor(a.username),
        cls,
      });

    const mobilePreviewHtml = state.mobilePreviewOpen
      ? `<div class="modal-overlay dash-preview-modal" data-action="close-mobile-preview-backdrop">
          <div class="mobile-preview-wrap">
            <div class="mobile-preview-head">
              <span class="dx-label"><span>Live preview</span></span>
              <span class="dx-ib-group">
                <button type="button" class="dx-chip" data-action="replay-tap">${DASH_ICON.replay}Replay tap</button>
                ${iconBtn(DASH_ICON.close, "close-mobile-preview", "Close preview")}
              </span>
            </div>
            ${phone("mobile-preview-screen", "dash-phone is-modal")}
          </div>
        </div>`
      : "";

    return `
    <div class="dash">
      <aside class="dash-side">
        <a class="dash-logo" href="/" data-action="go-home" aria-label="Lunex NFC home"><img src="${currentBrandLogo()}" alt="Lunex NFC"></a>
        <div class="dx-tile ds-user">
          <span class="dx-ic is-round">${userAvatar}</span>
          <span class="dx-row-text"><b>${esc(a.displayName || a.username)}</b><span>@${esc(a.username)} · ${
            a.accountType === "menu" ? "Menu" : a.accountType === "business" ? "Business" : "Personal"
          }</span></span>
        </div>
        <nav class="dx-tile ds-nav" aria-label="Editor sections">${tabs.map(navRow).join("")}</nav>
        ${readyTile}
        <div class="ds-spacer"></div>
        <div class="ds-foot">
          ${modeToggleBtn()}
          <button type="button" class="btn btn-quiet btn-sm" data-action="go-home">Main website</button>
          <button type="button" class="btn btn-quiet btn-sm" data-action="logout">Log out</button>
        </div>
      </aside>
      <main class="dash-main">
        <header class="dash-top">
          <a class="dash-logo is-compact" href="/" data-action="go-home" aria-label="Lunex NFC home"><img src="${currentBrandLogo()}" alt="Lunex NFC"></a>
          <div class="dash-top-status">${saveChip}</div>
          <button type="button" class="btn btn-primary btn-sm" data-action="save">Save changes</button>
        </header>
        <nav class="dash-tabs" aria-label="Editor sections">
          ${tabs
            .map(
              (t) =>
                `<a class="dx-chip ${tab === t.id ? "is-on" : ""}" data-action="set-tab" data-tab="${t.id}" href="#" ${
                  tab === t.id ? 'aria-current="page"' : ""
                }>${t.label}</a>`
            )
            .join("")}
        </nav>
        <div class="dash-body ${freshTab ? "is-fresh" : ""}" data-tab="${tab}">
          <div class="dash-title">
            <h1>${esc(title)}</h1>
            <p>${sub}</p>
          </div>
          ${main}
        </div>
      </main>
      <aside class="dash-preview">
        <div class="dp-head">
          <span class="dx-label"><span>Live preview</span></span>
          <button type="button" class="dx-chip" data-action="replay-tap" title="Replay the NFC tap animation">${DASH_ICON.replay}Replay tap</button>
        </div>
        ${phone("preview-screen", "dash-phone")}
        <div class="dx-tile dp-link">
          <span class="dp-url">${DASH_ICON.lock}<span>${esc(displayUrlFor(a.username))}</span></span>
          ${iconBtn(DASH_ICON.copy, "copy-link", "Copy link")}
          <a class="dx-ib" href="${esc(publicUrl)}" target="_blank" rel="noopener" title="Open live card" aria-label="Open live card">${DASH_ICON.open}</a>
        </div>
      </aside>
      <div class="dash-dock">
        <button type="button" class="btn btn-primary btn-lg" data-action="open-mobile-preview">${DASH_ICON.eye}Preview card</button>
        <span class="dash-dock-group">
          ${iconBtn(DASH_ICON.copy, "copy-link", "Copy link")}
          <a class="dx-ib" href="${esc(publicUrl)}" target="_blank" rel="noopener" title="Open live card" aria-label="Open live card">${DASH_ICON.open}</a>
        </span>
      </div>
      ${mobilePreviewHtml}
    </div>`;
  }

  function viewPublic() {
    if (state.publicError) {
      return `<div class="card-page"><div class="card-shell"><div class="empty-card"><div class="brand" style="justify-content:center;margin-bottom:14px;"><img class="brand-logo" style="height:26px;" src="${LOGO_WHITE}" alt="Lunex NFC"></div>This card couldn't load right now.<br>Please check your connection and try again.<br><br><a href="" onclick="location.reload();return false;" style="color:var(--signal);">Try again</a></div></div></div>`;
    }
    if (state.publicMissing) {
      return `<div class="card-page"><div class="card-shell"><div class="empty-card"><div class="brand" style="justify-content:center;margin-bottom:14px;"><img class="brand-logo" style="height:26px;" src="${LOGO_WHITE}" alt="Lunex NFC"></div>This card doesn't exist yet.<br><a href="${esc(
        location.pathname
      )}" style="color:var(--signal);">Create your own →</a></div></div></div>`;
    }
    const a = state.publicData;
    return `<div class="card-page">${renderCardInner(a, {
      animateSplash: true,
      splashFromLoading: true,
    })}</div>`;
  }

  function viewLoading() {
    const handle = location.pathname.replace(/^\/+|\/+$/g, "");
    return `<div class="skeleton-loading" role="status" aria-label="Opening Lunex card">${splashStageHtml(
      LOGO_WHITE,
      displayUrlFor(handle),
      true
    )}</div>`;
  }

  /* ===================== Master View Switcher ===================== */
  function syncLandingHeaderAuthState() {
    const label = state.username ? "My Dashboard" : "Sign in";
    $$("[data-action='go-auth']").forEach((el) => {
      el.textContent = label;
    });
  }

  function renderPortal() {
    const landingRoot = $("#landing-root");
    const portalRoot = $("#portal-root");
    if (!landingRoot || !portalRoot) return;

    const isLanding = state.route === "landing";
    const isEditor = state.route === "auth" || state.route === "dashboard" || state.route === "loading";
    document.body.classList.toggle(
      "light-mode",
      !isLanding && state.mode === "light" && state.route !== "public"
    );
    // The editor is a flat page: no video behind it.
    document.body.classList.toggle("portal-flat", isEditor);
    // The marketing site's light theme (site.css) never reaches cards or the portal.
    document.documentElement.classList.toggle("site-off", !isLanding);
    document.body.classList.toggle("modal-open", state.route === "dashboard" && state.mobilePreviewOpen);

    // Re-rendering keeps the phone where the customer left it.
    const splashing = state.route === "dashboard" && state.pendingSplash;
    const keepScroll =
      state.route === "dashboard" && !state.pendingSplash
        ? ["#preview-screen", "#mobile-preview-screen"].map((sel) => {
            const el = $(sel);
            return el ? el.scrollTop : 0;
          })
        : [0, 0];

    // Half-filled "add" forms survive a re-render (a photo upload re-renders the page).
    /** @type {Record<string, string>} */
    const drafts = {};
    if (state.route === "dashboard") {
      $$("form[data-form] [name]", portalRoot).forEach((el) => {
        const field = /** @type {HTMLInputElement} */ (el);
        const form = field.closest("form");
        if (!form || field.type === "file" || field.type === "password" || field.type === "hidden") return;
        if (field.value) drafts[`${form.dataset.form}/${field.name}`] = field.value;
      });
    }

    if (isLanding) {
      landingRoot.hidden = false;
      portalRoot.hidden = true;
      portalRoot.innerHTML = "";
      syncLandingHeaderAuthState();
      return;
    }

    landingRoot.hidden = true;
    portalRoot.hidden = false;

    if (state.route === "loading") portalRoot.innerHTML = viewLoading();
    else if (state.route === "auth") portalRoot.innerHTML = viewAuth();
    else if (state.route === "dashboard") portalRoot.innerHTML = viewDashboard();
    else if (state.route === "public") portalRoot.innerHTML = viewPublic();

    if (state.route === "dashboard") {
      Object.keys(drafts).forEach((key) => {
        const [formName, fieldName] = key.split("/");
        const field = /** @type {HTMLInputElement | null} */ (
          $(`form[data-form="${formName}"] [name="${fieldName}"]`, portalRoot)
        );
        if (field && !field.value) field.value = drafts[key];
      });
      ["#preview-screen", "#mobile-preview-screen"].forEach((sel, i) => {
        const el = $(sel);
        if (el && keepScroll[i]) el.scrollTop = keepScroll[i];
      });
    }
    fitPhones();

    if (splashing) window.setTimeout(() => syncOfferPreview(true), reducedMotion ? 0 : 1300);
    else syncOfferPreview();

    if (state.route === "dashboard" && state.dashTab === "share") {
      const holder = $("#qr-holder");
      const QRCtor = /** @type {any} */ (window).QRCode;
      if (holder && QRCtor) {
        holder.innerHTML = "";
        const publicUrl = publicUrlFor(state.account.username);
        try {
          new QRCtor(holder, {
            text: publicUrl,
            width: 168,
            height: 168,
            colorDark: "#0E0F13",
            colorLight: "#ffffff",
          });
        } catch (_e) {}
      }
    }

    syncCardScrollState();
  }

  /** Sizes the preview phones to the space they have, so the whole device is always visible. */
  function fitPhones() {
    const root = /** @type {HTMLElement | null} */ ($("#portal-root"));
    if (!root || root.hidden) return;
    const fit = (/** @type {number} */ h, /** @type {number} */ w, /** @type {number} */ min, /** @type {number} */ max) =>
      Math.max(min, Math.min(max, h / 876, w / 417)).toFixed(3);
    const col = $(".dash-preview");
    const colW = col && col.clientWidth ? col.clientWidth - 48 : 320;
    root.style.setProperty("--dash-phone-zoom", fit(window.innerHeight - 178, colW, 0.46, 0.82));
    root.style.setProperty("--modal-phone-zoom", fit(window.innerHeight - 124, window.innerWidth - 40, 0.4, 0.86));
    const stage = $(".auth-stage");
    const stageW = stage && stage.clientWidth ? stage.clientWidth - 64 : 360;
    root.style.setProperty("--auth-phone-zoom", fit(window.innerHeight - 190, stageW, 0.46, 0.84));
  }
  window.addEventListener("resize", fitPhones);

  /**
   * Scrolls the preview phones to the part of the card being edited.
   * @param {string} spot
   */
  function followInPreview(spot) {
    /** @type {Record<string, string>} */
    const targets = {
      review: ".cx-review",
      menu: ".cx-menu, .menu-section, .menu-pills",
      contact: ".cx-kv",
      visit: ".cx-map, .cx-hours",
      links: ".cx-links",
      cta: ".cx-row.is-feature",
    };
    ["#preview-screen", "#mobile-preview-screen"].forEach((sel) => {
      const screen = /** @type {HTMLElement | null} */ ($(sel));
      if (!screen) return;
      let top = 0;
      if (spot !== "top") {
        const el = targets[spot] ? $(targets[spot], screen) : null;
        if (!el) return;
        const phone = /** @type {HTMLElement | null} */ (screen.closest(".phone"));
        const zoom = (phone && parseFloat(getComputedStyle(phone).zoom)) || 1;
        const delta = (el.getBoundingClientRect().top - screen.getBoundingClientRect().top) / zoom;
        top = Math.max(0, screen.scrollTop + delta - 150);
      }
      if (Math.abs(screen.scrollTop - top) < 24) return;
      screen.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
    });
  }

  /**
   * Opens a tab and brings one of its fields into view.
   * @param {string} tab
   * @param {string} selector
   */
  function goToStep(tab, selector) {
    state.dashTab = tab;
    state.accountError = "";
    renderPortal();
    const el = /** @type {HTMLElement | null} */ (selector ? $(selector, $(".dash-body") || document) : null);
    if (!el) {
      window.scrollTo(0, 0);
      return;
    }
    const block = /** @type {HTMLElement} */ (el.closest(".dx-row") || el);
    block.scrollIntoView({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
    block.classList.add("is-flash");
    window.setTimeout(() => block.classList.remove("is-flash"), 1600);
    if (el.matches("input, textarea, select")) el.focus({ preventScroll: true });
  }

  /* ===================== Auth & Data Mutations ===================== */
  function goSignup() {
    if (state.account) {
      state.route = "dashboard";
      renderPortal();
      return;
    }
    state.route = "auth";
    state.authMode = "signup";
    state.authError = "";
    state.authPassword = "";
    state.authConfirmPassword = "";
    renderPortal();
    window.scrollTo(0, 0);
  }

  function goLogin() {
    if (state.account) {
      state.route = "dashboard";
      renderPortal();
      return;
    }
    state.route = "auth";
    state.authMode = "login";
    state.authError = "";
    state.authPassword = "";
    state.authConfirmPassword = "";
    renderPortal();
    window.scrollTo(0, 0);
  }

  function goHome() {
    if (location.search || location.pathname !== SITE_PATH) {
      history.replaceState(null, "", SITE_PATH);
    }
    state.route = "landing";
    renderPortal();
  }

  function updatePasswordMatchHint() {
    const pwEl = /** @type {HTMLInputElement | null} */ ($("#auth-password"));
    const confirmEl = /** @type {HTMLInputElement | null} */ ($("#auth-confirm-password"));
    const hintEl = $("#pw-match-hint");
    if (!pwEl || !confirmEl || !hintEl) return;
    const pw = pwEl.value;
    const cf = confirmEl.value;
    if (!cf) {
      hintEl.textContent = "";
      hintEl.className = "pw-match-hint";
      return;
    }
    if (pw === cf) {
      hintEl.textContent = "Passwords match";
      hintEl.className = "pw-match-hint is-match";
    } else {
      hintEl.textContent = "Passwords do not match";
      hintEl.className = "pw-match-hint is-mismatch";
    }
  }

  /** @param {HTMLFormElement} form */
  async function handleAuthSubmit(form) {
    const usernameInput = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("username")
    );
    const passwordInput = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("password")
    );
    const confirmInput = /** @type {HTMLInputElement | null} */ (
      form.elements.namedItem("confirmPassword")
    );
    const username = usernameInput.value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, "");
    const password = passwordInput.value;
    const confirmPassword = confirmInput ? confirmInput.value : "";

    state.authUsername = username;
    state.authPassword = password;
    state.authConfirmPassword = confirmPassword;

    if (!username) {
      state.authError = "Pick a username with letters or numbers.";
      renderPortal();
      return;
    }

    if (state.authMode === "signup" && RESERVED_HANDLES.has(username)) {
      state.authError = "That username is reserved — try another.";
      renderPortal();
      return;
    }

    if (state.authMode === "signup" && password !== confirmPassword) {
      state.authError = "Passwords do not match. Please check and try again.";
      renderPortal();
      updatePasswordMatchHint();
      return;
    }

    const submitBtn = /** @type {HTMLButtonElement | null} */ (
      form.querySelector('button[type="submit"]')
    );
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Please wait…";
    }

    try {
      const existing = await getAccountStrict(username);

      if (state.authMode === "signup") {
        if (existing) {
          state.authError = "That username is taken — try another.";
          renderPortal();
          return;
        }
        const passHash = await sha256(password);
        const acc = blankAccount(username, state.signupType);
        if (state.tryDraft) {
          const d = state.tryDraft;
          Object.assign(acc, {
            displayName: d.displayName || "",
            title: d.title || "",
            phone: d.phone || "",
            theme: d.theme || acc.theme,
            cardStyle: d.cardStyle || acc.cardStyle,
            links: (d.links || []).map((/** @type {any} */ l) => ({ ...l })),
          });
        }
        acc.passHash = passHash;
        await insertAccount(acc);
        sessionSet(username);
        state.username = username;
        state.account = acc;
        state.tryDraft = null;
        state.route = "dashboard";
        state.dashTab = "profile";
        state.authUsername = "";
        state.authPassword = "";
        state.authConfirmPassword = "";
        renderPortal();
        toast("Your page is live — start customizing.");
      } else {
        if (!existing) {
          state.authError = "No account with that username.";
          renderPortal();
          return;
        }
        const passHash = await sha256(password);
        if (passHash !== existing.passHash) {
          state.authError = "Incorrect password.";
          renderPortal();
          return;
        }
        sessionSet(username);
        state.username = username;
        state.account = existing;
        state.route = "dashboard";
        state.dashTab = "profile";
        state.authUsername = "";
        state.authPassword = "";
        state.authConfirmPassword = "";
        renderPortal();
        toast("Welcome back.");
      }
    } catch (e) {
      console.error(e);
      state.authError = e && e.message ? e.message : String(e);
      renderPortal();
    }
  }

  /** @param {HTMLFormElement} form */
  async function handleAddLink(form) {
    const typeEl = /** @type {HTMLSelectElement} */ (
      form.elements.namedItem("type")
    );
    const labelEl = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("label")
    );
    const urlEl = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("url")
    );
    const type = typeEl.value;
    const label = labelEl.value.trim();
    const url = urlEl.value.trim();
    if (!url) return;
    state.account.links = state.account.links || [];
    state.account.links.push({ id: uid(), type, label, url });
    form.reset();
    renderPortal();
    await persist();
  }

  /** @param {HTMLFormElement} form */
  async function handleChangePassword(form) {
    const current = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("current")
    ).value;
    const new1 = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("new1")
    ).value;
    const new2 = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("new2")
    ).value;
    state.accountError = "";

    if (new1 !== new2) {
      state.accountError = "New passwords don't match.";
      renderPortal();
      return;
    }
    if (new1.length < 4) {
      state.accountError = "New password must be at least 4 characters.";
      renderPortal();
      return;
    }

    const submitBtn = /** @type {HTMLButtonElement | null} */ (
      form.querySelector('button[type="submit"]')
    );
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Please wait…";
    }

    try {
      const fresh = await getAccount(state.account.username);
      if (!fresh) {
        state.accountError = "Couldn't verify your account — try again.";
        renderPortal();
        return;
      }
      const currentHash = await sha256(current);
      if (currentHash !== fresh.passHash) {
        state.accountError = "Current password is incorrect.";
        renderPortal();
        return;
      }

      const newHash = await sha256(new1);
      state.account.passHash = newHash;
      const result = await updateAccount(state.account);
      if (!result.ok) {
        state.accountError =
          "Couldn't save: " +
          (result.error ? result.error.slice(0, 120) : "unknown error");
        renderPortal();
        return;
      }

      form.reset();
      toast("Password updated.");
      renderPortal();
    } catch (e) {
      console.error(e);
      state.accountError = "Something went wrong — try again.";
      renderPortal();
    }
  }

  /** @param {HTMLFormElement} form */
  async function handleAddMenuItem(form) {
    const catEl = /** @type {HTMLInputElement | null} */ (
      form.elements.namedItem("category")
    );
    const descEl = /** @type {HTMLInputElement | null} */ (
      form.elements.namedItem("desc")
    );
    const name = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("name")
    ).value.trim();
    const price = /** @type {HTMLInputElement} */ (
      form.elements.namedItem("price")
    ).value.trim();
    const category = catEl ? catEl.value.trim() : "";
    const desc = descEl ? descEl.value.trim() : "";
    if (!name) return;
    state.account.menuItems = state.account.menuItems || [];
    state.account.menuItems.push({
      id: uid(),
      category,
      name,
      price,
      desc,
      photo: state.newMenuPhotoUrl || "",
    });
    state.newMenuPhotoUrl = "";
    form.reset();
    renderPortal();
    await persist();
  }

  /** @param {HTMLFormElement} form */
  async function handleBulkAddMenu(form) {
    const textEl = /** @type {HTMLTextAreaElement | null} */ (
      form.elements.namedItem("bulkText")
    );
    if (!textEl) return;
    const parsed = parseBulkMenuText(textEl.value);
    if (!parsed.length) {
      toast("No menu items detected — use one item per line.");
      return;
    }
    state.account.menuItems = state.account.menuItems || [];
    state.account.menuItems.push(...parsed);
    form.reset();
    renderPortal();
    await persist();
    toast(`Imported ${parsed.length} menu item${parsed.length === 1 ? "" : "s"}.`);
  }

  let saveSeq = 0;
  async function persist() {
    if (!state.account) return;
    const seq = ++saveSeq;
    setSaveState("saving");
    const result = await updateAccount(state.account);
    // A newer save is already on its way; let that one report.
    if (seq === saveSeq) setSaveState(result.ok ? "saved" : "error");
    if (!result.ok) {
      toast(
        "Couldn't save: " +
          (result.error ? result.error.slice(0, 120) : "unknown error")
      );
    }
  }

  function syncPreviewScreens() {
    const html = renderCardInner(state.account);
    const screen = $("#preview-screen");
    if (screen) screen.innerHTML = html;
    const mobScreen = $("#mobile-preview-screen");
    if (mobScreen) mobScreen.innerHTML = html;
    syncCardScrollState();
  }

  /**
   * @param {string} name
   * @param {any} value
   */
  function setField(name, value) {
    state.account[name] = value;
    syncPreviewScreens();
  }

  function logout() {
    sessionClear();
    state.username = null;
    state.account = null;
    state.authUsername = "";
    state.authPassword = "";
    state.authConfirmPassword = "";
    state.authError = "";
    state.accountError = "";
    state.mobilePreviewOpen = false;
    state.saveState = "saved";
    state.shownTab = "";
    state.dashTab = "profile";
    state.route = "landing";
    if (location.search) {
      history.replaceState(null, "", location.pathname);
    }
    renderPortal();
    syncLandingHeaderAuthState();
    window.scrollTo(0, 0);
    toast("Logged out.");
  }

  /** @param {string} username */
  async function loadPublic(username) {
    state.route = "loading";
    renderPortal();
    try {
      const data = await getAccountStrict(username.toLowerCase());
      state.publicError = false;
      if (!data) {
        state.publicMissing = true;
      } else {
        state.publicData = data;
        state.publicMissing = false;
        data.views = (data.views || 0) + 1;
        saveVisitorChange(
          data.username,
          (fresh) => {
            fresh.views = (fresh.views || 0) + 1;
          },
          "views"
        );
      }
    } catch (e) {
      console.error(e);
      state.publicError = true;
      state.publicMissing = false;
    }
    state.route = "public";
    renderPortal();
    showPublicOffer();
  }

  /* ===================== Landing Page Interactions ===================== */
  // Stat count-up animation
  const statValues = $$(".stat-value");

  /**
   * @param {number} val
   * @param {number} decimals
   * @param {string} suffix
   */
  function formatValue(val, decimals, suffix) {
    return val.toFixed(decimals) + suffix;
  }

  /**
   * @param {Element} el
   * @param {number} index
   */
  function animateStat(el, index) {
    const target = parseFloat(el.getAttribute("data-target") || "0");
    const suffix = el.getAttribute("data-suffix") || "";
    const decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);

    if (reducedMotion) {
      el.textContent = formatValue(target, decimals, suffix);
      return;
    }

    const duration = 1500 + index * 80;
    const delay = 480 + index * 90;

    window.setTimeout(() => {
      const start = performance.now();
      /** @param {number} now */
      function tick(now) {
        const elapsed = now - start;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = target * eased;
        el.textContent = formatValue(current, decimals, suffix);
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          el.textContent = formatValue(target, decimals, suffix);
        }
      }
      requestAnimationFrame(tick);
    }, delay);
  }

  if (statValues.length > 0) {
    if ("IntersectionObserver" in window) {
      const statsObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            statValues.forEach((el, index) => animateStat(el, index));
            statsObserver.disconnect();
          });
        },
        { threshold: 0.25 }
      );
      const statsEl = $(".stats");
      if (statsEl) statsObserver.observe(statsEl);
    } else {
      statValues.forEach((el, index) => animateStat(el, index));
    }
  }

  // Background dimming: one continuous layer on the fixed video that fades in
  // over the first ~70% of the hero's scroll, so sections never show seams.
  {
    const root = document.documentElement;
    let dimFrame = 0;
    const syncBgDim = () => {
      dimFrame = 0;
      const span = Math.max(1, window.innerHeight * 0.7);
      const v = Math.min(1, Math.max(0, window.scrollY / span));
      root.style.setProperty("--bg-dim", v.toFixed(3));
    };
    const queueBgDim = () => {
      if (!dimFrame) dimFrame = window.requestAnimationFrame(syncBgDim);
    };
    window.addEventListener("scroll", queueBgDim, { passive: true });
    window.addEventListener("resize", queueBgDim);
    syncBgDim();
  }

  // Active nav: each page marks its own link (<body data-page>).
  /** @param {string} key */
  function setActiveNav(key) {
    $$("[data-nav]").forEach((link) => {
      const on = link.getAttribute("data-nav") === key;
      link.classList.toggle("is-active", on);
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }
  setActiveNav(SITE_PAGE);

  // Scroll-reveal animation for cards, workflow steps, capabilities, and contact blocks
  const revealEls = $$(".reveal-on-scroll");
  if (revealEls.length > 0 && !reducedMotion && "IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.remove("is-pending");
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" }
    );

    revealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.92) {
        el.classList.add("is-pending");
        revealObserver.observe(el);
      } else {
        el.classList.add("is-visible");
      }
    });
  }

  // Mobile Menu Toggle
  const burger = $(".burger");
  const mobileOverlay = $("#mobile-menu-overlay");

  function openMenu() {
    if (!burger || !mobileOverlay) return;
    burger.setAttribute("aria-expanded", "true");
    mobileOverlay.removeAttribute("hidden");
    document.body.classList.add("menu-open");
  }

  function closeMenu() {
    if (!burger || !mobileOverlay) return;
    burger.setAttribute("aria-expanded", "false");
    mobileOverlay.setAttribute("hidden", "");
    document.body.classList.remove("menu-open");
  }

  if (burger && mobileOverlay) {
    burger.addEventListener("click", () => {
      const isOpen = burger.getAttribute("aria-expanded") === "true";
      if (isOpen) closeMenu();
      else openMenu();
    });

    mobileOverlay.addEventListener("click", (event) => {
      if (event.target === mobileOverlay) closeMenu();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 720 && document.body.classList.contains("menu-open")) {
        closeMenu();
      }
    });
  }

  // Product category filtering
  $$("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.getAttribute("data-filter") || "all";
      $$("[data-filter]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      $$(".product-card").forEach((card) => {
        const cat = card.getAttribute("data-category");
        const show = filter === "all" || cat === filter;
        /** @type {HTMLElement} */ (card).hidden = !show;
        if (show) {
          card.classList.remove("is-pending");
          card.classList.add("is-visible");
        }
      });
      // Hide whichever block (in-stock grid or restocking list) the filter empties.
      const grid = $("#products-grid");
      const restock = $("#restock");
      const anyIn = (el) => !!el && $$(".product-card", el).some((c) => !/** @type {HTMLElement} */ (c).hidden);
      if (grid) /** @type {HTMLElement} */ (grid).hidden = !anyIn(grid);
      if (restock) /** @type {HTMLElement} */ (restock).hidden = !anyIn(restock);
    });
  });

  // Custom Branded NFC Board color switcher (delegated so it works reliably on all devices)
  document.addEventListener("click", (e) => {
    const target = /** @type {HTMLElement | null} */ (e.target);
    const btn = target && target.closest("[data-board-color]");
    if (!btn) return;
    const color = btn.getAttribute("data-board-color") || "Matte Black";
    const isWhite = color.toLowerCase().includes("white");
    $$("[data-board-color]").forEach((b) => b.classList.toggle("is-active", b === btn));
    const blackImg = /** @type {HTMLImageElement | null} */ ($("#custom-board-img"));
    const whiteImg = /** @type {HTMLImageElement | null} */ ($("#custom-board-img-white"));
    if (blackImg && whiteImg) {
      blackImg.hidden = isWhite;
      whiteImg.hidden = !isWhite;
    } else if (blackImg) {
      blackImg.src =
        btn.getAttribute("data-board-img") || "assets/custom-nfc-board-black.jpg";
    }
    const colorLabel = $("#custom-board-color-name");
    if (colorLabel) colorLabel.textContent = color;
    const orderBtn = $("#custom-board-order-btn");
    if (orderBtn) {
      orderBtn.setAttribute("data-order-name", `Custom Branded NFC Board (${color})`);
    }
  });

  // Live Interactive Demo Phone (Personal, Business, Digital Menu)
  const demoMount = $("#landing-demo-phone");
  if (demoMount) {
    demoMount.innerHTML = phoneFrameHtml("landing-demo-screen", "", {
      url: displayUrlFor(DEMO_PROFILES[state.demoKey].username),
      cls: "showcase-phone",
    });
  }

  /** @type {number | undefined} */
  let demoIntroTimer;

  /**
   * @param {{intro?: boolean}} [opts] intro: replay the "NFC tap → page loads" sequence
   */
  function renderDemoShowcase(opts = {}) {
    const screen = /** @type {HTMLElement | null} */ ($("#landing-demo-screen"));
    if (!screen) return;
    const data = DEMO_PROFILES[state.demoKey] || DEMO_PROFILES.personal;
    const phone = screen.closest(".phone");
    const overlays = phone && $(".phone-overlays", phone);
    const urlEl = phone && $("[data-phone-url]", phone);
    if (urlEl) urlEl.textContent = displayUrlFor(data.username);
    window.clearTimeout(demoIntroTimer);
    if (overlays) overlays.innerHTML = "";

    if (!opts.intro || reducedMotion || !overlays) {
      screen.innerHTML = renderCardInner(data, { isDemo: true });
      screen.scrollTop = 0;
      syncCardScrollState();
      return;
    }

    // 1) The NFC banner drops in while the page skeleton shimmers…
    screen.innerHTML = cardSkeletonHtml(data);
    screen.scrollTop = 0;
    const banner = document.createElement("div");
    banner.className = "nfc-banner";
    banner.innerHTML = `
      <span class="nfc-banner-ic">${UI_ICON.nfc}</span>
      <span class="nfc-banner-text"><b>NFC Tag Detected</b><span>Opening ${esc(
        displayUrlFor(data.username)
      )}</span></span>
      <span class="nfc-banner-time">now</span>`;
    overlays.appendChild(banner);

    // 2) …then the real page fades in.
    demoIntroTimer = window.setTimeout(() => {
      screen.innerHTML = renderCardInner(data, { isDemo: true, entering: true });
      syncCardScrollState();
      banner.classList.add("is-leaving");
      window.setTimeout(() => banner.remove(), 420);
    }, 900);
  }
  renderDemoShowcase();

  // Play the tap sequence the first time the phone scrolls into view.
  if (demoMount && !reducedMotion && "IntersectionObserver" in window) {
    const demoObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          demoObserver.disconnect();
          renderDemoShowcase({ intro: true });
        }
      },
      { threshold: 0.45 }
    );
    demoObserver.observe(demoMount);
  }

  $$("[data-demo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextKey = btn.getAttribute("data-demo") || "personal";
      if (nextKey === state.demoKey && $("#landing-demo-screen .card-shell:not(.is-skeleton)")) {
        return;
      }
      state.demoKey = nextKey;
      state.activeMenuCategory = "All";
      state.menuQuery = "";
      $$("[data-demo]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });
      renderDemoShowcase({ intro: true });
    });
  });

  // Order Modal Logic
  const orderModal = $("#order-modal");
  const orderForm = /** @type {HTMLFormElement | null} */ ($("#order-form"));
  const orderConfirmation = $("#order-confirmation");

  function syncOrderCardPreview() {
    const nameEl = $("#olc-engrave-name");
    const typeEl = $("#olc-engrave-type");
    const engraveInput = /** @type {HTMLInputElement | null} */ ($("#o-engrave"));
    const profileSelect = /** @type {HTMLSelectElement | null} */ ($("#o-profile-type"));
    if (nameEl) {
      const val = engraveInput ? engraveInput.value.trim() : "";
      nameEl.textContent = val || "Your Name / Business";
    }
    if (typeEl && profileSelect) {
      typeEl.textContent = `${profileSelect.value} · Lunex NFC`;
    }
  }

  function updateOrderTotals() {
    const qtyEl = $("#order-qty-val");
    const totalEl = $("#order-total-display");
    const labelEl = $("#order-product-label");
    if (labelEl) labelEl.textContent = state.orderProduct.name;
    if (qtyEl) qtyEl.textContent = String(state.orderProduct.qty);
    if (totalEl) {
      totalEl.textContent =
        "LKR " +
        (state.orderProduct.price * state.orderProduct.qty).toLocaleString(
          "en-US"
        );
    }
  }

  /**
   * @param {string} name
   * @param {number} price
   */
  function openOrderModal(name, price) {
    if (!orderModal || !orderForm || !orderConfirmation) return;
    state.orderProduct = { name, price, qty: 1 };
    orderForm.reset();
    orderForm.hidden = false;
    orderConfirmation.hidden = true;
    updateOrderTotals();
    syncOrderCardPreview();
    orderModal.removeAttribute("hidden");
    document.body.classList.add("modal-open");
  }

  const orderEngraveEl = $("#o-engrave");
  if (orderEngraveEl) {
    orderEngraveEl.addEventListener("input", syncOrderCardPreview);
  }
  const orderProfileTypeEl = $("#o-profile-type");
  if (orderProfileTypeEl) {
    orderProfileTypeEl.addEventListener("change", syncOrderCardPreview);
  }

  /* ===================== Design it before you buy (home-page editor) ===================== */
  const tryForm = /** @type {HTMLFormElement | null} */ ($("#try-form"));
  const tryMount = $("#try-phone");
  if (tryForm && tryMount) {
    const TRY_ACCENTS = ["mono", "copper", "gold", "emerald", "sky", "violet", "rose", "crimson"];
    const tryState = { accountType: "personal", theme: "mono", cardStyle: "obsidian" };

    /** @param {string} n */
    const tryVal = (n) => {
      const el = /** @type {HTMLInputElement | null} */ (tryForm.elements.namedItem(n));
      return el ? el.value.trim() : "";
    };
    /** A username-style handle made from the typed name, for the phone's URL bar. */
    const tryHandle = () =>
      cleanUsername(tryVal("displayName").replace(/\s+/g, "")).slice(0, 24) ||
      (tryState.accountType === "business" ? "yourbusiness" : "yourname");

    function tryAccount() {
      const isBiz = tryState.accountType === "business";
      const waRaw = tryVal("whatsapp");
      const waDigits = waRaw.replace(/[^\d]/g, "");
      const ig = tryVal("instagram").replace(/^@+/, "").replace(/[^\w.]/g, "").slice(0, 30);
      const links = [];
      if (waDigits.length >= 6) links.push({ id: "t1", type: "whatsapp", label: `WhatsApp · ${waRaw}`, url: waDigits });
      if (ig) links.push({ id: "t2", type: "instagram", label: `Instagram · @${ig}`, url: `https://instagram.com/${ig}` });
      return {
        ...blankAccount(tryHandle(), tryState.accountType),
        isSample: true,
        displayName: tryVal("displayName") || (isBiz ? "Your Business" : "Your Name"),
        title: tryVal("title") || (isBiz ? "What your business does" : "Your role or tagline"),
        phone: waDigits.length >= 6 ? waRaw : "",
        theme: tryState.theme,
        cardStyle: tryState.cardStyle,
        avatarShape: isBiz ? "squircle" : "circle",
        links,
      };
    }

    tryMount.innerHTML = phoneFrameHtml("try-screen", "", { url: displayUrlFor(tryHandle()), cls: "showcase-phone try-phone" });
    const tryScreen = /** @type {HTMLElement | null} */ ($("#try-screen"));
    const tryUrl = $("[data-phone-url]", tryMount);

    let tryFrame = 0;
    function renderTry() {
      tryFrame = 0;
      if (!tryScreen) return;
      const top = tryScreen.scrollTop;
      tryScreen.innerHTML = renderCardInner(tryAccount(), { isDemo: true });
      tryScreen.scrollTop = top;
      if (tryUrl) tryUrl.textContent = displayUrlFor(tryHandle());
      syncCardScrollState();
    }
    const queueTry = () => {
      if (!tryFrame) tryFrame = window.requestAnimationFrame(renderTry);
    };

    // The preview is look-only: its links and buttons would act on the sample pages.
    tryMount.addEventListener(
      "click",
      (e) => {
        if (/** @type {HTMLElement} */ (e.target).closest(".phone-screen")) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    const accentWrap = $("#try-accents");
    if (accentWrap) {
      accentWrap.innerHTML = TRY_ACCENTS.map((id) => {
        const t = THEMES.find((x) => x.id === id) || THEMES[0];
        const on = id === tryState.theme;
        return `<button type="button" class="try-swatch ${on ? "is-on" : ""}" style="--sw:${t.hex}" data-try-accent="${id}" role="radio" aria-checked="${on}" aria-label="${id}" title="${id}"></button>`;
      }).join("");
    }
    const styleWrap = $("#try-styles");
    if (styleWrap) {
      styleWrap.innerHTML = CARD_THEMES.map((c) => {
        const on = c.id === tryState.cardStyle;
        return `<button type="button" class="try-chip ${on ? "is-on" : ""}" style="--chip-bg:${c.bg}" data-try-style="${c.id}" role="radio" aria-checked="${on}"><i></i>${esc(c.label)}</button>`;
      }).join("");
    }

    /** @param {string} sel @param {Element} picked */
    const markPicked = (sel, picked) =>
      $$(sel, tryForm).forEach((b) => {
        b.classList.toggle("is-on", b === picked);
        b.classList.toggle("is-active", b === picked);
        b.setAttribute("aria-checked", String(b === picked));
      });

    const tryOrderBtn = /** @type {HTMLElement | null} */ ($("[data-try-order]", tryForm));
    function syncTryType() {
      const isBiz = tryState.accountType === "business";
      const nameLabel = $("[data-try-label-name]", tryForm);
      const titleLabel = $("[data-try-label-title]", tryForm);
      const nameInput = /** @type {HTMLInputElement | null} */ ($("#try-name"));
      const titleInput = /** @type {HTMLInputElement | null} */ ($("#try-title"));
      if (nameLabel) nameLabel.textContent = isBiz ? "Business name" : "Your name";
      if (titleLabel) titleLabel.textContent = isBiz ? "What you do" : "Role or tagline";
      if (nameInput) nameInput.placeholder = isBiz ? "Saffron & Steam" : "Amaya Perera";
      if (titleInput) titleInput.placeholder = isBiz ? "Specialty café · Colombo 07" : "Brand Designer · Studio North";
      // Cards are restocking, so personal pages get a restock alert instead of an order.
      if (tryOrderBtn) tryOrderBtn.textContent = isBiz ? "Order a stand with this name" : "Get a card when they're back";
    }
    syncTryType();

    tryForm.addEventListener("input", queueTry);
    tryForm.addEventListener("submit", (e) => e.preventDefault());
    tryForm.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      const typeBtn = t.closest("[data-try-type]");
      const accentBtn = t.closest("[data-try-accent]");
      const styleBtn = t.closest("[data-try-style]");
      if (typeBtn) {
        tryState.accountType = typeBtn.getAttribute("data-try-type") || "personal";
        markPicked("[data-try-type]", typeBtn);
        syncTryType();
        queueTry();
      } else if (accentBtn) {
        tryState.theme = accentBtn.getAttribute("data-try-accent") || "mono";
        markPicked("[data-try-accent]", accentBtn);
        queueTry();
      } else if (styleBtn) {
        tryState.cardStyle = styleBtn.getAttribute("data-try-style") || "obsidian";
        markPicked("[data-try-style]", styleBtn);
        queueTry();
      } else if (t.closest("[data-try-claim]")) {
        const acc = tryAccount();
        // Placeholder copy stays behind; only what the visitor typed is carried over.
        state.tryDraft = {
          ...acc,
          displayName: tryVal("displayName"),
          title: tryVal("title"),
        };
        state.signupType = tryState.accountType;
        if (!state.authUsername && tryVal("displayName")) state.authUsername = tryHandle();
        goSignup();
      } else if (t.closest("[data-try-order]")) {
        const name = tryVal("displayName");
        if (tryState.accountType === "business") {
          openOrderModal("Custom Branded NFC Board (Matte Black)", 7499);
          const engrave = /** @type {HTMLInputElement | null} */ ($("#o-engrave"));
          const type = /** @type {HTMLSelectElement | null} */ ($("#o-profile-type"));
          if (engrave) engrave.value = name;
          if (type) type.value = "Business Page";
          syncOrderCardPreview();
        } else {
          const msg = `Hi Lunex NFC, please let me know when NFC cards are back in stock${name ? ` — I'd like one for "${name}"` : ""}.`;
          window.open("https://wa.me/94729999245?text=" + encodeURIComponent(msg), "_blank", "noopener");
        }
      }
    });

    renderTry();
  }

  // FAQ Accordion
  $$(".faq-q").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".faq-item");
      if (!item) return;
      const isOpen = item.classList.contains("is-open");
      $$(".faq-item").forEach((el) => {
        el.classList.remove("is-open");
        const qBtn = el.querySelector(".faq-q");
        if (qBtn) qBtn.setAttribute("aria-expanded", "false");
      });
      if (!isOpen) {
        item.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
      }
    });
  });

  function closeOrderModal() {
    if (!orderModal) return;
    orderModal.setAttribute("hidden", "");
    document.body.classList.remove("modal-open");
  }

  if (orderModal) {
    orderModal.addEventListener("click", (e) => {
      if (e.target === orderModal) closeOrderModal();
    });
  }

  if (orderForm && orderConfirmation) {
    orderForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const profileType = /** @type {HTMLSelectElement} */ (
        orderForm.elements.namedItem("profileType")
      ).value;
      const engrave = /** @type {HTMLInputElement} */ (
        orderForm.elements.namedItem("engrave")
      ).value.trim();
      const customer = /** @type {HTMLInputElement} */ (
        orderForm.elements.namedItem("customer")
      ).value.trim();
      const contact = /** @type {HTMLInputElement} */ (
        orderForm.elements.namedItem("contact")
      ).value.trim();
      const notes = /** @type {HTMLTextAreaElement} */ (
        orderForm.elements.namedItem("notes")
      ).value.trim();

      const total = state.orderProduct.price * state.orderProduct.qty;
      const ref = "LNX-" + Math.floor(1000 + Math.random() * 9000);
      const summaryText = [
        `Order Ref: ${ref}`,
        `Product: ${state.orderProduct.name} × ${state.orderProduct.qty}`,
        `Total: LKR ${total.toLocaleString("en-US")} (One-time · Free lifetime Lunex profile)`,
        `Profile Type: ${profileType}`,
        `Card Print / Engraving: ${engrave}`,
        `Customer: ${customer} (${contact})`,
        notes ? `Notes / City: ${notes}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const refHeading = $("#order-ref-heading");
      const summaryEl = $("#order-confirm-summary");
      const mailtoEl = /** @type {HTMLAnchorElement | null} */ (
        $("#order-mailto-link")
      );
      const copyBtn = $("#order-copy-btn");

      if (refHeading) refHeading.textContent = `Reference #${ref}`;
      if (summaryEl) summaryEl.textContent = summaryText;
      if (mailtoEl) {
        const waMessage = `Hi Lunex NFC, I'd like to place an order:\n\n${summaryText}`;
        mailtoEl.href = `https://wa.me/94729999245?text=${encodeURIComponent(
          waMessage
        )}`;
      }
      if (copyBtn) {
        copyBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(summaryText);
            toast("Order summary copied.");
          } catch (_err) {
            toast("Copy ready — send to WhatsApp +94 729999245.");
          }
        };
      }

      orderForm.hidden = true;
      orderConfirmation.hidden = false;
    });
  }

  // Contact Inquiry Form
  const contactForm = /** @type {HTMLFormElement | null} */ ($("#contact-form"));
  if (contactForm) {
    contactForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = /** @type {HTMLInputElement} */ (
        contactForm.elements.namedItem("name")
      ).value.trim();
      const email = /** @type {HTMLInputElement} */ (
        contactForm.elements.namedItem("email")
      ).value.trim();
      const topic = /** @type {HTMLSelectElement} */ (
        contactForm.elements.namedItem("topic")
      ).value;
      const message = /** @type {HTMLTextAreaElement} */ (
        contactForm.elements.namedItem("message")
      ).value.trim();

      const feedback = $("#contact-feedback");
      if (feedback) {
        const subject = encodeURIComponent(`Lunex NFC: ${topic} (${name})`);
        const body = encodeURIComponent(
          `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`
        );
        feedback.innerHTML = `Thanks, <b>${esc(
          name
        )}</b>! Your inquiry for <b>${esc(
          topic
        )}</b> is ready. <a href="mailto:lunexnfc@gmail.com?subject=${subject}&body=${body}" style="text-decoration:underline;color:#ffffff;">Click here to send directly via email</a> or reach us at lunexnfc@gmail.com.`;
        feedback.hidden = false;
      }
      contactForm.reset();
      toast("Inquiry prepared.");
    });
  }

  /* ===================== Unified Event Delegation ===================== */
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (document.body.classList.contains("menu-open")) closeMenu();
      if (orderModal && !orderModal.hidden) closeOrderModal();
      if ($("#lunex-menu-lightbox")) {
        closeMenuPhotoLightbox();
        return;
      }
      if ($("#lunex-sheet")) {
        closeSheet();
        return;
      }
      if ($("body > .offer-pop")) {
        closeOffer();
        return;
      }
      if (state.mobilePreviewOpen) {
        state.mobilePreviewOpen = false;
        renderPortal();
      }
      return;
    }
    // Cards, tiles and rows that act as buttons respond to the keyboard too.
    if (event.key === "Enter" || event.key === " ") {
      const el = /** @type {HTMLElement | null} */ (event.target);
      if (el && el.matches && el.matches('[role="button"][data-action]')) {
        event.preventDefault();
        el.click();
      }
    }
  });

  // Compact title bar on scroll (phone previews scroll inside the frame).
  document.addEventListener("scroll", syncCardScrollState, { capture: true, passive: true });

  if (!reducedMotion) {
    document.addEventListener("mousemove", (event) => {
      const target = /** @type {HTMLElement | null} */ (event.target);
      const shell = /** @type {HTMLElement | null} */ (
        target && target.closest(".card-page .card-shell")
      );
      if (!shell) return;
      const rect = shell.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const mx = (((event.clientX - rect.left) / rect.width) * 100).toFixed(1);
      const my = (((event.clientY - rect.top) / rect.height) * 100).toFixed(1);
      shell.style.setProperty("--mx", mx + "%");
      shell.style.setProperty("--my", my + "%");
    });
  }

  document.addEventListener("click", async (e) => {
    const target = /** @type {HTMLElement | null} */ (e.target);
    if (!target) return;

    // Order Card triggers
    const orderBtn = target.closest("[data-order-id]");
    if (orderBtn) {
      const name = orderBtn.getAttribute("data-order-name") || "Lunex NFC Card";
      const price = parseFloat(orderBtn.getAttribute("data-order-price") || "5700");
      openOrderModal(name, price);
      return;
    }

    // Quantity stepper
    const qtyBtn = target.closest("[data-qty]");
    if (qtyBtn) {
      const delta = parseInt(qtyBtn.getAttribute("data-qty") || "0", 10);
      state.orderProduct.qty = Math.max(1, state.orderProduct.qty + delta);
      updateOrderTotals();
      return;
    }

    // Track button / link click analytics on public cards
    const trackEl = target.closest("[data-track-kind]");
    if (trackEl && state.route === "public" && state.publicData) {
      const kind = /** @type {"action" | "link"} */ (
        trackEl.getAttribute("data-track-kind") || "action"
      );
      const key = trackEl.getAttribute("data-track-key") || "";
      trackCardClick(kind, key);
    }

    // The popup has done its job once its button is used; a tap outside dismisses it.
    if (target.closest("a.offer-cta") || target.classList.contains("offer-pop")) {
      closeOffer(target);
      return;
    }

    // Open Auto-Join Wi-Fi QR modal on card tap
    const wifiBtn = target.closest("[data-wifi-copy]");
    if (wifiBtn) {
      e.preventDefault();
      const raw = wifiBtn.getAttribute("data-wifi-copy") || "";
      const labEl = wifiBtn.querySelector(".lab");
      const label = labEl ? labEl.textContent || "Guest Wi-Fi" : "Guest Wi-Fi";
      openWifiModal(raw, label, wifiBtn);
      return;
    }

    // Close sheets and the photo lightbox on backdrop click
    if (target.id === "lunex-sheet") {
      closeSheet();
      return;
    }
    if (target.id === "lunex-menu-lightbox") {
      closeMenuPhotoLightbox();
      return;
    }

    // Copy email or phone
    const copyEmailBtn = target.closest("[data-copy-email]");
    if (copyEmailBtn) {
      const value = copyEmailBtn.getAttribute("data-copy-email") || "";
      try {
        await navigator.clipboard.writeText(value);
        toast("Copied: " + value);
      } catch (_err) {
        toast(value);
      }
      return;
    }

    // Nav links inside landing
    const navEl = target.closest("[data-nav]");
    if (navEl) {
      const key = navEl.getAttribute("data-nav");
      if (key) setActiveNav(key);
      closeMenu();
      return;
    }

    // Portal / App actions
    const el = target.closest("[data-action]");
    if (!el) return;
    const action = el.getAttribute("data-action");

    if (action === "close-order") return closeOrderModal();
    if (action === "go-home") {
      e.preventDefault();
      closeMenu();
      return goHome();
    }
    if (action === "go-auth") {
      closeMenu();
      return state.account ? ((state.route = "dashboard"), renderPortal()) : goLogin();
    }
    if (action === "go-signup") {
      closeMenu();
      return goSignup();
    }
    if (action === "go-login") {
      closeMenu();
      return goLogin();
    }
    if (action === "toggle-mode" || action === "set-mode") {
      state.mode =
        action === "set-mode"
          ? el.getAttribute("data-mode") === "light"
            ? "light"
            : "dark"
          : state.mode === "light"
            ? "dark"
            : "light";
      try {
        localStorage.setItem("lunex_mode", state.mode);
      } catch (_e) {}
      return renderPortal();
    }
    if (action === "set-auth-mode") {
      state.authMode = el.getAttribute("data-mode") || "signup";
      state.authError = "";
      state.authPassword = "";
      state.authConfirmPassword = "";
      return renderPortal();
    }
    if (action === "toggle-password") {
      const targetId = el.getAttribute("data-target");
      const input = targetId ? /** @type {HTMLInputElement | null} */ (document.getElementById(targetId)) : null;
      if (input) {
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        el.innerHTML = eyeIconSvg(show);
        const baseLabel = targetId === "auth-confirm-password" ? "confirm password" : "password";
        const label = show ? `Hide ${baseLabel}` : `Show ${baseLabel}`;
        el.setAttribute("aria-label", label);
        el.setAttribute("title", label);
        el.setAttribute("aria-pressed", show ? "true" : "false");
      }
      return;
    }
    if (action === "set-signup-type") {
      state.signupType = el.getAttribute("data-type") || "personal";
      return renderPortal();
    }
    if (action === "set-tab") {
      e.preventDefault();
      state.dashTab = el.getAttribute("data-tab") || "profile";
      state.accountError = "";
      renderPortal();
      window.scrollTo(0, 0);
      return;
    }
    if (action === "logout") return logout();
    if (action === "save") {
      await persist();
      return toast("Saved.");
    }
    if (action === "set-cardstyle") {
      state.account.cardStyle = el.getAttribute("data-cardstyle") || "obsidian";
      await persist();
      return renderPortal();
    }
    if (action === "set-tapeffect") {
      state.account.tapEffect = el.getAttribute("data-tapeffect") || "pulse";
      await persist();
      state.pendingSplash = true;
      return renderPortal();
    }
    if (action === "set-avatarshape") {
      state.account.avatarShape = el.getAttribute("data-shape") || "circle";
      await persist();
      return renderPortal();
    }
    if (action === "replay-tap") {
      state.pendingSplash = true;
      renderPortal();
      const desktopScreen = $("#preview-screen");
      if (desktopScreen) desktopScreen.scrollTop = 0;
      const mobScreen = $("#mobile-preview-screen");
      if (mobScreen) mobScreen.scrollTop = 0;
      return;
    }
    if (action === "open-mobile-preview") {
      state.mobilePreviewOpen = true;
      return renderPortal();
    }
    if (action === "close-mobile-preview") {
      state.mobilePreviewOpen = false;
      return renderPortal();
    }
    if (action === "close-mobile-preview-backdrop") {
      if (e.target === el) {
        state.mobilePreviewOpen = false;
        return renderPortal();
      }
      return;
    }
    if (action === "set-status-preset") {
      const val = el.getAttribute("data-status") || "";
      state.account.statusText = val;
      await persist();
      return renderPortal();
    }
    if (action === "quick-link-type") {
      const ltype = el.getAttribute("data-linktype") || "website";
      const lname = (LINK_TYPES.find((t) => t[0] === ltype) || [])[1] || "Link";
      const hint = LINK_HINTS[ltype] || LINK_HINTS.link;
      state.newLinkType = ltype;
      const form = /** @type {HTMLFormElement | null} */ ($("#add-link-form"));
      if (form) {
        $$(".dx-platform", form).forEach((btn) => {
          const on = btn === el;
          btn.classList.toggle("is-on", on);
          btn.setAttribute("aria-pressed", String(on));
        });
        const typeEl = /** @type {HTMLInputElement | null} */ (form.elements.namedItem("type"));
        const labelEl = /** @type {HTMLInputElement | null} */ (form.elements.namedItem("label"));
        const urlEl = /** @type {HTMLInputElement | null} */ (form.elements.namedItem("url"));
        if (typeEl) typeEl.value = ltype;
        if (labelEl) labelEl.placeholder = lname;
        const keyEl = $("[data-link-key]", form);
        if (keyEl) keyEl.textContent = lname;
        const hintEl = $("[data-link-hint]", form);
        if (hintEl) hintEl.textContent = hint.hint;
        if (urlEl) {
          urlEl.placeholder = hint.ph;
          urlEl.focus();
        }
      }
      return;
    }
    if (action === "set-account-type") {
      const next = el.getAttribute("data-type") || "personal";
      if (next === state.account.accountType) return;
      state.account.accountType = next;
      renderPortal();
      await persist();
      toast(`Page type set to ${pageTypeOf(next).label.toLowerCase()}.`);
      return;
    }
    if (action === "goto-step") {
      goToStep(el.getAttribute("data-tab") || "profile", el.getAttribute("data-focus") || "");
      return;
    }
    if (action === "clear-cover") {
      state.account.coverPhotoUrl = "";
      renderPortal();
      await persist();
      toast("Cover photo removed.");
      return;
    }
    if (action === "share-my-link") {
      const url = publicUrlFor(state.account.username);
      if (navigator.share) {
        try {
          await navigator.share({ title: state.account.displayName || "Lunex NFC Card", url });
          return;
        } catch (_err) {}
      }
      try {
        await navigator.clipboard.writeText(url);
        toast("Link copied.");
      } catch (_e) {
        toast(url);
      }
      return;
    }
    if (action === "export-leads") {
      const leads = Array.isArray(state.account.leads) ? state.account.leads : [];
      if (!leads.length) {
        toast("No contacts to export yet.");
        return;
      }
      // Visitors type these values, so anything a spreadsheet would run as a formula is quoted.
      const cell = (/** @type {any} */ v) => {
        let text = String(v == null ? "" : v);
        if (/^[=+\-@\t\r]/.test(text) && !/^\+?[\d\s().-]+$/.test(text)) text = "'" + text;
        return `"${text.replace(/"/g, '""')}"`;
      };
      const csv = [
        ["Name", "Phone", "Email", "Note", "Shared on"].join(","),
        ...leads.map((/** @type {any} */ l) => [l.name, l.phone, l.email, l.note, l.createdAt].map(cell).join(",")),
      ].join("\r\n");
      const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
      const dl = document.createElement("a");
      dl.href = url;
      dl.download = `lunex-contacts-${state.account.username}.csv`;
      document.body.appendChild(dl);
      dl.click();
      dl.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(`Exported ${leads.length} contact${leads.length === 1 ? "" : "s"}.`);
      return;
    }
    if (action === "toggle-card-qr") {
      openCardQrSheet(el);
      return;
    }
    if (action === "close-sheet") return closeSheet();
    if (action === "close-offer") return closeOffer(el);
    if (action === "set-offer-template") {
      patchOffer({ template: el.getAttribute("data-template") || "deal" });
      renderPortal();
      await persist();
      return;
    }
    if (action === "load-offer-example") {
      const ex = offerExamplesFor(state.account)[parseInt(el.getAttribute("data-i") || "0", 10)];
      if (!ex) return;
      const { name: _name, ...words } = ex;
      // Sample wording is never published until the owner turns it on.
      patchOffer({ ...words, on: false });
      renderPortal();
      await persist();
      toast("Example added. Change it to match your offer, then turn it on.");
      return;
    }
    if (action === "clear-offer") {
      state.account.offer = { ...offerOf({}), template: offerOf(state.account).template };
      renderPortal();
      await persist();
      toast("Offer cleared.");
      return;
    }
    if (action === "clear-offer-photo") {
      patchOffer({ photo: "" });
      renderPortal();
      await persist();
      return;
    }
    if (action === "set-offer-cta") {
      patchOffer({ ctaLabel: el.getAttribute("data-label") || "", ctaUrl: el.getAttribute("data-url") || "" });
      renderPortal();
      await persist();
      return;
    }
    if (action === "open-dish") {
      openDishSheet(parseInt(el.getAttribute("data-dish") || "-1", 10), el);
      return;
    }
    if (action === "toggle-pick") {
      const acc = currentCardAccount();
      const idx = parseInt(el.getAttribute("data-dish") || "-1", 10);
      const dish = acc && Array.isArray(acc.menuItems) ? acc.menuItems[idx] : null;
      if (!dish) return;
      const picks = loadPicks(acc);
      const key = dishKey(dish, idx);
      const nowOn = !picks.has(key);
      if (nowOn) picks.add(key);
      else picks.delete(key);
      savePicks(acc, picks);
      // Update every heart for this dish in place, then the pills / list.
      $$(`[data-action="toggle-pick"][data-dish="${idx}"]`).forEach((btn) => {
        btn.classList.toggle("is-on", nowOn);
        btn.setAttribute("aria-pressed", String(nowOn));
        const lab = $("span", btn);
        if (lab && btn.classList.contains("dish-pick-btn")) {
          lab.textContent = nowOn ? "Saved to My picks" : "Add to My picks";
        }
      });
      syncPicksDock(acc);
      const openList = $("#lunex-sheet.kind-picks .ios-sheet-body");
      if (openList) openList.innerHTML = picksSheetBody(acc);
      return;
    }
    if (action === "copy-value") {
      const value = el.getAttribute("data-value") || "";
      const label = el.getAttribute("data-copy-label") || "value";
      try {
        await navigator.clipboard.writeText(value);
        toast(`Copied ${label}.`);
      } catch (_e) {
        toast(value);
      }
      return;
    }
    if (action === "clear-menu-search") {
      state.menuQuery = "";
      $$("[data-menu-search]").forEach((inp) => {
        /** @type {HTMLInputElement} */ (inp).value = "";
      });
      $$(".menu-search-clear").forEach((btn) => {
        /** @type {HTMLElement} */ (btn).hidden = true;
      });
      refreshMenuLists();
      const root = el.closest(".menu-search");
      const input = /** @type {HTMLInputElement | null} */ (root && $("input", root));
      if (input) input.focus();
      return;
    }
    if (action === "replay-demo-tap") {
      renderDemoShowcase({ intro: true });
      return;
    }
    if (action === "close-wifi-modal") return closeWifiModal();
    if (action === "copy-wifi-pass") {
      const pass = el.getAttribute("data-pass") || "";
      try {
        await navigator.clipboard.writeText(pass);
        toast("Wi-Fi password copied.");
      } catch (_e) {
        toast(pass);
      }
      return;
    }
    if (action === "open-lead-modal") {
      openLeadModal(el);
      return;
    }
    if (action === "close-lead-modal") return closeLeadModal();
    if (action === "toggle-hide-avatar") {
      state.account.hideAvatar = !state.account.hideAvatar;
      renderPortal();
      await persist();
      toast(
        state.account.hideAvatar
          ? "Profile picture section removed from page."
          : "Profile picture section restored."
      );
      return;
    }
    if (action === "clear-avatar") {
      state.account.avatarUrl = "";
      renderPortal();
      await persist();
      toast("Profile photo cleared.");
      return;
    }
    if (action === "clear-new-menu-photo") {
      state.newMenuPhotoUrl = "";
      renderPortal();
      return;
    }
    if (action === "open-menu-lightbox") {
      const imgUrl = el.getAttribute("data-img") || "";
      openMenuPhotoLightbox(imgUrl, el);
      return;
    }
    if (action === "close-menu-lightbox") return closeMenuPhotoLightbox();
    if (action === "set-menu-cat") {
      const nextCat = el.getAttribute("data-cat") || "All";
      if (nextCat === state.activeMenuCategory) return;
      state.activeMenuCategory = nextCat;
      // Only the dish list reloads (with a skeleton) — the page stays put.
      refreshMenuLists({ skeleton: true });
      return;
    }
    if (action === "load-menu-template") {
      const tpl = el.getAttribute("data-tpl") || "other";
      const rows = MENU_STARTER_TEMPLATES[tpl] || MENU_STARTER_TEMPLATES.other || [];
      if (!rows.length) return;
      state.account.menuItems = state.account.menuItems || [];
      for (const r of rows) {
        state.account.menuItems.push({
          id: uid(),
          category: r.category,
          name: r.name,
          desc: r.desc,
          price: r.price,
          isStarter: true,
        });
      }
      renderPortal();
      await persist();
      toast(`Added ${rows.length} starter items.`);
      return;
    }
    if (action === "toggle-menu-soldout") {
      const idx = parseInt(el.getAttribute("data-i") || "0", 10);
      if (state.account.menuItems && state.account.menuItems[idx]) {
        state.account.menuItems[idx].soldOut = !state.account.menuItems[idx].soldOut;
        renderPortal();
        await persist();
      }
      return;
    }
    if (action === "del-menu-page") {
      const idx = parseInt(el.getAttribute("data-i") || "0", 10);
      if (Array.isArray(state.account.menuPages)) {
        state.account.menuPages.splice(idx, 1);
        renderPortal();
        await persist();
      }
      return;
    }
    if (action === "move-menu-page") {
      const i = parseInt(el.getAttribute("data-i") || "0", 10);
      const dir = parseInt(el.getAttribute("data-dir") || "0", 10);
      const arr = state.account.menuPages || [];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      renderPortal();
      await persist();
      return;
    }
    if (action === "del-lead") {
      const idx = parseInt(el.getAttribute("data-i") || "0", 10);
      if (Array.isArray(state.account.leads)) {
        state.account.leads.splice(idx, 1);
        renderPortal();
        await persist();
      }
      return;
    }
    if (action === "share-card") {
      const acc = currentCardAccount();
      if (!acc) return;
      const shareUrl = cardUrlFor(acc);
      if (navigator.share && state.route === "public") {
        try {
          await navigator.share({
            title: acc.displayName || "Lunex NFC Card",
            url: shareUrl,
          });
          return;
        } catch (_err) {}
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast("Card link copied.");
      } catch (_e) {
        toast(shareUrl);
      }
      return;
    }
    if (action === "download-qr") {
      const holder = $("#qr-holder");
      if (!holder) return;
      const canvas = /** @type {HTMLCanvasElement | null} */ (
        holder.querySelector("canvas")
      );
      const img = /** @type {HTMLImageElement | null} */ (
        holder.querySelector("img")
      );
      const dataUrl = canvas
        ? canvas.toDataURL("image/png")
        : img && img.src
          ? img.src
          : "";
      if (!dataUrl) {
        toast("QR not ready yet.");
        return;
      }
      const dl = document.createElement("a");
      dl.href = dataUrl;
      dl.download = `lunex-qr-${state.account.username}.png`;
      document.body.appendChild(dl);
      dl.click();
      dl.remove();
      toast("QR code downloaded.");
      return;
    }
    if (action === "set-theme") {
      state.account.theme = el.getAttribute("data-theme") || "copper";
      setField("theme", state.account.theme);
      await persist();
      return renderPortal();
    }
    if (action === "set-btnstyle") {
      state.account.buttonStyle = el.getAttribute("data-style") || "outline";
      setField("buttonStyle", state.account.buttonStyle);
      await persist();
      return renderPortal();
    }
    if (action === "set-lineart") {
      state.account.lineArt = el.getAttribute("data-lineart") || "none";
      setField("lineArt", state.account.lineArt);
      await persist();
      return renderPortal();
    }
    if (action === "set-cardbg") {
      state.account.cardBg = el.getAttribute("data-bg") || "";
      setField("cardBg", state.account.cardBg);
      await persist();
      return renderPortal();
    }
    if (action === "set-cardfont") {
      state.account.cardFont = el.getAttribute("data-font") || "system";
      setField("cardFont", state.account.cardFont);
      await persist();
      return renderPortal();
    }
    if (action === "del-link") {
      const idx = parseInt(el.getAttribute("data-i") || "0", 10);
      state.account.links.splice(idx, 1);
      renderPortal();
      return persist();
    }
    if (action === "del-menu-item") {
      const idx = parseInt(el.getAttribute("data-i") || "0", 10);
      state.account.menuItems.splice(idx, 1);
      renderPortal();
      return persist();
    }
    if (action === "menu-photo-trigger") {
      const input = /** @type {HTMLInputElement | null} */ (
        el.querySelector('input[type="file"]')
      );
      if (input) input.click();
      return;
    }
    if (action === "move-link") {
      const i = parseInt(el.getAttribute("data-i") || "0", 10);
      const dir = parseInt(el.getAttribute("data-dir") || "0", 10);
      const arr = state.account.links;
      const j = i + dir;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      renderPortal();
      return persist();
    }
    if (action === "move-menu-item") {
      const i = parseInt(el.getAttribute("data-i") || "0", 10);
      const dir = parseInt(el.getAttribute("data-dir") || "0", 10);
      const arr = state.account.menuItems;
      const j = i + dir;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      renderPortal();
      return persist();
    }
    if (action === "dl-vcard" || action === "dl-vcard-dash") {
      const data = state.route === "public" ? state.publicData : state.account;
      markContactSaved(el);
      return downloadVCard(data);
    }
    if (action === "dl-vcard-demo") {
      const data = currentCardAccount();
      markContactSaved(el);
      return downloadVCard(data);
    }
    if (action === "open-picks") return openPicksSheet(el);
    if (action === "clear-picks") {
      const acc = currentCardAccount();
      if (!acc) return;
      savePicks(acc, new Set());
      $$('[data-action="toggle-pick"]').forEach((btn) => {
        btn.classList.remove("is-on");
        btn.setAttribute("aria-pressed", "false");
      });
      syncPicksDock(acc);
      return closeSheet();
    }
    if (action === "open-menu-search" || action === "close-menu-search") {
      const dock = el.closest(".cx-dock");
      if (!dock) return;
      const opening = action === "open-menu-search";
      dock.classList.toggle("is-searching", opening);
      const input = /** @type {HTMLInputElement | null} */ ($("[data-menu-search]", dock));
      if (opening) {
        if (input) input.focus({ preventScroll: true });
      } else if (state.menuQuery) {
        state.menuQuery = "";
        if (input) input.value = "";
        refreshMenuLists();
      }
      return;
    }
    if (action === "copy-link") {
      const url = publicUrlFor(state.account.username);
      try {
        await navigator.clipboard.writeText(url);
        toast("Link copied.");
      } catch (_e) {
        toast(url);
      }
    }
  });

  document.addEventListener("submit", async (e) => {
    const form = /** @type {HTMLFormElement | null} */ (e.target);
    if (!form || !form.dataset) return;
    if (form.dataset.form === "auth") {
      e.preventDefault();
      await handleAuthSubmit(form);
    } else if (form.dataset.form === "add-link") {
      e.preventDefault();
      await handleAddLink(form);
    } else if (form.dataset.form === "add-menu-item") {
      e.preventDefault();
      await handleAddMenuItem(form);
    } else if (form.dataset.form === "bulk-add-menu") {
      e.preventDefault();
      await handleBulkAddMenu(form);
    } else if (form.dataset.form === "change-password") {
      e.preventDefault();
      await handleChangePassword(form);
    } else if (form.dataset.form === "lead-capture") {
      e.preventDefault();
      const name = /** @type {HTMLInputElement} */ (
        form.elements.namedItem("name")
      ).value.trim();
      const phone = /** @type {HTMLInputElement} */ (
        form.elements.namedItem("phone")
      ).value.trim();
      const email = /** @type {HTMLInputElement} */ (
        form.elements.namedItem("email")
      ).value.trim();
      const note = /** @type {HTMLTextAreaElement} */ (
        form.elements.namedItem("note")
      ).value.trim();
      if (!name || !phone) return;

      const submitBtn = /** @type {HTMLButtonElement | null} */ (
        form.querySelector('button[type="submit"]')
      );
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending…";
      }

      if (state.route === "public" && state.publicData) {
        const lead = { id: uid(), name, phone, email, note, createdAt: new Date().toISOString() };
        const res = await saveVisitorChange(
          state.publicData.username,
          (fresh) => {
            fresh.leads.push(lead);
          },
          "links"
        );
        if (!res.ok) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Send My Contact";
          }
          toast("Couldn't send right now — please try again.");
          return;
        }
        closeLeadModal();
        toast(
          `Contact shared with ${
            state.publicData.displayName || "@" + state.publicData.username
          }!`
        );
      } else {
        closeLeadModal();
        toast("Preview mode: contact would be saved to your Dashboard → Analytics & Leads.");
      }
    }
  });

  document.addEventListener("input", (e) => {
    const target = /** @type {HTMLInputElement | null} */ (e.target);
    if (!target) return;
    if (target.id === "auth-username") {
      state.authUsername = target.value;
      // The sample phone shows the address this username would get.
      const urlEl = $(".auth-phone [data-phone-url]");
      if (urlEl) urlEl.textContent = displayUrlFor(cleanUsername(target.value) || currentCardAccount().username);
      return;
    }
    if (target.id === "auth-password" || target.id === "auth-confirm-password") {
      if (target.id === "auth-password") state.authPassword = target.value;
      if (target.id === "auth-confirm-password") state.authConfirmPassword = target.value;
      updatePasswordMatchHint();
      return;
    }
    if (target.matches && target.matches("[data-menu-search]")) {
      state.menuQuery = target.value;
      // Searching always looks through the whole menu.
      if (target.value.trim()) state.activeMenuCategory = "All";
      const wrap = target.closest(".menu-search");
      const clearBtn = /** @type {HTMLElement | null} */ (wrap && $(".menu-search-clear", wrap));
      if (clearBtn) clearBtn.hidden = !target.value;
      refreshMenuLists();
      return;
    }
    if (!target.dataset || !state.account) return;
    if (target.dataset.action === "set-custom-theme") {
      state.account.theme = target.value;
      setField("theme", target.value);
      return;
    }
    if (target.dataset.action === "set-custom-cardbg") {
      state.account.cardBg = target.value;
      setField("cardBg", target.value);
      return;
    }
    if (target.dataset.menufield) {
      const i = parseInt(target.dataset.i || "0", 10);
      state.account.menuItems[i][target.dataset.menufield] = target.value;
      setSaveState("dirty");
      syncPreviewScreens();
      return;
    }
    if (target.dataset.linkfield) {
      const i = parseInt(target.dataset.i || "0", 10);
      if (state.account.links && state.account.links[i]) {
        state.account.links[i][target.dataset.linkfield] = target.value;
        setSaveState("dirty");
        syncPreviewScreens();
      }
      return;
    }
    if (target.dataset.offerfield) {
      patchOffer({ [target.dataset.offerfield]: target.value });
      setSaveState("dirty");
      return;
    }
    const f = target.dataset.field;
    if (f) {
      setField(f, target.value);
      setSaveState("dirty");
      if (f === "openingHours") {
        const hint = $("[data-hours-hint]");
        if (hint) hint.innerHTML = hoursHintHtml(target.value);
      }
    }
  });

  // Editing a block scrolls the phone to the matching part of the card.
  document.addEventListener("focusin", (e) => {
    if (state.route !== "dashboard") return;
    const target = /** @type {HTMLElement | null} */ (e.target);
    const spot = target && target.closest ? target.closest("[data-spot]") : null;
    if (spot) followInPreview(spot.getAttribute("data-spot") || "");
  });

  document.addEventListener("change", async (e) => {
    const target = /** @type {HTMLInputElement | null} */ (e.target);
    if (!target || !target.dataset || !state.account) return;
    if (target.dataset.action === "toggle-verified") {
      state.account.verifiedBadge = target.checked;
      setField("verifiedBadge", state.account.verifiedBadge);
      await persist();
      return;
    }
    if (target.dataset.action === "toggle-offer") {
      if (target.checked && !offerReady(offerOf(state.account))) {
        target.checked = false;
        toast("Add a headline first.");
        const field = /** @type {HTMLElement | null} */ ($('[data-offerfield="title"]'));
        if (field) field.focus();
        return;
      }
      patchOffer({ on: target.checked });
      renderPortal();
      await persist();
      return;
    }
    if (target.dataset.offerfield) {
      patchOffer({ [target.dataset.offerfield]: target.value });
      await persist();
      return;
    }
    if (target.dataset.action === "offer-photo-file") {
      const file = target.files && target.files[0];
      target.value = "";
      if (!file) return;
      const status = $("#offer-photo-status");
      if (status) status.textContent = "Uploading…";
      try {
        const small = await shrinkImage(file);
        await uploadImageFile(small, (url) => patchOffer({ photo: url }), "offer", "#offer-photo-status", "jpg");
      } catch (_e) {
        if (status) status.textContent = "";
        toast("Couldn't read that image. Try a JPG or PNG.");
      }
      return;
    }
    if (target.dataset.menufield) {
      const i = parseInt(target.dataset.i || "0", 10);
      state.account.menuItems[i][target.dataset.menufield] = target.value;
      await persist();
      return;
    }
    if (target.dataset.linkfield) {
      const i = parseInt(target.dataset.i || "0", 10);
      if (state.account.links && state.account.links[i]) {
        state.account.links[i][target.dataset.linkfield] = target.value.trim();
        await persist();
      }
      return;
    }
    if (target.dataset.action === "set-custom-theme") {
      state.account.theme = target.value;
      await persist();
      return renderPortal();
    }
    if (target.dataset.action === "set-custom-cardbg") {
      state.account.cardBg = target.value;
      await persist();
      return renderPortal();
    }
    if (target.dataset.action === "avatar-file") {
      const file = target.files && target.files[0];
      if (file) {
        openCropper(
          file,
          "avatarUrl",
          "avatar",
          "#avatar-upload-status",
          1,
          "circle"
        );
      }
      target.value = "";
      return;
    }
    if (target.dataset.action === "cover-file") {
      const file = target.files && target.files[0];
      if (file) {
        openCropper(
          file,
          "coverPhotoUrl",
          "cover",
          "#cover-upload-status",
          1,
          "rect"
        );
      }
      target.value = "";
      return;
    }
    if (target.dataset.action === "new-menu-photo-file") {
      const file = target.files && target.files[0];
      if (file) {
        openCropper(
          file,
          (url) => {
            state.newMenuPhotoUrl = url;
          },
          "menu",
          "#new-dish-photo-status",
          1,
          "rect"
        );
      }
      target.value = "";
      return;
    }
    if (target.dataset.action === "menu-pages-file") {
      const files = Array.from(target.files || []);
      if (files.length) {
        const status = $("#menu-pages-status");
        if (status) status.textContent = `Uploading ${files.length} photo${files.length === 1 ? "" : "s"}…`;
        state.account.menuPages = Array.isArray(state.account.menuPages)
          ? state.account.menuPages
          : [];
        let uploaded = 0;
        for (const file of files) {
          if (file.size > 6 * 1024 * 1024) {
            toast(`Skipped ${file.name} (over 6MB).`);
            continue;
          }
          try {
            const url = await uploadBlobToStorage(file, "menupage", "jpg");
            state.account.menuPages.push(url);
            uploaded++;
          } catch (err) {
            console.error(err);
          }
        }
        if (uploaded > 0) {
          renderPortal();
          await persist();
          toast(`Uploaded ${uploaded} menu page${uploaded === 1 ? "" : "s"}.`);
        } else if (status) {
          status.textContent = "";
          toast("Couldn't upload menu photos.");
        }
      }
      target.value = "";
      return;
    }
    if (target.dataset.action === "menu-photo-file") {
      const file = target.files && target.files[0];
      const i = parseInt(target.dataset.i || "0", 10);
      if (file) {
        openCropper(
          file,
          (url) => {
            state.account.menuItems[i].photo = url;
          },
          "menu",
          null,
          1.3,
          "rect"
        );
      }
      target.value = "";
      return;
    }
    const f = target.dataset.field;
    if (f) {
      if (target.tagName === "SELECT") {
        state.account[f] = target.value;
        if (f === "businessCategory" && target.value) {
          const existing = Array.isArray(state.account.menuItems)
            ? state.account.menuItems
            : [];
          const onlyStarters =
            existing.length === 0 || existing.every((m) => Boolean(m && m.isStarter));
          const tplRows = MENU_STARTER_TEMPLATES[target.value];
          if (onlyStarters && tplRows && tplRows.length) {
            state.account.menuItems = tplRows.map((r) => ({
              id: uid(),
              category: r.category,
              name: r.name,
              desc: r.desc,
              price: r.price,
              isStarter: true,
            }));
          }
        }
        await persist();
        return renderPortal();
      }
      await persist();
    }
  });

  /* ===================== Boot ===================== */
  async function boot() {
    try {
      const m = localStorage.getItem("lunex_mode");
      if (m) state.mode = m;
    } catch (_e) {}

    const params = new URLSearchParams(location.search);
    const queryUser = params.get("u");
    const rawPath = location.pathname.replace(/^\/+|\/+$/g, "");
    const pathUser =
      SITE_PAGE === "home" &&
      rawPath &&
      !RESERVED_HANDLES.has(rawPath.toLowerCase()) &&
      !rawPath.includes("/") &&
      rawPath !== "index.html" &&
      !/\.[a-z0-9]+$/i.test(rawPath) &&
      /^[a-z0-9_.-]+$/i.test(rawPath)
        ? rawPath
        : "";
    const publicUser = (SITE_PAGE === "home" && queryUser) || pathUser;
    if (publicUser) {
      if (pathUser && location.pathname.endsWith("/")) {
        history.replaceState(null, "", "/" + encodeURIComponent(pathUser));
      }
      await loadPublic(publicUser);
      return;
    }

    // lunexnfc.com/username/admin opens that page's editor (or its log-in form).
    const adminMatch = rawPath.match(/^([a-z0-9_.-]+)\/admin$/i);
    const adminUser =
      SITE_PAGE === "home" ? cleanUsername(adminMatch ? adminMatch[1] : params.get("admin") || "") : "";
    if (adminUser) {
      state.route = "loading";
      renderPortal();
      // Kept at the root so the page's relative image paths still resolve.
      history.replaceState(null, "", "/?admin=" + encodeURIComponent(adminUser));
    }

    const session = await sessionGet();
    if (session) {
      const acc = await getAccount(session);
      if (acc) {
        state.username = session;
        state.account = acc;
        syncLandingHeaderAuthState();
      }
    }

    if (adminUser) {
      const signedIn = state.account && state.username === adminUser;
      state.route = signedIn ? "dashboard" : "auth";
      state.authMode = "login";
      state.authUsername = adminUser;
      renderPortal();
      return;
    }

    state.route = "landing";
    renderPortal();
  }

  boot();
})();
