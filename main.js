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

  /** @type {Record<string, string>} */
  const ICONS = {
    location:
      '<rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#FEE2E2"/><path d="M12 4.8c-3.1 0-5.6 2.48-5.6 5.55 0 3.96 4.78 7.95 5.24 8.32a.56.56 0 0 0 .72 0c.46-.37 5.24-4.36 5.24-8.32 0-3.07-2.5-5.55-5.6-5.55Z" fill="#EA4335"/><circle cx="12" cy="10.3" r="2.2" fill="#FFFFFF"/>',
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
    if (BRAND_MARK[type]) return brandSvg(type);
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

  /** The account whose card the visitor is currently looking at. */
  function currentCardAccount() {
    if (state.route === "public" && state.publicData) return state.publicData;
    if (state.route === "dashboard" && state.account) return state.account;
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
   * @param {{isDemo?: boolean, animateSplash?: boolean, showVcard?: boolean, entering?: boolean}} [opts]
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
      ? `<span class="verified-seal" title="Verified Lunex NFC Profile" aria-label="Verified"><svg viewBox="0 0 24 24" width="20" height="20" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" fill="#0A84FF"/><path d="M7.9 12.4l2.7 2.7 5.5-5.7" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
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
            ${phoneFrameHtml(
              "mobile-preview-screen",
              renderCardInner(a, { animateSplash: state.replayNonce > 0 }),
              { url: displayUrlFor(a.username), cls: "dash-phone" }
            )}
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
        ${phoneFrameHtml(
          "preview-screen",
          renderCardInner(a, { animateSplash: state.replayNonce > 0 }),
          { url: displayUrlFor(a.username), cls: "dash-phone" }
        )}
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
    })}</div>`;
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

    syncCardScrollState();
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
      if ($("#lunex-menu-lightbox")) {
        closeMenuPhotoLightbox();
        return;
      }
      if ($("#lunex-sheet")) {
        closeSheet();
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
      openCardQrSheet(el);
      return;
    }
    if (action === "close-sheet") return closeSheet();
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
      const data = DEMO_PROFILES[state.demoKey] || DEMO_PROFILES.personal;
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
