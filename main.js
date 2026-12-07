(function () {
  "use strict";

  const LOGO_WHITE = "assets/lunex-logo.png";
  const LOGO_DARK = "assets/lunex-logo-dark.png";

  const SUPABASE_URL = "https://omrfsaxitdflzzlfdgux.supabase.co";
  const SUPABASE_KEY = "sb_publishable_pJ-2e8hVcmpfNJjzLiIkwA_yBEbEmQG";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  const LINK_STROKE_ICON =
    '<path d="M9.5 14.5 14.5 9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M11 7.5 12.4 6a3.3 3.3 0 1 1 4.6 4.6L15.5 12M13 16.5 11.6 18a3.3 3.3 0 1 1-4.6-4.6L8.5 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';

  /** @type {Record<string, string>} */
  const ICONS = {
    whatsapp:
      '<rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#25D366"/><path d="M12 5.4a6.5 6.5 0 0 0-5.6 9.8l-.8 3.1 3.2-.8A6.5 6.5 0 1 0 12 5.4Zm3.7 9.1c-.2.4-.9.8-1.4.9-.4.1-.9.1-1.4-.1-.3-.1-.8-.3-1.4-.5-2.3-1-3.8-3.3-3.9-3.5-.1-.2-.9-1.2-.9-2.4 0-1.1.6-1.7.8-1.9.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .5.4.2.5.7 1.6.7 1.7.1.1.1.3 0 .4-.1.2-.1.3-.3.4l-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.5 1.9 1 .9 1.9 1.2 2.2 1.3.3.1.4.1.6-.1.2-.2.7-.8.9-1 .2-.3.4-.2.6-.1.2.1 1.5.7 1.7.8.3.1.4.2.5.3.1.2.1.7-.1 1.1Z" fill="#FFFFFF"/>',
    location:
      '<rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#FEE2E2"/><path d="M12 4.8c-3.1 0-5.6 2.48-5.6 5.55 0 3.96 4.78 7.95 5.24 8.32a.56.56 0 0 0 .72 0c.46-.37 5.24-4.36 5.24-8.32 0-3.07-2.5-5.55-5.6-5.55Z" fill="#EA4335"/><circle cx="12" cy="10.3" r="2.2" fill="#FFFFFF"/>',
    linkedin:
      '<rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#0A66C2"/><path d="M7.6 9.8v6.8M7.6 6.8v.1" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/><path d="M11.2 16.6V9.8h2v1c.4-.7 1.2-1.2 2.2-1.2 1.7 0 2.7 1.1 2.7 3.1v3.9h-2.1v-3.5c0-1-.4-1.6-1.3-1.6-.9 0-1.4.6-1.4 1.6v3.5h-2.1Z" fill="#FFFFFF"/>',
    facebook:
      '<circle cx="12" cy="12" r="10.5" fill="#1877F2"/><path d="M13.5 19.2v-6.2h2.1l.3-2.4h-2.4V9c0-.7.2-1.2 1.2-1.2h1.3V5.7c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.1-3.2 3.3v1.7H8.8V13h2.1v6.2h2.6Z" fill="#FFFFFF"/>',
    x:
      '<rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0A0A0C" stroke="rgba(255,255,255,0.28)" stroke-width="1"/><path d="M13.3 10.9 18 5.5h-1.1l-4.1 4.7L9.5 5.5H5.8l4.9 7.1L5.8 18.5h1.1l4.3-5 3.5 5h3.7l-5.1-7.6Zm-1.5 1.8-.5-.7-4-5.7h1.7l3.2 4.6.5.7 4.2 6h-1.7l-3.4-4.9Z" fill="#FFFFFF"/>',
    youtube:
      '<rect x="1.5" y="4" width="21" height="16" rx="4.5" fill="#FF0000"/><path d="M10 8.8v6.4l5.6-3.2L10 8.8Z" fill="#FFFFFF"/>',
    tiktok:
      '<rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0B0B0E" stroke="rgba(255,255,255,0.24)" stroke-width="1"/><path d="M13.8 5.3c.4 1.4 1.4 2.4 2.8 2.7v2a4.6 4.6 0 0 1-2.8-.9v4.1a3.7 3.7 0 1 1-3.2-3.7v2a1.7 1.7 0 1 0 1.2 1.7V5.3h2Z" fill="#25F4EE" transform="translate(-0.6 -0.4)"/><path d="M13.8 5.3c.4 1.4 1.4 2.4 2.8 2.7v2a4.6 4.6 0 0 1-2.8-.9v4.1a3.7 3.7 0 1 1-3.2-3.7v2a1.7 1.7 0 1 0 1.2 1.7V5.3h2Z" fill="#FE2C55" transform="translate(0.6 0.4)"/><path d="M13.8 5.3c.4 1.4 1.4 2.4 2.8 2.7v2a4.6 4.6 0 0 1-2.8-.9v4.1a3.7 3.7 0 1 1-3.2-3.7v2a1.7 1.7 0 1 0 1.2 1.7V5.3h2Z" fill="#FFFFFF"/>',
  };

  const BRAND_ICON_TYPES = new Set([
    "phone",
    "email",
    "whatsapp",
    "wifi",
    "website",
    "location",
    "instagram",
    "linkedin",
    "facebook",
    "x",
    "youtube",
    "tiktok",
    "link",
  ]);

  /**
   * @param {string} type
   */
  function iconSvg(type) {
    if (type === "phone") {
      return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#22C55E"/><g transform="translate(12 12) scale(0.68) translate(-12 -12)"><path d="M6.6 10.8c1.4 2.8 3.8 5.2 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.4c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.4 0 .8-.2 1.1L6.6 10.8Z" fill="#FFFFFF"/></g></svg>`;
    }
    if (type === "email") {
      return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#EA4335"/><rect x="5.2" y="6.8" width="13.6" height="10.4" rx="2" fill="none" stroke="#FFFFFF" stroke-width="1.8"/><path d="M5.8 7.6 12 12.4l6.2-4.8" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    if (type === "wifi") {
      return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#0891B2"/><g transform="translate(0 -1)"><path d="M5.6 10.2a9.1 9.1 0 0 1 12.8 0" fill="none" stroke="#FFFFFF" stroke-width="1.85" stroke-linecap="round"/><path d="M8 13a5.7 5.7 0 0 1 8 0" fill="none" stroke="#FFFFFF" stroke-width="1.85" stroke-linecap="round"/><path d="M10.4 15.7a2.3 2.3 0 0 1 3.2 0" fill="none" stroke="#FFFFFF" stroke-width="1.85" stroke-linecap="round"/><circle cx="12" cy="18.1" r="1.25" fill="#FFFFFF"/></g></svg>`;
    }
    if (type === "website") {
      return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#2563EB"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#FFFFFF" stroke-width="1.65"/><path d="M5.7 12h12.6M12 5.5c1.8 1.9 2.7 4.1 2.7 6.5s-.9 4.6-2.7 6.5c-1.8-1.9-2.7-4.1-2.7-6.5S10.2 7.4 12 5.5Z" fill="none" stroke="#FFFFFF" stroke-width="1.65"/></svg>`;
    }
    if (type === "instagram") {
      const gid = `lunex-ig-${++iconUid}`;
      return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${gid}" x1="15%" y1="90%" x2="85%" y2="10%"><stop offset="0%" stop-color="#FD5949"/><stop offset="50%" stop-color="#D6249F"/><stop offset="100%" stop-color="#285AEB"/></linearGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#${gid})"/><rect x="5.4" y="5.4" width="13.2" height="13.2" rx="4" fill="none" stroke="#FFFFFF" stroke-width="1.7"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="#FFFFFF" stroke-width="1.7"/><circle cx="16.1" cy="7.9" r="1" fill="#FFFFFF"/></svg>`;
    }
    if (ICONS[type]) {
      const cls = BRAND_ICON_TYPES.has(type) ? ' class="brand-svg"' : "";
      return `<svg${cls} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${ICONS[type]}</svg>`;
    }
    return `<svg class="brand-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#7C3AED"/><g transform="translate(12 12) scale(0.76) translate(-12 -12)"><path d="M9.5 14.5 14.5 9.5" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/><path d="M11 7.5 12.4 6a3.3 3.3 0 1 1 4.6 4.6L15.5 12M13 16.5 11.6 18a3.3 3.3 0 1 1-4.6-4.6L8.5 12" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/></g></svg>`;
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
    {
      id: "obsidian",
      label: "Obsidian Glass",
      desc: "Carbon frosted depth",
      previewBg: "linear-gradient(155deg, #1a1a1f 0%, #09090b 100%)",
      previewBorder: "rgba(255,255,255,0.22)",
      previewText: "#ffffff",
    },
    {
      id: "titanium",
      label: "Titanium Metal",
      desc: "Brushed metallic sheen",
      previewBg: "linear-gradient(135deg, #323338 0%, #17181c 58%, #25262b 100%)",
      previewBorder: "rgba(255,255,255,0.34)",
      previewText: "#f4f4f6",
    },
    {
      id: "aurora",
      label: "Midnight Aurora",
      desc: "Ambient accent glow",
      previewBg: "radial-gradient(circle at 25% 15%, rgba(255,255,255,0.18), transparent 55%), linear-gradient(170deg, #131318 0%, #08080a 100%)",
      previewBorder: "rgba(255,255,255,0.25)",
      previewText: "#ffffff",
    },
    {
      id: "ivory",
      label: "Warm Ivory",
      desc: "Editorial gallery paper",
      previewBg: "linear-gradient(160deg, #fbf8f1 0%, #ede6d8 100%)",
      previewBorder: "rgba(0,0,0,0.14)",
      previewText: "#161513",
    },
    {
      id: "matrix",
      label: "Dot Matrix",
      desc: "Signature grid studio",
      previewBg: "radial-gradient(rgba(255,255,255,0.2) 1px, transparent 1px) 0 0 / 8px 8px, #0b0b0d",
      previewBorder: "rgba(255,255,255,0.26)",
      previewText: "#ffffff",
    },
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
  ];

  const BUTTON_STYLES = [
    { id: "outline", label: "Outline" },
    { id: "filled", label: "Filled" },
    { id: "glass", label: "Frosted Glass" },
    { id: "pill", label: "Glow Pill" },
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
      username: "dulinanemitha",
      accountType: "personal",
      displayName: "Dulina Nemitha",
      title: "Founder · Lunex NFC",
      bio: "Designing tap-ready smart NFC cards and live editable digital identities.",
      avatarUrl: "",
      coverPhotoUrl: "",
      phone: "+94 729999245",
      email: "lunexnfc@gmail.com",
      website: "lunexnfc.com",
      lineArt: "waves",
      cardStyle: "obsidian",
      tapEffect: "pulse",
      avatarShape: "circle",
      statusText: "Available · Custom NFC Orders",
      ctaLabel: "Order Your Lunex NFC Card",
      ctaUrl: "#products",
      verifiedBadge: true,
      cardFont: "grotesk",
      cardBg: "",
      theme: "mono",
      buttonStyle: "glass",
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
      avatarUrl: "",
      coverPhotoUrl: "",
      phone: "+94 729999245",
      email: "lunexnfc@gmail.com",
      website: "lunexnfc.com",
      googleReviewUrl: "#contact",
      address: "123 Studio Ave, Downtown",
      openingHours: "Mon–Fri: 7:30am – 6:30pm\nSat–Sun: 8:30am – 5:00pm",
      lineArt: "orbit",
      cardStyle: "aurora",
      tapEffect: "flip",
      avatarShape: "squircle",
      statusText: "Open today · Tap for menu",
      ctaLabel: "Reserve a Table",
      ctaUrl: "#contact",
      verifiedBadge: true,
      businessCategory: "cafe",
      menuItems: [
        { id: "m1", name: "Signature Oat Cortado", price: "LKR 1,450" },
        { id: "m2", name: "Cold Brew Tonic", price: "LKR 1,600" },
        { id: "m3", name: "Almond Butter Croissant", price: "LKR 1,350" },
      ],
      cardFont: "poppins",
      cardBg: "",
      theme: "copper",
      buttonStyle: "filled",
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
      coverPhotoUrl: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80",
      hideAvatar: true,
      phone: "",
      email: "",
      website: "",
      googleReviewUrl: "",
      address: "",
      openingHours: "Daily: 7:30am – 10:30pm",
      lineArt: "horizon",
      cardStyle: "obsidian",
      tapEffect: "glow",
      avatarShape: "squircle",
      statusText: "Kitchen Open · Table Menu",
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
          photo: "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=320&q=80",
        },
        {
          id: "dm2",
          category: "Specialty Coffee",
          name: "Iced Caramel Espresso",
          desc: "Chilled espresso layered over milk, caramel & crystal ice",
          price: "LKR 1,650",
          photo: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=320&q=80",
        },
        {
          id: "dm3",
          category: "All-Day Plates",
          name: "Truffle Mushroom Toast",
          desc: "Wild roasted mushrooms, poached egg, herb ricotta & truffle oil",
          price: "LKR 2,850",
          photo: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=320&q=80",
        },
        {
          id: "dm4",
          category: "All-Day Plates",
          name: "Grilled Herb Chicken Bowl",
          desc: "Chargrilled chicken, saffron rice, charred greens & garlic aioli",
          price: "LKR 3,200",
          photo: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=320&q=80",
        },
        {
          id: "dm5",
          category: "Desserts",
          name: "Warm Almond Croissant",
          desc: "Twice-baked flaky pastry filled with roasted almond frangipane",
          price: "LKR 1,350",
          photo: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=320&q=80",
        },
        {
          id: "dm6",
          category: "Desserts",
          name: "Burnt Basque Cheesecake",
          desc: "Caramelized vanilla cheesecake served with berry compote",
          price: "LKR 1,950",
          photo: "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=320&q=80",
        },
      ],
      menuPages: [],
      cardFont: "grotesk",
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
    authError: "",
    username: null,
    account: null,
    dashTab: "profile",
    accountError: "",
    publicData: null,
    publicMissing: false,
    demoKey: "personal",
    replayNonce: 0,
    mobilePreviewOpen: false,
    cardQrOpen: false,
    activeMenuCategory: "All",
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
    const acc = state.publicData;
    acc.analytics = acc.analytics || { actions: {}, links: {} };
    if (kind === "link") {
      acc.analytics.links = acc.analytics.links || {};
      acc.analytics.links[key] = (acc.analytics.links[key] || 0) + 1;
    } else {
      acc.analytics.actions = acc.analytics.actions || {};
      acc.analytics.actions[key] = (acc.analytics.actions[key] || 0) + 1;
    }
    updateAccount(acc);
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

  /** @param {Record<string, any>} a */
  function calcCompleteness(a) {
    if (!a) return 0;
    const checks = [
      Boolean(a.displayName && a.displayName.trim()),
      Boolean(a.title && a.title.trim()),
      Boolean(a.bio && a.bio.trim()),
      Boolean(a.avatarUrl),
      Boolean(a.phone || a.email),
      Boolean((a.links || []).length > 0),
      Boolean(a.statusText || a.ctaLabel || a.coverPhotoUrl),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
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

  /* ===================== Card Renderer (Demo, Preview, Public) ===================== */
  /**
   * @param {Record<string, any>} a
   * @param {{showVcard?: boolean, isDemo?: boolean, animateSplash?: boolean}} [opts]
   */
  function renderCardInner(a, opts = {}) {
    const accent = accentOf(a);
    const initials = initialsOf(a);
    const isMenuOnly = a.accountType === "menu";
    const isBiz = a.accountType === "business";
    const cardStyle = a.cardStyle || "obsidian";
    const tapEffect = a.tapEffect || "pulse";
    const avatarShape = a.avatarShape || "circle";
    const rawBtnStyle = a.buttonStyle || "outline";
    const btnStyle =
      rawBtnStyle === "filled"
        ? "style-filled"
        : rawBtnStyle === "glass"
          ? "style-glass"
          : rawBtnStyle === "pill"
            ? "style-pill"
            : "";

    const avatar = a.avatarUrl
      ? `<img src="${esc(a.avatarUrl)}" alt="">`
      : initials;

    const linksHtml =
      (a.links || [])
        .map(
          /** @param {any} l @param {number} i */
          (l, i) => {
            const rawUrl = (l.url || "").trim();
            const isWifiCopy =
              l.type === "wifi" && !rawUrl.startsWith("http") && !rawUrl.startsWith("#");
            const extAttrs = isWifiCopy || rawUrl.startsWith("#")
              ? ""
              : 'target="_blank" rel="noopener"';
            const wifiAttr = isWifiCopy ? `data-wifi-copy="${esc(rawUrl)}"` : "";
            const arrowGlyph = isWifiCopy ? "QR" : "↗";
            const trackKey = l.id || l.label || l.type;
            return `
      <a class="card-link ${btnStyle}" href="${esc(hrefFor(l))}" ${extAttrs} ${wifiAttr} data-track-kind="link" data-track-key="${esc(trackKey)}" style="--accent:${accent};animation-delay:${0.34 + i * 0.055}s">
        <span class="ic">${iconSvg(l.type)}</span>
        <span class="lab">${esc(
          l.label || (LINK_TYPES.find((t) => t[0] === l.type) || [])[1] || "Link"
        )}</span>
        <span class="card-link-arrow" aria-hidden="true">${arrowGlyph}</span>
      </a>`;
          }
        )
        .join("") ||
      `<div style="color:var(--text-dim);font-size:13px;padding:10px 0;">No links added yet.</div>`;

    const quickItems = [];
    if (a.phone) {
      quickItems.push({
        type: "phone",
        label: "Call",
        href: hrefFor({ type: "phone", url: a.phone }),
        external: false,
      });
    }
    if (a.email) {
      quickItems.push({
        type: "email",
        label: "Email",
        href: hrefFor({ type: "email", url: a.email }),
        external: false,
      });
    }
    const waLink = (a.links || []).find(
      /** @param {any} l */ (l) => l.type === "whatsapp"
    );
    if (waLink) {
      quickItems.push({
        type: "whatsapp",
        label: "WhatsApp",
        href: hrefFor(waLink),
        external: true,
      });
    }
    if (a.website) {
      quickItems.push({
        type: "website",
        label: "Website",
        href: normalizeExternalUrl(a.website),
        external: true,
      });
    }

    const quickDockHtml = quickItems.length
      ? `<div class="card-quick-dock" style="--accent:${accent}">
          ${quickItems
            .slice(0, 4)
            .map(
              (q) =>
                `<a class="quick-dock-btn" href="${esc(q.href)}" ${
                  q.external ? 'target="_blank" rel="noopener"' : ""
                } data-track-kind="action" data-track-key="quick_${esc(q.type)}" title="${esc(q.label)}" aria-label="${esc(q.label)}">
                  <span class="quick-dock-ic">${iconSvg(q.type)}</span>
                  <span class="quick-dock-lab">${esc(q.label)}</span>
                </a>`
            )
            .join("")}
        </div>`
      : "";

    const verifiedHtml = a.verifiedBadge
      ? `<span class="verified-seal" title="Verified Lunex NFC Profile" aria-label="Verified"><svg viewBox="0 0 24 24" width="16" height="16" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" fill="#1D9BF0"/><path d="M8.2 12.4l2.5 2.5 5.2-5.4" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
      : "";

    const statusHtml = a.statusText
      ? `<div class="card-status-pill" style="--accent:${accent}"><span class="status-dot"></span><span>${esc(
          a.statusText
        )}</span></div>`
      : "";

    const spotlightHtml =
      a.ctaLabel && a.ctaUrl
        ? `<a class="card-spotlight-cta" href="${esc(
            normalizeExternalUrl(a.ctaUrl)
          )}" ${
            a.ctaUrl.trim().startsWith("#") ? "" : 'target="_blank" rel="noopener"'
          } data-track-kind="action" data-track-key="spotlight" style="--accent:${accent}">
            <span>${esc(a.ctaLabel)}</span>
            <span class="spotlight-arrow">→</span>
          </a>`
        : "";

    const reviewCta =
      isBiz && a.googleReviewUrl
        ? `
      <a class="review-cta" href="${esc(a.googleReviewUrl)}" ${
        a.googleReviewUrl.startsWith("#") ? "" : 'target="_blank" rel="noopener"'
      } data-track-kind="action" data-track-key="review" style="--accent:${accent}">
        <span class="review-cta-stars">★★★★★</span>
        <span class="review-cta-text">Leave us a review</span>
      </a>`
        : "";

    const directionsBtn =
      isBiz && a.address
        ? `
      <a class="card-biz-btn" href="${esc(
        hrefFor({ type: "location", url: a.address })
      )}" target="_blank" rel="noopener" data-track-kind="action" data-track-key="directions" style="--accent:${accent}">Get directions</a>`
        : "";

    const hoursBlock =
      isBiz && a.openingHours
        ? `
      <div class="card-hours" style="--accent:${accent}">
        <div class="card-hours-title">Hours</div>
        <div class="card-hours-body">${esc(a.openingHours)}</div>
      </div>`
        : "";

    const rawMenuItems = Array.isArray(a.menuItems) ? a.menuItems : [];
    const rawMenuPages = Array.isArray(a.menuPages) ? a.menuPages : [];
    const showMenuSection =
      isMenuOnly || (isBiz && a.businessCategory && (rawMenuItems.length || rawMenuPages.length));

    let menuBlock = "";
    if (showMenuSection) {
      const categories = [];
      for (const m of rawMenuItems) {
        const cat = (m.category || "").trim();
        if (cat && !categories.includes(cat)) categories.push(cat);
      }
      const activeCat =
        state.activeMenuCategory && categories.includes(state.activeMenuCategory)
          ? state.activeMenuCategory
          : "All";
      const filteredItems =
        activeCat === "All"
          ? rawMenuItems
          : rawMenuItems.filter((m) => (m.category || "").trim() === activeCat);

      const catPillsHtml =
        categories.length > 1
          ? `<div class="menu-cat-pills" role="tablist" aria-label="Menu categories">
              <button type="button" class="menu-cat-pill ${
                activeCat === "All" ? "is-active" : ""
              }" data-action="set-menu-cat" data-cat="All">All</button>
              ${categories
                .map(
                  (c) =>
                    `<button type="button" class="menu-cat-pill ${
                      activeCat === c ? "is-active" : ""
                    }" data-action="set-menu-cat" data-cat="${esc(c)}">${esc(c)}</button>`
                )
                .join("")}
            </div>`
          : "";

      const renderMenuRows = (items) =>
        isMenuOnly
          ? items
              .map(
                /** @param {any} m */
                (m) => `
          <div class="ue-dish-card ${m.soldOut ? "is-sold-out" : ""}">
            <div class="ue-dish-body">
              <div class="ue-dish-name">${esc(m.name)}${
                  m.soldOut ? ` <span class="menu-soldout-tag">Sold Out</span>` : ""
                }</div>
              ${m.price ? `<div class="ue-dish-price">${esc(m.price)}</div>` : ""}
              ${m.desc ? `<div class="ue-dish-desc">${esc(m.desc)}</div>` : ""}
            </div>
            ${
              m.photo
                ? `<div class="ue-dish-photo-wrap" data-action="open-menu-lightbox" data-img="${esc(
                    m.photo
                  )}" title="Tap to view photo">
                    <img class="ue-dish-photo" src="${esc(m.photo)}" alt="${esc(m.name)}" loading="lazy">
                  </div>`
                : `<div class="ue-dish-photo-wrap is-empty" aria-hidden="true"><span>🍽</span></div>`
            }
          </div>`
              )
              .join("")
          : items
              .map(
                /** @param {any} m */
                (m) => `
          <div class="menu-row ${m.soldOut ? "is-sold-out" : ""}">
            ${
              m.photo
                ? `<img class="menu-row-photo" src="${esc(m.photo)}" alt="" data-action="open-menu-lightbox" data-img="${esc(
                    m.photo
                  )}">`
                : ""
            }
            <div class="menu-row-info">
              <div class="menu-name">${esc(m.name)}${
                  m.soldOut ? ` <span class="menu-soldout-tag">Sold Out</span>` : ""
                }</div>
              ${m.desc ? `<div class="menu-desc">${esc(m.desc)}</div>` : ""}
            </div>
            ${
              m.price
                ? `<span class="menu-price">${esc(m.price)}</span>`
                : ""
            }
          </div>`
              )
              .join("");

      let itemsBodyHtml = "";
      if (filteredItems.length) {
        if (activeCat === "All" && categories.length > 0) {
          const groups = new Map();
          for (const item of filteredItems) {
            const key = (item.category || "Menu").trim() || "Menu";
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(item);
          }
          itemsBodyHtml = Array.from(groups.entries())
            .map(
              ([catName, groupItems]) => `
              <div class="menu-cat-group">
                <div class="menu-cat-heading">${esc(catName)}</div>
                ${renderMenuRows(groupItems)}
              </div>`
            )
            .join("");
        } else {
          itemsBodyHtml = renderMenuRows(filteredItems);
        }
      } else if (isMenuOnly && !rawMenuPages.length) {
        itemsBodyHtml = `<div class="sub" style="margin:6px 0;text-align:center;">No menu items yet — add dishes or upload menu photos in your dashboard.</div>`;
      }

      const pagesGalleryHtml = rawMenuPages.length
        ? `<div class="menu-pages-gallery">
            <div class="menu-cat-heading">${
              rawMenuItems.length ? "Full Menu Pages" : "Tap any page to zoom"
            }</div>
            ${rawMenuPages
              .map(
                (url, idx) => `
              <button type="button" class="menu-page-card" data-action="open-menu-lightbox" data-img="${esc(
                url
              )}" aria-label="View menu page ${idx + 1}">
                <img src="${esc(url)}" alt="Menu page ${idx + 1}" loading="lazy">
                <span class="menu-page-zoom-pill">Tap to zoom</span>
              </button>`
              )
              .join("")}
          </div>`
        : "";

      menuBlock = `
      <div class="card-menu ${isMenuOnly ? "card-menu-only" : ""}" style="--accent:${accent}">
        ${
          !isMenuOnly
            ? `<div class="card-menu-title">${esc(
                menuLabels(a.businessCategory).section
              )}</div>`
            : ""
        }
        ${catPillsHtml}
        ${itemsBodyHtml}
        ${pagesGalleryHtml}
      </div>`;
    }

    const bgStyle = a.cardBg
      ? (() => {
          const c = contrastTextFor(a.cardBg);
          return `background:${esc(a.cardBg)};--text:${c.text};--text-dim:${c.dim};`;
        })()
      : "";

    const topTools = !opts.isDemo
      ? `<div class="card-top-tools">
          <button type="button" class="card-tool-btn" data-action="share-card" title="Share card" aria-label="Share card">
            <svg viewBox="0 0 24 24" width="14" height="14" xmlns="http://www.w3.org/2000/svg">${LINK_STROKE_ICON}</svg>
          </button>
          <button type="button" class="card-tool-btn" data-action="toggle-card-qr" title="Show QR Code" aria-label="Show QR Code">
            <svg viewBox="0 0 24 24" width="14" height="14" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="3" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="14" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
        </div>`
      : "";

    const splashOverlay = opts.animateSplash
      ? `<div class="nfc-tap-splash" aria-hidden="true">
          <div class="nfc-splash-rings">
            <span class="splash-ring s1"></span>
            <span class="splash-ring s2"></span>
            <div class="nfc-splash-core">
              <img src="assets/lunex-logo-dark.png" alt="Lunex NFC">
            </div>
          </div>
          <div class="nfc-splash-tag">NFC TAP VERIFIED</div>
        </div>`
      : "";

    const hideAvatarBlock = Boolean(a.hideAvatar) && (isMenuOnly || isBiz);

    return `
      <div class="card-shell theme-${esc(cardStyle)} tap-${esc(
        tapEffect
      )} avatar-${esc(avatarShape)}${
        opts.animateSplash ? " is-tap-entering" : ""
      }${isMenuOnly ? " is-ue-menu" : ""}${hideAvatarBlock ? " no-avatar" : ""}" style='--accent:${accent};--card-font:${fontStackOf(a)};${bgStyle}'>
        ${splashOverlay}
        <div class="card-ambient-glow" style="--accent:${accent}"></div>
        <div class="card-banner" style="${
          a.coverPhotoUrl
            ? `background-image:url('${esc(
                a.coverPhotoUrl
              )}');background-size:cover;background-position:center;`
            : `background:linear-gradient(135deg, ${accent}55, transparent 70%), var(--card-banner-fallback, var(--surface-2));`
        }">
          ${
            !a.coverPhotoUrl && a.lineArt && a.lineArt !== "none"
              ? lineArtSvg(a.lineArt, `style="color:${accent}"`)
              : ""
          }
          <div class="card-banner-sheen"></div>
          ${topTools}
        </div>
        ${
          hideAvatarBlock
            ? ""
            : `<div class="card-avatar-wrap" style="--accent:${accent}">
                <span class="avatar-ripple r1"></span>
                <span class="avatar-ripple r2"></span>
                <div class="card-avatar" style="--accent:${accent}">${avatar}</div>
              </div>`
        }
        <div class="card-body ${isMenuOnly ? "card-body-menu-only" : ""}">
          ${statusHtml}
          <h1 class="card-title-row"><span>${esc(
            a.displayName || (isMenuOnly ? "Your Restaurant" : "Your Name")
          )}</span>${verifiedHtml}</h1>
          ${a.title ? `<div class="role">${esc(a.title)}</div>` : ""}
          ${isMenuOnly ? "" : quickDockHtml}
          ${isMenuOnly ? "" : reviewCta}
          ${a.bio ? `<div class="bio">${esc(a.bio)}</div>` : ""}
          ${isMenuOnly ? "" : spotlightHtml}
          ${isMenuOnly ? "" : directionsBtn}
          ${menuBlock}
          ${isMenuOnly ? "" : `<div class="card-links">${linksHtml}</div>`}
          ${
            !isMenuOnly && opts.showVcard !== false
              ? `<button type="button" class="card-vcard ${btnStyle}" data-action="${
                  opts.isDemo ? "dl-vcard-demo" : "dl-vcard"
                }" data-track-kind="action" data-track-key="vcard">${
                  isBiz ? "Save to contacts" : "Save contact"
                }</button>`
              : ""
          }
          ${
            !isMenuOnly && !isBiz && opts.showVcard !== false
              ? `<button type="button" class="card-exchange-btn ${btnStyle}" data-action="open-lead-modal">Share your contact back</button>`
              : ""
          }
          ${isMenuOnly ? "" : hoursBlock}
        </div>
        <div class="card-foot">${isMenuOnly ? "Digital menu by" : "Digital identity by"} <a href="${esc(
          location.pathname
        )}" data-action="go-home">Lunex NFC</a></div>
      </div>`;
  }

  /* ===================== Interactive Card Modals (Wi-Fi QR & Lead Capture) ===================== */
  function closeWifiModal() {
    const el = $("#lunex-wifi-modal");
    if (el) el.remove();
  }

  function closeMenuPhotoLightbox() {
    const el = $("#lunex-menu-lightbox");
    if (el) el.remove();
  }

  /** @param {string} imgUrl */
  function openMenuPhotoLightbox(imgUrl) {
    if (!imgUrl) return;
    closeMenuPhotoLightbox();
    const overlay = document.createElement("div");
    overlay.id = "lunex-menu-lightbox";
    overlay.className = "modal-overlay menu-lightbox-overlay";
    overlay.innerHTML = `
      <div class="menu-lightbox-wrap">
        <button type="button" class="modal-close-btn menu-lightbox-close" data-action="close-menu-lightbox" aria-label="Close">✕</button>
        <img src="${esc(imgUrl)}" alt="Menu full view" class="menu-lightbox-img">
      </div>`;
    document.body.appendChild(overlay);
  }

  /**
   * @param {string} raw
   * @param {string} [label]
   */
  function openWifiModal(raw, label) {
    closeWifiModal();
    const creds = parseWifiCredentials(raw);
    const overlay = document.createElement("div");
    overlay.id = "lunex-wifi-modal";
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="card-qr-modal wifi-qr-modal">
        <div class="card-qr-head">
          <span>${esc(label || "Guest Wi-Fi")}</span>
          <button type="button" class="modal-close-btn" data-action="close-wifi-modal" aria-label="Close Wi-Fi QR">✕</button>
        </div>
        <div id="wifi-qr-holder"></div>
        <div class="wifi-creds-box">
          <div class="wifi-cred-row"><span>Network</span><b>${esc(creds.ssid)}</b></div>
          ${
            creds.password
              ? `<div class="wifi-cred-row"><span>Password</span><b>${esc(creds.password)}</b></div>`
              : `<div class="wifi-cred-row"><span>Security</span><b>Open Network</b></div>`
          }
        </div>
        <p class="wifi-scan-hint">Point your phone camera at the QR code to join automatically.</p>
        ${
          creds.password
            ? `<button type="button" class="btn btn-primary btn-block" data-action="copy-wifi-pass" data-pass="${esc(
                creds.password
              )}">Copy Password</button>`
            : ""
        }
      </div>`;
    document.body.appendChild(overlay);

    const holder = $("#wifi-qr-holder", overlay);
    const QRCtor = /** @type {any} */ (window).QRCode;
    if (holder && QRCtor) {
      try {
        new QRCtor(holder, {
          text: creds.qrString,
          width: 196,
          height: 196,
          colorDark: "#0E0F13",
          colorLight: "#ffffff",
        });
      } catch (_e) {
        holder.textContent = "QR unavailable";
      }
    }
  }

  function closeLeadModal() {
    const el = $("#lunex-lead-modal");
    if (el) el.remove();
  }

  function openLeadModal() {
    closeLeadModal();
    const isPublic = state.route === "public" && Boolean(state.publicData);
    const targetAcc = isPublic
      ? state.publicData
      : state.route === "dashboard"
        ? state.account
        : DEMO_PROFILES[state.demoKey] || DEMO_PROFILES.personal;
    const ownerName =
      (targetAcc && (targetAcc.displayName || "@" + targetAcc.username)) ||
      "this profile";

    const overlay = document.createElement("div");
    overlay.id = "lunex-lead-modal";
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="card-qr-modal lead-modal-card">
        <div class="card-qr-head">
          <span>Share your contact with ${esc(ownerName)}</span>
          <button type="button" class="modal-close-btn" data-action="close-lead-modal" aria-label="Close">✕</button>
        </div>
        <form data-form="lead-capture" class="lead-form">
          <div class="field">
            <label for="lead-name">Your Name</label>
            <input id="lead-name" name="name" type="text" placeholder="Alex Rivera" required>
          </div>
          <div class="field">
            <label for="lead-phone">Phone / WhatsApp</label>
            <input id="lead-phone" name="phone" type="tel" placeholder="+94 72 000 0000" required>
          </div>
          <div class="field">
            <label for="lead-email">Email (optional)</label>
            <input id="lead-email" name="email" type="email" placeholder="alex@company.com">
          </div>
          <div class="field">
            <label for="lead-note">Note (optional)</label>
            <textarea id="lead-note" name="note" rows="2" placeholder="Met at the conference — let's connect!"></textarea>
          </div>
          ${
            !isPublic
              ? `<div class="lead-demo-hint">Preview mode: on a live NFC card, this saves directly to your dashboard.</div>`
              : ""
          }
          <button type="submit" class="btn btn-primary btn-block">Send My Contact</button>
        </form>
      </div>`;
    document.body.appendChild(overlay);
  }

  /* ===================== Portal Views ===================== */
  function modeToggleBtn() {
    const sun =
      '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2.5v2.6M12 18.9v2.6M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12h2.6M18.9 12h2.6M4.2 19.8 6 18M18 6l1.8-1.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const moon =
      '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    return `<button type="button" class="mode-toggle" data-action="toggle-mode" title="Toggle light/dark">${
      state.mode === "light" ? moon : sun
    }</button>`;
  }

  /** @param {string} name */
  function iconWrap(name) {
    /** @type {Record<string, string>} */
    const map = {
      profile:
        '<circle cx="12" cy="8.5" r="3.3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 20c1.2-3.6 4-5.4 7-5.4s5.8 1.8 7 5.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
      links: LINK_STROKE_ICON,
      design:
        '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.6-.6 1.6-1.5 0-.4-.2-.8-.4-1.1-.2-.3-.4-.6-.4-1 0-.8.6-1.4 1.4-1.4h1.6A4.8 4.8 0 0 0 21 11.2C21 6.7 16.9 3 12 3Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="9.5" cy="7.5" r="1" fill="currentColor"/><circle cx="14.5" cy="7.5" r="1" fill="currentColor"/>',
      share:
        '<circle cx="6" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17" cy="6" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17" cy="18" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.1 10.8 15 6.9M8.1 13.2 15 17.1" fill="none" stroke="currentColor" stroke-width="1.6"/>',
      analytics:
        '<path d="M4 19h16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="6" y="11" width="3" height="6" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="10.8" y="6" width="3" height="11" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="15.6" y="9" width="3" height="8" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.6"/>',
      account:
        '<rect x="5" y="11" width="14" height="9" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="15.2" r="1.3" fill="currentColor"/>',
    };
    return `<svg viewBox="0 0 24 24" width="17" height="17" xmlns="http://www.w3.org/2000/svg">${map[name]}</svg>`;
  }

  function eyeIconSvg(visible) {
    return visible
      ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.11 1 12c.73-1.74 1.9-3.36 3.39-4.7M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.89 11 8a11.05 11.05 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
      : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  }

  function viewAuth() {
    const s = state;
    const isSignup = s.authMode === "signup";
    return `
    <div class="auth-shell">
      <div class="auth-card">
        <div class="brand" style="margin-bottom:20px;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="brand-mark"><img src="assets/lunex-icon-dark.webp" alt=""></span>
            <img class="brand-logo" style="height:22px;" src="${currentBrandLogo()}" alt="Lunex NFC">
          </div>
          ${modeToggleBtn()}
        </div>
        <h1 class="auth-heading">${
          isSignup ? "Create Account" : "Welcome Back"
        }</h1>
        <div class="auth-tabs">
          <div class="auth-tab ${isSignup ? "active" : ""}" data-action="set-auth-mode" data-mode="signup">Sign up</div>
          <div class="auth-tab ${!isSignup ? "active" : ""}" data-action="set-auth-mode" data-mode="login">Log in</div>
        </div>
        <form data-form="auth">
          ${
            isSignup
              ? `
          <div class="field">
            <label>What are you creating?</label>
            <div class="auth-tabs" style="margin-bottom:0;">
              <div class="auth-tab ${s.signupType === "personal" ? "active" : ""}" data-action="set-signup-type" data-type="personal">Personal</div>
              <div class="auth-tab ${s.signupType === "business" ? "active" : ""}" data-action="set-signup-type" data-type="business">Business</div>
              <div class="auth-tab ${s.signupType === "menu" ? "active" : ""}" data-action="set-signup-type" data-type="menu">Digital Menu</div>
            </div>
          </div>`
              : ""
          }
          <div class="field">
            <label for="auth-username">Username</label>
            <input id="auth-username" name="username" value="${esc(s.authUsername || "")}" placeholder="e.g. alexrivera" autocomplete="username" required>
          </div>
          <div class="field">
            <label for="auth-password">Password</label>
            <div class="password-wrap">
              <input id="auth-password" name="password" type="password" value="${esc(s.authPassword || "")}" placeholder="••••••••" autocomplete="${
                isSignup ? "new-password" : "current-password"
              }" required minlength="4">
              <button type="button" class="pw-toggle-btn" data-action="toggle-password" data-target="auth-password" aria-label="Show password" aria-pressed="false" title="Show password">
                ${eyeIconSvg(false)}
              </button>
            </div>
          </div>
          ${
            isSignup
              ? `
          <div class="field">
            <label for="auth-confirm-password">Confirm Password</label>
            <div class="password-wrap">
              <input id="auth-confirm-password" name="confirmPassword" type="password" value="${esc(s.authConfirmPassword || "")}" placeholder="••••••••" autocomplete="new-password" required minlength="4">
              <button type="button" class="pw-toggle-btn" data-action="toggle-password" data-target="auth-confirm-password" aria-label="Show confirm password" aria-pressed="false" title="Show confirm password">
                ${eyeIconSvg(false)}
              </button>
            </div>
            <div id="pw-match-hint" class="pw-match-hint" aria-live="polite"></div>
          </div>`
              : ""
          }
          ${s.authError ? `<div class="err-msg">${esc(s.authError)}</div>` : ""}
          <button class="btn btn-primary btn-block" type="submit">${
            isSignup ? "Create my page" : "Log in"
          }</button>
        </form>
      </div>
      <button type="button" class="auth-back" data-action="go-home">← Back to Lunex NFC website</button>
    </div>`;
  }

  function viewDashboard() {
    const a = state.account;
    const tab = state.dashTab;
    const publicUrl = publicUrlFor(a.username);

    /**
     * @param {string} id
     * @param {string} label
     * @param {string} icon
     */
    const nav = (id, label, icon) =>
      `<a class="side-link ${
        tab === id ? "active" : ""
      }" data-action="set-tab" data-tab="${id}" href="#">${icon}<span class="label-text">${label}</span></a>`;

    const readiness = calcCompleteness(a);
    const activeThemeLabel = (
      CARD_THEMES.find((t) => t.id === (a.cardStyle || "obsidian")) ||
      CARD_THEMES[0]
    ).label;

    const overviewStrip = `
      <div class="dash-hero-strip">
        <div class="dash-hero-id">
          <div class="dash-hero-badge">${
            a.accountType === "menu"
              ? "DIGITAL MENU"
              : a.accountType === "business"
                ? "BUSINESS NFC"
                : "PERSONAL NFC"
          }</div>
          <div class="dash-hero-user">@${esc(a.username)}</div>
        </div>
        <div class="dash-kpis">
          <div class="dash-kpi">
            <span class="dash-kpi-val">${a.views || 0}</span>
            <span class="dash-kpi-lab">Card Taps</span>
          </div>
          <div class="dash-kpi">
            <span class="dash-kpi-val">${readiness}%</span>
            <span class="dash-kpi-lab">Ready</span>
          </div>
          <div class="dash-kpi">
            <span class="dash-kpi-val">${esc(activeThemeLabel)}</span>
            <span class="dash-kpi-lab">Theme</span>
          </div>
        </div>
        <div class="dash-hero-actions">
          <button type="button" class="btn btn-primary btn-sm mobile-preview-trigger" data-action="open-mobile-preview">Preview Card</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="copy-link">Copy Link</button>
          <a class="btn btn-ghost btn-sm" href="${esc(
            publicUrl
          )}" target="_blank" rel="noopener">Open Live Card ↗</a>
          <button type="button" class="btn btn-ghost btn-sm" data-action="logout">Log out</button>
        </div>
      </div>`;

    let main = "";
    const isMenuOnly = a.accountType === "menu";
    const isBiz = a.accountType === "business";
    if (tab === "profile") {
      const statusPresets = isMenuOnly
        ? ["Kitchen Open · Table Menu", "Breakfast Menu", "Lunch & Dinner", "24/7 Room Service"]
        : isBiz
          ? ["Open now", "Walk-ins welcome", "Tap for menu", "Book a table"]
          : ["Available for work", "Open to collaborate", "In a meeting", "Let's connect"];
      const showMenuEditor = isMenuOnly || (isBiz && a.businessCategory);
      const menuSectionTitle = isMenuOnly
        ? "DIGITAL MENU ITEMS"
        : menuLabels(a.businessCategory).section.toUpperCase();
      const menuItemLabel = isMenuOnly ? "Dish / Item" : menuLabels(a.businessCategory).item;
      const menuPriceLabel = isMenuOnly ? "Price" : menuLabels(a.businessCategory).price;
      const menuPh = isMenuOnly ? "Signature Oat Cortado" : menuLabels(a.businessCategory).ph;
      const menuPricePh = isMenuOnly ? "LKR 1,450" : menuLabels(a.businessCategory).phPrice;
      const isFoodBiz =
        isMenuOnly || ["restaurant", "cafe", "bar_club"].includes(a.businessCategory);
      const isCarWash = !isMenuOnly && a.businessCategory === "carwash";
      const bizCatLabel =
        (BUSINESS_CATEGORIES.find((c) => c[0] === a.businessCategory) || [])[1] || "Business";
      const sampleButtonsHtml = isMenuOnly
        ? `<button type="button" class="preset-chip" data-action="load-menu-template" data-tpl="cafe">+ Café Sample</button>
           <button type="button" class="preset-chip" data-action="load-menu-template" data-tpl="restaurant">+ Restaurant Sample</button>
           <button type="button" class="preset-chip" data-action="load-menu-template" data-tpl="hotel">+ Hotel Sample</button>`
        : `<button type="button" class="preset-chip" data-action="load-menu-template" data-tpl="${esc(
            a.businessCategory || "other"
          )}">+ Load ${esc(bizCatLabel)} Sample</button>`;
      const photoFieldLabel = isFoodBiz
        ? `Dish Photo <span style="font-weight:400;color:var(--text-dim);">— recommended for Uber Eats–style cards</span>`
        : `${esc(menuItemLabel)} Photo <span style="font-weight:400;color:var(--text-dim);">— optional photo shown with this item</span>`;
      const photoEmptyIcon = isFoodBiz ? "🍽" : isCarWash ? "🚗" : "📷";
      const photoBtnLabel = state.newMenuPhotoUrl
        ? isFoodBiz
          ? "Change dish photo"
          : "Change photo"
        : isFoodBiz
          ? "+ Upload dish photo"
          : "+ Upload photo";
      const catPlaceholder = isFoodBiz
        ? "e.g. Specialty Coffee, Mains"
        : isCarWash
          ? "e.g. Exterior Wash, Ceramic Coating"
          : a.businessCategory === "salon_spa"
            ? "e.g. Hair Care, Facial, Nails, Spa"
            : a.businessCategory === "gym"
              ? "e.g. Monthly Plans, Personal Training"
              : a.businessCategory === "retail"
                ? "e.g. New Arrivals, Accessories"
                : a.businessCategory === "billiards"
                  ? "e.g. Table Rates, Packages"
                  : a.businessCategory === "hotel"
                    ? "e.g. Rooms, Transfers, Dining"
                    : "e.g. Category / Group";
      const descPlaceholder = isFoodBiz
        ? "e.g. Served with garlic herb butter"
        : isCarWash
          ? "e.g. Snow foam wash, tire dressing & interior vacuum"
          : a.businessCategory === "salon_spa"
            ? "e.g. Wash, cut, blow dry & styling"
            : a.businessCategory === "gym"
              ? "e.g. Unlimited gym floor & cardio access"
              : "e.g. What's included in this service or item";
      const bulkTitle = isFoodBiz
        ? "BULK PASTE MENU (ADD MANY ITEMS AT ONCE)"
        : "BULK PASTE PRICE LIST (ADD MANY ITEMS AT ONCE)";
      const bulkPlaceholder = isCarWash
        ? "# Exterior Wash&#10;Body Wash &amp; Vacuum - LKR 2,000 | Foam wash + interior vacuum&#10;Wax &amp; Polish - LKR 6,500&#10;# Detailing&#10;Full Interior Detailing - LKR 12,000"
        : a.businessCategory === "salon_spa"
          ? "# Hair Care&#10;Haircut &amp; Blow Dry - LKR 3,500 | Wash, cut &amp; styling&#10;# Spa&#10;60-Min Aromatherapy - LKR 8,500"
          : a.businessCategory === "gym"
            ? "# Memberships&#10;Monthly Full Access - LKR 6,500&#10;Personal Training (12 Sessions) - LKR 28,000"
            : isFoodBiz
              ? "# Coffee&#10;Cappuccino - LKR 1,200 | Double shot with oat milk&#10;Iced Latte - LKR 1,450&#10;# Desserts&#10;Almond Croissant - LKR 1,100"
              : "# Services&#10;Standard Package - LKR 2,500 | Short description&#10;Premium Package - LKR 5,000";
      const pagesTitle = isFoodBiz
        ? "PRINTED MENU PHOTOS (MULTI-PAGE GALLERY)"
        : "PRINTED PRICE LIST / BROCHURE PHOTOS";
      const pagesSub = isFoodBiz
        ? "Already have a designed menu? Upload 1 or more full-page photos — guests can tap any page to zoom."
        : "Already have a designed rate card or brochure? Upload 1 or more photos — customers can tap to zoom.";
      const pagesBtnLabel = isFoodBiz ? "+ Upload Menu Photos" : "+ Upload Rate Card Photos";

      const menuBuilderHtml = showMenuEditor
        ? `
          </div>
          <div class="panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
              <label style="font-size:12.5px;color:var(--text-dim);font-family:var(--font-mono);letter-spacing:.02em;margin:0;">${menuSectionTitle}</label>
              <div class="preset-chips" style="margin:0;">
                ${sampleButtonsHtml}
              </div>
            </div>
            ${
              (a.menuItems || [])
                .map(
                  /** @param {any} m @param {number} i */
                  (m, i) => `
              <div class="link-item menu-editor-row ${m.soldOut ? "is-sold-out-row" : ""}">
                <div class="menu-thumb" data-action="menu-photo-trigger" data-i="${i}" title="Add/change photo">
                  ${m.photo ? `<img src="${esc(m.photo)}" alt="">` : `<span>+</span>`}
                  <input type="file" accept="image/*" data-action="menu-photo-file" data-i="${i}" style="display:none;">
                </div>
                <div class="link-meta menu-edit-stack">
                  <div class="menu-edit-fields">
                    <input class="menu-edit-input menu-edit-cat" data-menufield="category" data-i="${i}" value="${esc(
                      m.category || ""
                    )}" placeholder="${catPlaceholder}">
                    <input class="menu-edit-input menu-edit-name" data-menufield="name" data-i="${i}" value="${esc(
                      m.name
                    )}" placeholder="${menuPh}">
                    <input class="menu-edit-input menu-edit-price" data-menufield="price" data-i="${i}" value="${esc(
                      m.price || ""
                    )}" placeholder="${menuPricePh}">
                  </div>
                  <input class="menu-edit-input menu-edit-desc" data-menufield="desc" data-i="${i}" value="${esc(
                    m.desc || ""
                  )}" placeholder="Short description (optional)">
                </div>
                <div class="link-actions">
                  <button type="button" class="iconbtn ${m.soldOut ? "is-soldout-toggle" : ""}" data-action="toggle-menu-soldout" data-i="${i}" title="${
                    m.soldOut ? "Mark available" : "Mark Sold Out"
                  }">${m.soldOut ? "Out" : "In"}</button>
                  <button type="button" class="iconbtn" data-action="move-menu-item" data-i="${i}" data-dir="-1" title="Move up">▲</button>
                  <button type="button" class="iconbtn" data-action="move-menu-item" data-i="${i}" data-dir="1" title="Move down">▼</button>
                  <button type="button" class="iconbtn" data-action="del-menu-item" data-i="${i}" title="Remove">✕</button>
                </div>
              </div>`
                )
                .join("") ||
              `<p class="sub" style="margin:0 0 14px;">No items yet — add one below, bulk paste your list, or load a sample.</p>`
            }
            <form data-form="add-menu-item" style="margin-top:${
              (a.menuItems || []).length ? "14px" : "0"
            };">
              <div class="field">
                <label>${photoFieldLabel}</label>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <div class="new-dish-photo-preview">
                    ${
                      state.newMenuPhotoUrl
                        ? `<img src="${esc(state.newMenuPhotoUrl)}" alt="">`
                        : `<span>${photoEmptyIcon}</span>`
                    }
                  </div>
                  <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                    ${photoBtnLabel}
                    <input type="file" accept="image/*" data-action="new-menu-photo-file" style="display:none;">
                  </label>
                  ${
                    state.newMenuPhotoUrl
                      ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-new-menu-photo">Remove</button>`
                      : ""
                  }
                  <span id="new-dish-photo-status" style="font-size:12px;color:var(--text-dim);"></span>
                </div>
              </div>
              <div class="row2">
                <div class="field"><label>Category</label><input name="category" placeholder="${catPlaceholder}"></div>
                <div class="field"><label>${menuItemLabel}</label><input name="name" placeholder="${menuPh}" required></div>
              </div>
              <div class="row2">
                <div class="field"><label>${menuPriceLabel}</label><input name="price" placeholder="${menuPricePh}"></div>
                <div class="field"><label>Short description (optional)</label><input name="desc" placeholder="${descPlaceholder}"></div>
              </div>
              <button class="btn btn-primary" type="submit">Add ${menuItemLabel.toLowerCase()}</button>
            </form>
          </div>
          <div class="panel">
            <label class="panel-section-label">${bulkTitle}</label>
            <p class="sub" style="margin-bottom:10px;">Paste one item per line — use <code># Category</code> for headings, and <code>Name - Price | Description</code>.</p>
            <form data-form="bulk-add-menu">
              <div class="field">
                <textarea name="bulkText" rows="5" placeholder="${bulkPlaceholder}" required></textarea>
              </div>
              <button class="btn btn-primary" type="submit">Import All Items</button>
            </form>
          </div>
          <div class="panel">
            <label class="panel-section-label">${pagesTitle}</label>
            <p class="sub" style="margin-bottom:12px;">${pagesSub}</p>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:${
              (a.menuPages || []).length ? "14px" : "0"
            };">
              <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                ${pagesBtnLabel}
                <input type="file" accept="image/*" multiple data-action="menu-pages-file" style="display:none;">
              </label>
              <span id="menu-pages-status" style="font-size:12.5px;color:var(--text-dim);"></span>
            </div>
            ${
              (a.menuPages || []).length
                ? `<div class="menu-pages-editor-grid">
                    ${(a.menuPages || [])
                      .map(
                        (url, idx) => `
                      <div class="menu-page-thumb">
                        <img src="${esc(url)}" alt="Menu page ${idx + 1}">
                        <div class="menu-page-thumb-bar">
                          <span>Page ${idx + 1}</span>
                          <div>
                            <button type="button" class="iconbtn" data-action="move-menu-page" data-i="${idx}" data-dir="-1" title="Move left">◀</button>
                            <button type="button" class="iconbtn" data-action="move-menu-page" data-i="${idx}" data-dir="1" title="Move right">▶</button>
                            <button type="button" class="iconbtn" data-action="del-menu-page" data-i="${idx}" title="Remove">✕</button>
                          </div>
                        </div>
                      </div>`
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </div>
          <div class="panel">`
        : "";

      main = `
        <h2>${isMenuOnly ? "Digital Menu Builder" : "Profile"}</h2>
        <p class="sub">${
          isMenuOnly
            ? "Pure menu-only NFC page for restaurants, cafés, and hotels — no phone numbers, reviews, or links."
            : "This is what shows at the top of your NFC card."
        }</p>
        ${
          isBiz
            ? `
        <div class="panel review-highlight">
          <label class="review-highlight-label">★ Google review link <span>— the first thing shown on your card</span></label>
          <input data-field="googleReviewUrl" value="${esc(
            a.googleReviewUrl
          )}" placeholder="https://g.page/r/.../review">
          <div class="sub" style="margin:8px 0 0;">Find yours: search your business on Google Maps → Share → "Write a review" link.</div>
        </div>`
            : ""
        }
        <div class="panel">
          <div class="field">
            <label>Page Mode</label>
            <select data-field="accountType">
              <option value="personal" ${a.accountType === "personal" ? "selected" : ""}>Personal Profile (Contact Card)</option>
              <option value="business" ${a.accountType === "business" ? "selected" : ""}>Business Page (Reviews, Links &amp; Menu)</option>
              <option value="menu" ${a.accountType === "menu" ? "selected" : ""}>Digital Menu Only (Restaurants, Cafés &amp; Hotels)</option>
            </select>
          </div>
          <div class="row2">
            <div class="field"><label>${
              isMenuOnly ? "Restaurant / Café / Hotel Name" : isBiz ? "Business name" : "Display name"
            }</label><input data-field="displayName" value="${esc(
              a.displayName
            )}" placeholder="${isMenuOnly ? "Saffron & Steam" : isBiz ? "Studio Co." : "Alex Rivera"}"></div>
            <div class="field"><label>${
              isMenuOnly ? "Cuisine / Subtitle" : isBiz ? "Category / Tagline" : "Title / Business"
            }</label><input data-field="title" value="${esc(
              a.title
            )}" placeholder="${
              isMenuOnly ? "Specialty Café & All-Day Kitchen" : isBiz ? "Coffee shop · Since 2019" : "Founder, Studio Co."
            }"></div>
          </div>
          ${
            isBiz
              ? `
          <div class="field">
            <label>Business type</label>
            <select data-field="businessCategory">
              ${BUSINESS_CATEGORIES.map(
                ([id, label]) =>
                  `<option value="${id}" ${
                    a.businessCategory === id ? "selected" : ""
                  }>${label}</option>`
              ).join("")}
            </select>
            <div class="sub" style="margin:6px 0 0;">Sets up the right pricing/menu section for your type of business.</div>
          </div>`
              : ""
          }
          ${menuBuilderHtml}
          <div class="field"><label>${
            isMenuOnly ? "Menu Welcome Note" : isBiz ? "About" : "Bio"
          }</label><textarea data-field="bio" placeholder="${
            isMenuOnly
              ? "e.g. Freshly prepared daily. Ask your server about allergies."
              : isBiz
                ? "A line or two about the business"
                : "One or two lines about you"
          }">${esc(a.bio)}</textarea></div>
          <div class="field">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
              <label style="margin:0;">${isMenuOnly || isBiz ? "Logo / Profile Picture" : "Profile photo"}</label>
              ${
                isMenuOnly || isBiz
                  ? `<button type="button" class="btn btn-ghost btn-sm ${
                      a.hideAvatar ? "is-avatar-hidden-btn" : ""
                    }" data-action="toggle-hide-avatar">${
                      a.hideAvatar ? "+ Show profile picture section" : "Remove profile picture section"
                    }</button>`
                  : ""
              }
            </div>
            ${
              (isMenuOnly || isBiz) && a.hideAvatar
                ? `<div class="sub" style="margin:0;">Profile picture section is hidden on your live page for a clean full-banner layout.</div>`
                : `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                    <div id="avatar-preview-wrap" style="width:56px;height:56px;border-radius:50%;overflow:hidden;background:var(--surface-2);border:1px solid var(--hair);display:flex;align-items:center;justify-content:center;font-weight:700;color:var(--text-dim);flex:none;">
                      ${
                        a.avatarUrl
                          ? `<img src="${esc(
                              a.avatarUrl
                            )}" style="width:100%;height:100%;object-fit:cover;">`
                          : initialsOf(a)
                      }
                    </div>
                    <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                      Upload photo
                      <input type="file" accept="image/*" data-action="avatar-file" style="display:none;">
                    </label>
                    ${
                      a.avatarUrl
                        ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-avatar">Clear photo</button>`
                        : ""
                    }
                    <span id="avatar-upload-status" style="font-size:12.5px;color:var(--text-dim);"></span>
                  </div>`
            }
          </div>
          <div class="field">
            <label>Cover photo <span style="font-weight:400;color:var(--text-dim);">— shows in your ${isMenuOnly ? "menu" : "card"} banner</span></label>
            <div id="cover-preview-wrap" style="width:100%;aspect-ratio:16/7;border-radius:12px;overflow:hidden;background:var(--surface-2);border:1px solid var(--hair);margin-bottom:10px;display:flex;align-items:center;justify-content:center;color:var(--text-dim);font-size:13px;">
              ${
                a.coverPhotoUrl
                  ? `<img src="${esc(
                      a.coverPhotoUrl
                    )}" style="width:100%;height:100%;object-fit:cover;">`
                  : "No cover photo yet"
              }
            </div>
            <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
              Upload cover photo
              <input type="file" accept="image/*" data-action="cover-file" style="display:none;">
            </label>
            <span id="cover-upload-status" style="font-size:12.5px;color:var(--text-dim);margin-left:8px;"></span>
          </div>
          ${
            !isMenuOnly
              ? `
          <div class="row2">
            <div class="field"><label>Phone</label><input data-field="phone" value="${esc(
              a.phone
            )}" placeholder="+94 729999245"></div>
            <div class="field"><label>Email</label><input data-field="email" value="${esc(
              a.email
            )}" placeholder="you@business.com"></div>
          </div>
          <div class="field"><label>Website</label><input data-field="website" value="${esc(
            a.website
          )}" placeholder="yourbusiness.com"></div>`
              : ""
          }
          ${
            isBiz
              ? `
          <div class="field"><label>Address</label><input data-field="address" value="${esc(
            a.address
          )}" placeholder="123 Main St, Your City"></div>
          <div class="field"><label>Opening hours</label><textarea data-field="openingHours" placeholder="Mon–Fri: 9am–6pm&#10;Sat: 10am–4pm&#10;Sun: Closed">${esc(
            a.openingHours
          )}</textarea><div class="sub" style="margin:6px 0 0;">One line per day — shown at the bottom of your card.</div></div>
          `
              : ""
          }
        </div>
        <div class="panel">
          <label class="panel-section-label">LIVE STATUS BADGE &amp; VERIFIED SEAL</label>
          <div class="field">
            <label>Pulsing status pill on top of your ${isMenuOnly ? "menu" : "card"}</label>
            <input data-field="statusText" value="${esc(
              a.statusText || ""
            )}" placeholder="e.g. Kitchen Open · Table Menu">
            <div class="preset-chips">
              ${statusPresets
                .map(
                  (txt) =>
                    `<button type="button" class="preset-chip ${
                      a.statusText === txt ? "is-active" : ""
                    }" data-action="set-status-preset" data-status="${esc(
                      txt
                    )}">${esc(txt)}</button>`
                )
                .join("")}
              ${
                a.statusText
                  ? `<button type="button" class="preset-chip" data-action="set-status-preset" data-status="">Clear</button>`
                  : ""
              }
            </div>
          </div>
          <label class="toggle-row">
            <input type="checkbox" data-action="toggle-verified" ${
              a.verifiedBadge ? "checked" : ""
            }>
            <span>Show verified checkmark badge next to your name</span>
          </label>
        </div>
        ${
          !isMenuOnly
            ? `
        <div class="panel">
          <label class="panel-section-label">SPOTLIGHT CALL-TO-ACTION</label>
          <p class="sub" style="margin-bottom:14px;">Pin one highlighted action button above your links (booking, calendar, catalog, or reservation).</p>
          <div class="row2">
            <div class="field"><label>Button label</label><input data-field="ctaLabel" value="${esc(
              a.ctaLabel || ""
            )}" placeholder="${isBiz ? "Reserve a Table" : "Book a 15-min Call"}"></div>
            <div class="field"><label>Destination URL</label><input data-field="ctaUrl" value="${esc(
              a.ctaUrl || ""
            )}" placeholder="https://cal.com/you or WhatsApp link"></div>
          </div>
        </div>`
            : ""
        }`;
    } else if (tab === "links") {
      const items =
        (a.links || [])
          .map(
            /** @param {any} l @param {number} i */
            (l, i) => `
        <div class="link-item">
          <div class="link-ic">${iconSvg(l.type)}</div>
          <div class="link-meta"><div class="l1">${esc(
            l.label || (LINK_TYPES.find((t) => t[0] === l.type) || [])[1] || "Link"
          )}</div><div class="l2">${esc(l.url)}</div></div>
          <div class="link-actions">
            <button type="button" class="iconbtn" data-action="move-link" data-i="${i}" data-dir="-1" title="Move up">▲</button>
            <button type="button" class="iconbtn" data-action="move-link" data-i="${i}" data-dir="1" title="Move down">▼</button>
            <button type="button" class="iconbtn" data-action="del-link" data-i="${i}" title="Remove">✕</button>
          </div>
        </div>`
          )
          .join("") ||
        `<p class="sub" style="margin:0;">No links yet — add your first one below.</p>`;
      const quickTypes = [
        ["whatsapp", "WhatsApp"],
        ["wifi", "Guest Wi-Fi"],
        ["instagram", "Instagram"],
        ["linkedin", "LinkedIn"],
        ["website", "Website"],
        ["phone", "Phone"],
        ["email", "Email"],
      ];
      main = `
        <h2>Links</h2>
        <p class="sub">Add as many links as you want and reorder them anytime. Your phone, email, WhatsApp, and website also power your Quick-Tap Dock.</p>
        <div class="panel">${items}</div>
        <div class="panel">
          <label class="panel-section-label">QUICK-ADD PLATFORM</label>
          <div class="preset-chips" style="margin-bottom:16px;">
            ${quickTypes
              .map(
                ([id, label]) =>
                  `<button type="button" class="preset-chip" data-action="quick-link-type" data-linktype="${id}" data-linklabel="${label}">+ ${label}</button>`
              )
              .join("")}
          </div>
          <form data-form="add-link" id="add-link-form">
            <div class="row2">
              <div class="field"><label>Type</label>
                <select name="type">${LINK_TYPES.map(
                  (t) => `<option value="${t[0]}">${t[1]}</option>`
                ).join("")}</select>
              </div>
              <div class="field"><label>Label</label><input name="label" placeholder="e.g. Call me"></div>
            </div>
            <div class="field"><label>Value (number, email, or URL)</label><input name="url" placeholder="+94 729999245 / yourprofile" required></div>
            <button class="btn btn-primary" type="submit">Add link</button>
          </form>
        </div>`;
    } else if (tab === "design") {
      const accentHex = accentOf(a);
      const curStyle = a.cardStyle || "obsidian";
      const curTap = a.tapEffect || "pulse";
      const curShape = a.avatarShape || "circle";
      main = `
        <h2>Theme Studio</h2>
        <p class="sub">Craft how your card looks and animates the moment someone taps your NFC card.</p>
        <div class="panel">
          <label class="panel-section-label">CARD FINISH &amp; THEME</label>
          <div class="theme-cards-grid">
            ${CARD_THEMES.map(
              (t) => `
              <div class="theme-card-opt ${
                curStyle === t.id ? "active" : ""
              }" data-action="set-cardstyle" data-cardstyle="${t.id}">
                <div class="theme-card-preview" style="background:${
                  t.previewBg
                };border-color:${t.previewBorder};color:${t.previewText}">
                  <span class="tcp-dot" style="background:${accentHex}"></span>
                  <span class="tcp-lines"><i></i><i></i></span>
                </div>
                <div class="theme-card-name">${t.label}</div>
                <div class="theme-card-desc">${t.desc}</div>
              </div>`
            ).join("")}
          </div>
        </div>
        <div class="panel">
          <label class="panel-section-label">NFC TAP OPENING ANIMATION</label>
          <div class="tap-effects-grid">
            ${TAP_EFFECTS.map(
              (eff) => `
              <div class="tap-eff-opt ${
                curTap === eff.id ? "active" : ""
              }" data-action="set-tapeffect" data-tapeffect="${eff.id}">
                <div class="tap-eff-name">${eff.label}</div>
                <div class="tap-eff-desc">${eff.desc}</div>
              </div>`
            ).join("")}
          </div>
          <div class="sub" style="margin:10px 0 0;">Click <b>Replay NFC Tap</b> above the phone preview to test your opening animation.</div>
        </div>
        <div class="panel">
          <label class="panel-section-label">ACCENT COLOUR</label>
          <div class="swatches">
            ${THEMES.map(
              (t) =>
                `<div class="swatch ${
                  a.theme === t.id ? "active" : ""
                }" style="background:${
                  t.hex
                }" data-action="set-theme" data-theme="${t.id}"></div>`
            ).join("")}
            <label class="swatch custom-swatch ${
              a.theme && a.theme[0] === "#" ? "active" : ""
            }" style="background:${
              a.theme && a.theme[0] === "#"
                ? a.theme
                : "conic-gradient(red,yellow,lime,cyan,blue,magenta,red)"
            }" title="Custom colour">
              <input type="color" data-action="set-custom-theme" value="${
                a.theme && a.theme[0] === "#" ? a.theme : "#C68B59"
              }" style="opacity:0;width:100%;height:100%;cursor:pointer;">
            </label>
          </div>
        </div>
        <div class="panel">
          <label class="panel-section-label">BUTTON STYLE &amp; AVATAR FRAME</label>
          <div class="style-options-grid">
            ${BUTTON_STYLES.map(
              (bs) => `
              <div class="style-opt ${
                (a.buttonStyle || "outline") === bs.id ? "active" : ""
              }" data-action="set-btnstyle" data-style="${bs.id}">
                <div class="style-opt-preview"><span class="mini-btn ${
                  bs.id
                }" style="--accent:${accentHex}">Link</span></div>
                <div class="style-opt-label">${bs.label}</div>
              </div>`
            ).join("")}
          </div>
          <div class="style-options" style="margin-top:14px;">
            ${AVATAR_SHAPES.map(
              (sh) => `
              <div class="style-opt ${
                curShape === sh.id ? "active" : ""
              }" data-action="set-avatarshape" data-shape="${sh.id}">
                <div class="style-opt-preview"><span class="mini-avatar-shape shape-${
                  sh.id
                }" style="border-color:${accentHex}"></span></div>
                <div class="style-opt-label">${sh.label} Avatar</div>
              </div>`
            ).join("")}
          </div>
        </div>
        <div class="panel">
          <label class="panel-section-label">BANNER VECTOR ART</label>
          <div class="lineart-options">
            ${LINE_ART_OPTIONS.map(
              ([id, label]) => `
              <div class="lineart-opt ${
                (a.lineArt || "none") === id ? "active" : ""
              }" data-action="set-lineart" data-lineart="${id}">
                <div class="lineart-opt-preview" style="color:${accentHex}">${
                  id === "none"
                    ? '<span class="lineart-none">—</span>'
                    : lineArtSvg(id)
                }</div>
                <div class="lineart-opt-label">${label}</div>
              </div>`
            ).join("")}
          </div>
          <div class="sub" style="margin:10px 0 0;">Shows in the banner area — hidden automatically if you've uploaded a cover photo.</div>
        </div>
        <div class="panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
            <label class="panel-section-label" style="margin:0;">CARD BACKGROUND OVERRIDE</label>
            ${
              a.cardBg
                ? `<button type="button" class="preset-chip" data-action="set-cardbg" data-bg="">Reset to Theme</button>`
                : ""
            }
          </div>
          <div class="swatches">
            <div class="swatch ${
              !a.cardBg ? "active" : ""
            }" style="background:#16181D;border:1px solid var(--hair);" data-action="set-cardbg" data-bg="" title="Theme default"></div>
            <div class="swatch ${
              a.cardBg === "#FFFFFF" ? "active" : ""
            }" style="background:#FFFFFF;" data-action="set-cardbg" data-bg="#FFFFFF"></div>
            <div class="swatch ${
              a.cardBg === "#0B0B0D" ? "active" : ""
            }" style="background:#0B0B0D;" data-action="set-cardbg" data-bg="#0B0B0D"></div>
            <div class="swatch ${
              a.cardBg === "#F4EFE6" ? "active" : ""
            }" style="background:#F4EFE6;" data-action="set-cardbg" data-bg="#F4EFE6"></div>
            <div class="swatch ${
              a.cardBg === "#101820" ? "active" : ""
            }" style="background:#101820;" data-action="set-cardbg" data-bg="#101820"></div>
            <label class="swatch custom-swatch ${
              a.cardBg &&
              !["", "#FFFFFF", "#0B0B0D", "#F4EFE6", "#101820"].includes(a.cardBg)
                ? "active"
                : ""
            }" style="background:${
              a.cardBg &&
              !["", "#FFFFFF", "#0B0B0D", "#F4EFE6", "#101820"].includes(a.cardBg)
                ? a.cardBg
                : "conic-gradient(red,yellow,lime,cyan,blue,magenta,red)"
            }" title="Custom background">
              <input type="color" data-action="set-custom-cardbg" value="${
                a.cardBg && a.cardBg[0] === "#" ? a.cardBg : "#16181D"
              }" style="opacity:0;width:100%;height:100%;cursor:pointer;">
            </label>
          </div>
          <div class="sub" style="margin:10px 0 0;">Text colour adjusts automatically so it stays readable.</div>
        </div>
        <div class="panel">
          <label class="panel-section-label">CARD TYPOGRAPHY</label>
          <div class="font-options">
            ${CARD_FONTS.map(
              (f) => `
              <div class="font-opt ${
                (a.cardFont || "system") === f.id ? "active" : ""
              }" data-action="set-cardfont" data-font="${f.id}">
                <div class="font-opt-preview" style='${f.preview}'>Aa</div>
                <div class="font-opt-label">${f.label}</div>
              </div>`
            ).join("")}
          </div>
        </div>`;
    } else if (tab === "share") {
      main = `
        <h2>Share &amp; NFC Setup</h2>
        <p class="sub">This is the permanent link to program onto your Lunex NFC card or print as a QR code.</p>
        <div class="panel share-box" style="align-items:stretch;text-align:left;">
          <div class="link-copy"><span>${esc(
            publicUrl
          )}</span><button type="button" class="iconbtn" data-action="copy-link" title="Copy">⧉</button></div>
          <div style="text-align:center;"><div id="qr-holder"></div></div>
          <div class="share-btn-row" style="margin-top:16px;">
            <a class="btn btn-primary btn-block" href="${esc(
              publicUrl
            )}" target="_blank" rel="noopener">Open live card</a>
            <button type="button" class="btn btn-ghost btn-block" data-action="download-qr">Download QR PNG</button>
            <button type="button" class="btn btn-ghost btn-block" data-action="dl-vcard-dash">Download vCard</button>
          </div>
        </div>
        <div class="panel">
          <label class="panel-section-label">HOW TO WRITE TO YOUR NFC CARD</label>
          <div class="nfc-guide-steps">
            <div class="nfc-guide-step"><span>01</span><div>Open <b>NFC Tools</b> on iPhone or Android and tap <b>Write → Add a record → URL / URI</b>.</div></div>
            <div class="nfc-guide-step"><span>02</span><div>Paste your live link above, tap <b>Write</b>, and hold your Lunex NFC card to the back of your phone.</div></div>
            <div class="nfc-guide-step"><span>03</span><div>Every future profile edit, theme change, or menu update syncs instantly without rewriting.</div></div>
          </div>
        </div>`;
    } else if (tab === "analytics") {
      const an = a.analytics || { actions: {}, links: {} };
      const act = an.actions || {};
      const lnk = an.links || {};
      const leads = Array.isArray(a.leads) ? a.leads : [];

      const actionRows = [
        { label: "Save Contact (.vcf)", count: act.vcard || 0 },
        { label: "Quick Dock · Call", count: act.quick_phone || 0 },
        { label: "Quick Dock · Email", count: act.quick_email || 0 },
        { label: "Quick Dock · WhatsApp", count: act.quick_whatsapp || 0 },
        { label: "Quick Dock · Website", count: act.quick_website || 0 },
      ];
      if (a.accountType === "business") {
        actionRows.unshift({ label: "Google Review Button", count: act.review || 0 });
        actionRows.push({ label: "Get Directions", count: act.directions || 0 });
      }
      if (a.ctaLabel) {
        actionRows.push({ label: `Spotlight · ${a.ctaLabel}`, count: act.spotlight || 0 });
      }

      const linkRows = (a.links || []).map((l) => {
        const key = l.id || l.label || l.type;
        const typeLab = (LINK_TYPES.find((t) => t[0] === l.type) || [])[1] || "Link";
        return {
          label: l.label || typeLab,
          type: typeLab,
          count: lnk[key] || 0,
        };
      });

      const totalButtonTaps =
        Object.values(act).reduce((s, n) => s + (Number(n) || 0), 0) +
        Object.values(lnk).reduce((s, n) => s + (Number(n) || 0), 0);
      const maxCount = Math.max(
        1,
        ...actionRows.map((r) => r.count),
        ...linkRows.map((r) => r.count)
      );

      const renderBarRow = (label, count, badge = "") => {
        const pct = Math.round((count / maxCount) * 100);
        return `
          <div class="an-row">
            <div class="an-row-head">
              <span class="an-row-label">${esc(label)}${
                badge ? ` <span class="an-type-badge">${esc(badge)}</span>` : ""
              }</span>
              <span class="an-row-count">${count}</span>
            </div>
            <div class="an-bar-track"><div class="an-bar-fill" style="width:${pct}%"></div></div>
          </div>`;
      };

      const leadsHtml = leads.length
        ? leads
            .slice()
            .reverse()
            .map(
              (ld, revIdx) => {
                const origIdx = leads.length - 1 - revIdx;
                const dateStr = ld.createdAt
                  ? new Date(ld.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                  : "";
                return `
              <div class="lead-row">
                <div class="lead-row-main">
                  <div class="lead-row-name">${esc(ld.name || "Visitor")} ${
                  dateStr ? `<span class="lead-date">${esc(dateStr)}</span>` : ""
                }</div>
                  <div class="lead-row-meta">
                    <a href="tel:${esc((ld.phone || "").replace(/[^\d+]/g, ""))}">${esc(
                  ld.phone || ""
                )}</a>
                    ${
                      ld.email
                        ? ` · <a href="mailto:${esc(ld.email)}">${esc(ld.email)}</a>`
                        : ""
                    }
                  </div>
                  ${ld.note ? `<div class="lead-row-note">${esc(ld.note)}</div>` : ""}
                </div>
                <div class="link-actions">
                  ${
                    ld.phone
                      ? `<a class="iconbtn" href="https://wa.me/${esc(
                          ld.phone.replace(/[^\d]/g, "")
                        )}" target="_blank" rel="noopener" title="Message on WhatsApp">💬</a>`
                      : ""
                  }
                  <button type="button" class="iconbtn" data-action="del-lead" data-i="${origIdx}" title="Delete contact">✕</button>
                </div>
              </div>`;
              }
            )
            .join("")
        : `<p class="sub" style="margin:0;">No contacts captured yet. Visitors on Personal cards can tap <b>Share your contact back</b> to send you their details.</p>`;

      main = `
        <h2>Analytics &amp; Leads</h2>
        <p class="sub">See which buttons visitors tap most and manage contacts shared with you.</p>
        <div class="an-kpi-grid">
          <div class="panel an-kpi-card">
            <div class="an-kpi-val">${a.views || 0}</div>
            <div class="an-kpi-lab">Total Card Taps</div>
          </div>
          <div class="panel an-kpi-card">
            <div class="an-kpi-val">${totalButtonTaps}</div>
            <div class="an-kpi-lab">Button &amp; Link Taps</div>
          </div>
          <div class="panel an-kpi-card">
            <div class="an-kpi-val">${leads.length}</div>
            <div class="an-kpi-lab">Captured Contacts</div>
          </div>
        </div>
        <div class="panel">
          <label class="panel-section-label">LINK CLICKS</label>
          ${
            linkRows.length
              ? linkRows.map((r) => renderBarRow(r.label, r.count, r.type)).join("")
              : `<p class="sub" style="margin:0;">Add links in the Links tab to track clicks here.</p>`
          }
        </div>
        <div class="panel">
          <label class="panel-section-label">CARD ACTIONS &amp; QUICK DOCK</label>
          ${actionRows.map((r) => renderBarRow(r.label, r.count)).join("")}
        </div>
        <div class="panel">
          <label class="panel-section-label">CAPTURED CONTACTS (${leads.length})</label>
          ${leadsHtml}
        </div>`;
    } else if (tab === "account") {
      main = `
        <h2>Account</h2>
        <p class="sub">Manage your login for <b style="color:var(--text);font-weight:600;">${esc(
          a.username
        )}</b>.</p>
        <div class="panel">
          <form data-form="change-password">
            <div class="field"><label>Current password</label><input type="password" name="current" autocomplete="current-password" required></div>
            <div class="field"><label>New password</label><input type="password" name="new1" autocomplete="new-password" minlength="4" required></div>
            <div class="field"><label>Confirm new password</label><input type="password" name="new2" autocomplete="new-password" minlength="4" required></div>
            ${
              state.accountError
                ? `<div class="err-msg">${esc(state.accountError)}</div>`
                : ""
            }
            <button class="btn btn-primary" type="submit">Update password</button>
          </form>
        </div>
        <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:600;color:var(--text);">Signed in as @${esc(a.username)}</div>
            <div class="sub" style="margin:4px 0 0;">Sign out of this browser session and return to the Lunex website.</div>
          </div>
          <button type="button" class="btn btn-ghost" data-action="logout">Log out</button>
        </div>`;
    }

    const mobilePreviewHtml = state.mobilePreviewOpen
      ? `<div class="modal-overlay" data-action="close-mobile-preview-backdrop">
          <div class="mobile-preview-wrap">
            <div class="mobile-preview-head">
              <span class="preview-label" style="margin:0;">Live NFC Card Preview</span>
              <div style="display:flex;gap:8px;align-items:center;">
                <button type="button" class="btn btn-ghost btn-sm" data-action="replay-tap">Replay Tap</button>
                <button type="button" class="modal-close-btn" data-action="close-mobile-preview" aria-label="Close preview">✕</button>
              </div>
            </div>
            <div class="phone"><div class="phone-notch"></div><div class="phone-screen" id="mobile-preview-screen">${renderCardInner(
              a,
              { animateSplash: state.replayNonce > 0 }
            )}</div></div>
          </div>
        </div>`
      : "";

    return `
    <div class="dash">
      <div class="side">
        <div class="brand">
          <span class="brand-mark"><img src="assets/lunex-icon-dark.webp" alt=""></span>
          <img class="brand-logo brand-logo-wide" style="height:20px;" src="${currentBrandLogo()}" alt="Lunex NFC">
        </div>
        <div class="side-user-chip">
          <span class="side-user-av">${
            a.avatarUrl
              ? `<img src="${esc(a.avatarUrl)}" alt="">`
              : esc(initialsOf(a))
          }</span>
          <div class="side-user-meta">
            <div class="side-user-name">${esc(a.displayName || a.username)}</div>
            <div class="side-user-handle">@${esc(a.username)}</div>
          </div>
        </div>
        ${nav("profile", isMenuOnly ? "Menu Builder" : "Profile", iconWrap("profile"))}
        ${isMenuOnly ? "" : nav("links", "Links", iconWrap("links"))}
        ${nav("design", "Theme Studio", iconWrap("design"))}
        ${nav("analytics", "Analytics", iconWrap("analytics"))}
        ${nav("share", "Share", iconWrap("share"))}
        ${nav("account", "Account", iconWrap("account"))}
        <div class="side-spacer"></div>
        <div style="display:flex;justify-content:center;margin-bottom:10px;">${modeToggleBtn()}</div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="save">Save changes</button>
        <button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px;" data-action="go-home">Main website</button>
        <button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px;" data-action="logout">Log out</button>
      </div>
      <div class="main-col">${overviewStrip}<div class="dash-tab-body">${main}</div></div>
      <div class="preview-col">
        <div class="preview-head">
          <div class="preview-label" style="margin:0;">Live preview</div>
          <button type="button" class="replay-tap-btn" data-action="replay-tap" title="Replay NFC tap animation">↻ Replay Tap</button>
        </div>
        <div class="phone"><div class="phone-notch"></div><div class="phone-screen" id="preview-screen">${renderCardInner(
          a,
          { animateSplash: state.replayNonce > 0 }
        )}</div></div>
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
    const qrOverlay = state.cardQrOpen
      ? `<div class="modal-overlay" data-action="close-card-qr-backdrop">
          <div class="card-qr-modal">
            <div class="card-qr-head">
              <span>Scan to open @${esc(a.username)}</span>
              <button type="button" class="modal-close-btn" data-action="toggle-card-qr" aria-label="Close QR">✕</button>
            </div>
            <div id="public-qr-holder"></div>
            <button type="button" class="btn btn-primary btn-block" style="margin-top:14px;" data-action="share-card">Share Profile Link</button>
          </div>
        </div>`
      : "";
    return `<div class="card-page">${renderCardInner(a, {
      animateSplash: true,
    })}${qrOverlay}</div>`;
  }

  function viewLoading() {
    return `<div class="skeleton-loading">Loading your Lunex NFC card…</div>`;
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
    document.body.classList.toggle(
      "light-mode",
      !isLanding && state.mode === "light" && state.route !== "public"
    );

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

    if (state.route === "dashboard" && state.dashTab === "share") {
      const holder = $("#qr-holder");
      const QRCtor = /** @type {any} */ (window).QRCode;
      if (holder && QRCtor) {
        holder.innerHTML = "";
        const publicUrl = publicUrlFor(state.account.username);
        try {
          new QRCtor(holder, {
            text: publicUrl,
            width: 164,
            height: 164,
            colorDark: "#0E0F13",
            colorLight: "#ffffff",
          });
        } catch (_e) {}
      }
    }

    if (state.route === "public" && state.cardQrOpen && state.publicData) {
      const pubHolder = $("#public-qr-holder");
      const QRCtor = /** @type {any} */ (window).QRCode;
      if (pubHolder && QRCtor) {
        pubHolder.innerHTML = "";
        const publicUrl = publicUrlFor(state.publicData.username);
        try {
          new QRCtor(pubHolder, {
            text: publicUrl,
            width: 190,
            height: 190,
            colorDark: "#0E0F13",
            colorLight: "#ffffff",
          });
        } catch (_e) {}
      }
    }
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
    if (location.search || location.pathname !== "/") {
      history.replaceState(null, "", "/");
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
        acc.passHash = passHash;
        await insertAccount(acc);
        sessionSet(username);
        state.username = username;
        state.account = acc;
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

  async function persist() {
    const result = await updateAccount(state.account);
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
    state.cardQrOpen = false;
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
        updateAccount(data);
      }
    } catch (e) {
      console.error(e);
      state.publicError = true;
      state.publicMissing = false;
    }
    state.route = "public";
    renderPortal();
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

  // Active nav sync on click & scroll
  /** @param {string} key */
  function setActiveNav(key) {
    $$("[data-nav]").forEach((link) => {
      link.classList.toggle("is-active", link.getAttribute("data-nav") === key);
    });
  }

  const sectionIds = ["home", "products", "solutions", "contact"];
  if ("IntersectionObserver" in window) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        if (state.route !== "landing") return;
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target.id) {
            setActiveNav(entry.target.id);
          }
        });
      },
      { rootMargin: "-40% 0px -45% 0px" }
    );
    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) navObserver.observe(el);
    });
  }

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

  // Live Interactive Demo Card (Personal vs Business)
  function renderDemoShowcase() {
    const screen = $("#landing-demo-screen");
    if (!screen) return;
    const data = DEMO_PROFILES[state.demoKey] || DEMO_PROFILES.personal;
    screen.innerHTML = renderCardInner(data, { isDemo: true });
  }
  renderDemoShowcase();

  $$("[data-demo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.demoKey = btn.getAttribute("data-demo") || "personal";
      state.activeMenuCategory = "All";
      $$("[data-demo]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      renderDemoShowcase();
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
  $$(".finish-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const finish = btn.getAttribute("data-finish") || "matte";
      $$(".finish-pill").forEach((b) => b.classList.toggle("is-active", b === btn));
      const card = $("#order-live-card");
      if (card) {
        card.classList.toggle("finish-matte", finish === "matte");
        card.classList.toggle("finish-metal", finish === "metal");
      }
    });
  });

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
      closeWifiModal();
      closeLeadModal();
      closeMenuPhotoLightbox();
      if (state.mobilePreviewOpen) {
        state.mobilePreviewOpen = false;
        renderPortal();
      }
      if (state.cardQrOpen) {
        state.cardQrOpen = false;
        renderPortal();
      }
    }
  });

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

    // Open Auto-Join Wi-Fi QR modal on card tap
    const wifiBtn = target.closest("[data-wifi-copy]");
    if (wifiBtn) {
      e.preventDefault();
      const raw = wifiBtn.getAttribute("data-wifi-copy") || "";
      const labEl = wifiBtn.querySelector(".lab");
      const label = labEl ? labEl.textContent || "Guest Wi-Fi" : "Guest Wi-Fi";
      openWifiModal(raw, label);
      return;
    }

    // Close Wi-Fi or Lead modals on backdrop click
    if (target.id === "lunex-wifi-modal") {
      closeWifiModal();
      return;
    }
    if (target.id === "lunex-lead-modal") {
      closeLeadModal();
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
    if (action === "toggle-mode") {
      state.mode = state.mode === "light" ? "dark" : "light";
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
      return renderPortal();
    }
    if (action === "logout") return logout();
    if (action === "save") {
      await persist();
      return toast("Saved.");
    }
    if (action === "set-cardstyle") {
      state.account.cardStyle = el.getAttribute("data-cardstyle") || "obsidian";
      state.replayNonce++;
      await persist();
      return renderPortal();
    }
    if (action === "set-tapeffect") {
      state.account.tapEffect = el.getAttribute("data-tapeffect") || "pulse";
      state.replayNonce++;
      await persist();
      return renderPortal();
    }
    if (action === "set-avatarshape") {
      state.account.avatarShape = el.getAttribute("data-shape") || "circle";
      await persist();
      return renderPortal();
    }
    if (action === "replay-tap") {
      state.replayNonce++;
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
    if (action === "close-card-qr-backdrop") {
      if (e.target === el) {
        state.cardQrOpen = false;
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
      const llabel = el.getAttribute("data-linklabel") || "";
      const form = /** @type {HTMLFormElement | null} */ ($("#add-link-form"));
      if (form) {
        const typeEl = /** @type {HTMLSelectElement | null} */ (
          form.elements.namedItem("type")
        );
        const labelEl = /** @type {HTMLInputElement | null} */ (
          form.elements.namedItem("label")
        );
        const urlEl = /** @type {HTMLInputElement | null} */ (
          form.elements.namedItem("url")
        );
        if (typeEl) typeEl.value = ltype;
        if (labelEl) labelEl.value = llabel;
        if (urlEl) {
          urlEl.placeholder =
            ltype === "wifi"
              ? "Guest_WiFi · Pass: welcome2026"
              : "+94 729999245 / yourprofile";
          urlEl.focus();
        }
      }
      return;
    }
    if (action === "toggle-card-qr") {
      if (state.route === "public") {
        state.cardQrOpen = !state.cardQrOpen;
        return renderPortal();
      }
      toast("Visitors see your scannable QR here on the live card.");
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
      openLeadModal();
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
      openMenuPhotoLightbox(imgUrl);
      return;
    }
    if (action === "close-menu-lightbox") return closeMenuPhotoLightbox();
    if (action === "set-menu-cat") {
      state.activeMenuCategory = el.getAttribute("data-cat") || "All";
      if (state.route === "landing") {
        renderDemoShowcase();
      } else if (state.route === "dashboard") {
        syncPreviewScreens();
      } else if (state.route === "public") {
        renderPortal();
      }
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
      const acc = state.route === "public" ? state.publicData : state.account;
      if (!acc) return;
      const shareUrl = publicUrlFor(acc.username);
      if (navigator.share) {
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
      return downloadVCard(data);
    }
    if (action === "dl-vcard-demo") {
      const data = DEMO_PROFILES[state.demoKey] || DEMO_PROFILES.personal;
      return downloadVCard(data);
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
        state.publicData.leads = Array.isArray(state.publicData.leads)
          ? state.publicData.leads
          : [];
        state.publicData.leads.push({
          id: uid(),
          name,
          phone,
          email,
          note,
          createdAt: new Date().toISOString(),
        });
        const res = await updateAccount(state.publicData);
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
      return;
    }
    if (target.id === "auth-password" || target.id === "auth-confirm-password") {
      if (target.id === "auth-password") state.authPassword = target.value;
      if (target.id === "auth-confirm-password") state.authConfirmPassword = target.value;
      updatePasswordMatchHint();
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
      syncPreviewScreens();
      return;
    }
    const f = target.dataset.field;
    if (f) setField(f, target.value);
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
    if (target.dataset.menufield) {
      const i = parseInt(target.dataset.i || "0", 10);
      state.account.menuItems[i][target.dataset.menufield] = target.value;
      await persist();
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
          3.8,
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
      rawPath &&
      !rawPath.includes("/") &&
      rawPath !== "index.html" &&
      !/\.[a-z0-9]+$/i.test(rawPath) &&
      /^[a-z0-9_.-]+$/i.test(rawPath)
        ? rawPath
        : "";
    const publicUser = queryUser || pathUser;
    if (publicUser) {
      if (pathUser && location.pathname.endsWith("/")) {
        history.replaceState(null, "", "/" + encodeURIComponent(pathUser));
      }
      await loadPublic(publicUser);
      return;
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

    state.route = "landing";
    renderPortal();
  }

  boot();
})();
