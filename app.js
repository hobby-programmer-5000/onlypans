(() => {
  "use strict";

  const DATA = window.ONLYPANS_DATA || { categories: [], creators: [], pans: [] };
  const PANS = DATA.pans || [];
  const CATEGORIES = DATA.categories || [];
  const CREATORS = DATA.creators || [];
  const CREATOR_MAP = Object.fromEntries(CREATORS.map(c => [c.id, c]));
  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  const STORAGE_KEY = "onlypans_state_v1";

  const DEFAULT_STATE = {
    likes: [],
    saved: [],
    hidden: [],
    followed: [],
    views: {},        // { panId: count }
    quiz: null,       // { heat: 'high'|'mid'|'low', material: 'cast-iron'|'copper'|'stainless'|'any', style: 'sear'|'simmer'|'stirfry'|'collect' }
    theme: "light",
    layout: "masonry",
    sort: "recommended",
  };

  let state = loadState();
  let ui = {
    view: "home",
    category: "all",
    creatorFilter: null,
    search: "",
    material: "all",
    minHeat: 0,
    savedTab: "saved",
    creditsSource: "all",
    activePanId: null,
    quizStep: 0,
    quizDraft: { heat: "high", material: "any", style: "sear" },
    sessionSeed: Math.floor(Math.random() * 100000),
  };

  const TIP_JOKES = [
    "Tipped $0.00! Instead, dry your cast iron on the stove for 60 seconds after washing.",
    "Tipped $0.00! Pro tip: preheat the pan BEFORE adding the oil — fewer regrets, better crust.",
    "Tipped $0.00! Don't crowd the skillet unless you enjoy aggressively steaming mushrooms.",
    "Tipped $0.00! A tiny drop of dish soap on seasoned cast iron is fine. Grandma's skillet will survive.",
    "Tipped $0.00! Remember to deglaze the fond — that's where all the emotional depth lives.",
    "Tipped $0.00! Turn pot handles inward. OnlyPans cares about your knees.",
    "Tipped $0.00! Real love is letting stainless steel pass the Leidenfrost water-droplet test.",
  ];

  // ---------------- Utilities ----------------
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        likes: Array.isArray(parsed.likes) ? parsed.likes : [],
        saved: Array.isArray(parsed.saved) ? parsed.saved : [],
        hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
        followed: Array.isArray(parsed.followed) ? parsed.followed : [],
        views: parsed.views && typeof parsed.views === "object" ? parsed.views : {},
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hashNum(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h + ui.sessionSeed) >>> 0) / 4294967295;
  }

  function jaccard(a, b) {
    if (!a.length || !b.length) return 0;
    const setA = new Set(a.map(x => x.toLowerCase()));
    const setB = new Set(b.map(x => x.toLowerCase()));
    let inter = 0;
    for (const x of setA) if (setB.has(x)) inter++;
    return inter / (setA.size + setB.size - inter);
  }

  function toast(message, undoLabel, undoFn) {
    const region = document.getElementById("toast-region");
    const el = document.createElement("div");
    el.className = "toast";
    const span = document.createElement("span");
    span.textContent = message;
    el.appendChild(span);
    if (undoLabel && typeof undoFn === "function") {
      const btn = document.createElement("button");
      btn.textContent = undoLabel;
      btn.addEventListener("click", () => {
        undoFn();
        el.remove();
      });
      el.appendChild(btn);
    }
    region.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  function heatFlames(level) {
    const n = Math.max(1, Math.min(5, Number(level) || 3));
    return "🔥".repeat(n);
  }

  function formatAttribution(pan) {
    return `"${pan.originalTitle}" by ${pan.creator} (${pan.sourceName}) — Licensed under ${pan.license}`;
  }

  async function copyText(text, okMsg = "Copied to clipboard!") {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast(okMsg);
    }
  }

  // ---------------- Recommendation Engine ----------------
  function itemSimilarity(a, b) {
    if (a.id === b.id) return 0;
    let score = 0;
    if (a.category === b.category) score += 0.30;
    if (a.material === b.material) score += 0.25;
    if (a.creatorId === b.creatorId) score += 0.12;
    score += 0.22 * jaccard(a.tags || [], b.tags || []);
    const heatGap = Math.abs((a.heatLevel || 3) - (b.heatLevel || 3));
    score += 0.11 * Math.max(0, 1 - heatGap / 4);
    return score;
  }

  function quizMatchScore(pan) {
    if (!state.quiz) return 0.5;
    const { heat, material, style } = state.quiz;
    let s = 0.25;
    // Heat match
    if (heat === "high" && pan.heatLevel >= 4) s += 0.28;
    else if (heat === "mid" && pan.heatLevel >= 2 && pan.heatLevel <= 4) s += 0.28;
    else if (heat === "low" && pan.heatLevel <= 3) s += 0.28;

    // Material match
    const mat = (pan.material || "").toLowerCase();
    if (material === "any") s += 0.22;
    else if (material === "cast-iron" && (mat.includes("cast iron") || mat.includes("iron"))) s += 0.28;
    else if (material === "copper" && (mat.includes("copper") || mat.includes("brass") || mat.includes("bronze"))) s += 0.28;
    else if (material === "stainless" && (mat.includes("stainless") || mat.includes("steel"))) s += 0.28;

    // Style match
    const tags = (pan.tags || []).join(" ").toLowerCase() + " " + pan.category;
    if (style === "sear" && /sear|steak|skillet|cast-iron|egg|sizzl/.test(tags)) s += 0.24;
    else if (style === "simmer" && /simmer|soup|stew|pot|dutch|sauce|boil/.test(tags)) s += 0.24;
    else if (style === "stirfry" && /wok|flame|stir|asian|high-heat/.test(tags)) s += 0.24;
    else if (style === "collect" && /vintage|museum|copper|heritage|antique|relic/.test(tags)) s += 0.24;

    return Math.min(1, s);
  }

  function scorePan(pan) {
    const likedPans = PANS.filter(p => state.likes.includes(p.id) || state.saved.includes(p.id));
    const hiddenSet = new Set(state.hidden);
    const viewedCats = new Set(
      Object.keys(state.views).map(id => PANS.find(p => p.id === id)?.category).filter(Boolean)
    );

    const qScore = quizMatchScore(pan);

    // Similarity to user's liked/saved pans
    let bestSim = 0;
    let bestAnchor = null;
    for (const lp of likedPans) {
      if (lp.id === pan.id) continue;
      const sim = itemSimilarity(pan, lp);
      if (sim > bestSim) {
        bestSim = sim;
        bestAnchor = lp;
      }
    }

    // Tag affinity across liked/saved/viewed
    const tagWeights = {};
    for (const id of state.likes) {
      const p = PANS.find(x => x.id === id);
      (p?.tags || []).forEach(t => { tagWeights[t] = (tagWeights[t] || 0) + 1; });
    }
    for (const id of state.saved) {
      const p = PANS.find(x => x.id === id);
      (p?.tags || []).forEach(t => { tagWeights[t] = (tagWeights[t] || 0) + 1.3; });
    }
    const maxTagW = Math.max(1, ...Object.values(tagWeights));
    const tagScore = (pan.tags || []).length
      ? (pan.tags || []).reduce((acc, t) => acc + (tagWeights[t] || 0) / maxTagW, 0) / pan.tags.length
      : 0;

    const followBoost = state.followed.includes(pan.creatorId) ? 1 : 0;
    const popNorm = Math.min(1, (pan.popularity || 50) / 100);

    // Serendipity exploration boost for unseen categories (beats filter bubble!)
    const isWildcard = likedPans.length >= 2 && !viewedCats.has(pan.category) && bestSim < 0.35 && hashNum(pan.id) > 0.65;
    const serendipity = isWildcard ? 0.16 : hashNum(pan.id) * 0.05;

    let total =
      0.30 * qScore +
      0.30 * (likedPans.length ? bestSim : popNorm) +
      0.15 * followBoost +
      0.15 * (likedPans.length ? tagScore : qScore) +
      0.10 * popNorm +
      serendipity;

    if (hiddenSet.has(pan.id)) total -= 2.0;

    // Explainability reason string
    let why = "Trending CC0 classic";
    if (followBoost) {
      why = `Following ${CREATOR_MAP[pan.creatorId]?.handle || pan.creatorId}`;
    } else if (bestAnchor && bestSim >= 0.42) {
      why = `Because you liked "${bestAnchor.title}"`;
    } else if (state.quiz && qScore >= 0.72) {
      why = `Matches your ${state.quiz.heat}-heat taste profile`;
    } else if (isWildcard) {
      why = "Wildcard pick · Break the bubble";
    } else if (pan.sourceApi === "artic" || pan.category === "vintage") {
      why = "Museum CC0 Relic · Editor's pick";
    } else if (pan.heatLevel >= 5) {
      why = "High-heat crowd favorite";
    }

    const matchPct = Math.max(58, Math.min(99, Math.round(56 + Math.min(1, total) * 43)));
    return { score: total, matchPct, why, isWildcard };
  }

  function getRankedPans(includeHidden = false) {
    const base = includeHidden ? PANS : PANS.filter(p => !state.hidden.includes(p.id));
    const scored = base.map(pan => ({ pan, meta: scorePan(pan) }));
    scored.sort((a, b) => {
      if (ui.sort === "heat") return (b.pan.heatLevel - a.pan.heatLevel) || (b.meta.score - a.meta.score);
      if (ui.sort === "saved") return (b.pan.popularity - a.pan.popularity);
      if (ui.sort === "classic") {
        const av = a.pan.category === "vintage" ? 1 : 0;
        const bv = b.pan.category === "vintage" ? 1 : 0;
        return (bv - av) || (b.meta.score - a.meta.score);
      }
      return b.meta.score - a.meta.score;
    });
    return scored;
  }

  function filterPans(list) {
    const q = ui.search.trim().toLowerCase();
    return list.filter(({ pan }) => {
      if (ui.category !== "all" && pan.category !== ui.category) return false;
      if (ui.creatorFilter && pan.creatorId !== ui.creatorFilter) return false;
      if (ui.material !== "all" && pan.material !== ui.material) return false;
      if (ui.minHeat > 0 && (pan.heatLevel || 0) < ui.minHeat) return false;
      if (q) {
        const creator = CREATOR_MAP[pan.creatorId];
        const hay = [
          pan.title, pan.caption, pan.originalTitle, pan.material,
          pan.category, pan.creator, pan.sourceName,
          creator?.handle || "", creator?.name || "",
          ...(pan.tags || [])
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  // ---------------- User Actions ----------------
  function toggleInArray(key, id, labelOn, labelOff) {
    const arr = state[key];
    const idx = arr.indexOf(id);
    if (idx >= 0) {
      arr.splice(idx, 1);
      saveState();
      updateBadges();
      renderCurrent();
      if (labelOff) toast(labelOff);
      return false;
    } else {
      arr.push(id);
      saveState();
      updateBadges();
      renderCurrent();
      if (labelOn) toast(labelOn);
      return true;
    }
  }

  function hidePan(id) {
    if (!state.hidden.includes(id)) {
      state.hidden.push(id);
      saveState();
      updateBadges();
      renderCurrent();
      toast("Hidden — we'll show fewer like this.", "Undo", () => {
        state.hidden = state.hidden.filter(x => x !== id);
        saveState();
        updateBadges();
        renderCurrent();
      });
    }
  }

  function unhidePan(id) {
    state.hidden = state.hidden.filter(x => x !== id);
    saveState();
    updateBadges();
    renderCurrent();
    toast("Restored to your feed.");
  }

  function recordView(id) {
    state.views[id] = (state.views[id] || 0) + 1;
    saveState();
  }

  function setView(viewName) {
    ui.view = viewName;
    document.querySelectorAll(".view").forEach(v => {
      v.hidden = v.id !== `view-${viewName}`;
    });
    document.querySelectorAll("[data-nav]").forEach(btn => {
      const target = btn.getAttribute("data-nav");
      if (btn.classList.contains("nav-btn") || btn.classList.contains("mobile-nav-btn")) {
        btn.classList.toggle("is-active", target === viewName);
      }
    });
    renderCurrent();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateBadges() {
    document.getElementById("badge-creators").textContent = CREATORS.length;
    document.getElementById("badge-saved").textContent = state.saved.length;
    document.getElementById("stat-likes").textContent = state.likes.length;
    document.getElementById("stat-saved").textContent = state.saved.length;
    document.getElementById("stat-hidden").textContent = state.hidden.length;
    document.getElementById("tab-saved-count").textContent = state.saved.length;
    document.getElementById("tab-liked-count").textContent = state.likes.length;
    document.getElementById("tab-hidden-count").textContent = state.hidden.length;

    const summary = document.getElementById("taste-summary-text");
    if (state.quiz) {
      summary.textContent = `Personalized (${state.quiz.heat} heat · ${state.quiz.material} · ${state.quiz.style}) + ${state.likes.length} likes + ${state.followed.length} follows.`;
    } else if (state.likes.length || state.saved.length || state.followed.length) {
      summary.textContent = `Active feedback loop: adapting live from ${state.likes.length} likes, ${state.saved.length} saves, and ${state.followed.length} followed creators.`;
    } else {
      summary.textContent = "Cold start mode — like a pan, take the quiz, or follow a creator to personalize your feed.";
    }
  }

  // ---------------- Rendering Components ----------------
  function renderCategoryBar() {
    const bar = document.getElementById("category-bar");
    const allPill = `<button class="cat-pill ${ui.category === "all" && !ui.creatorFilter ? "is-active" : ""}" data-cat="all" role="tab">All Cookware (${PANS.length})</button>`;
    const catPills = CATEGORIES.map(c => {
      const count = PANS.filter(p => p.category === c.id).length;
      if (!count) return "";
      return `<button class="cat-pill ${ui.category === c.id ? "is-active" : ""}" data-cat="${esc(c.id)}" role="tab" title="${esc(c.tagline)}">${esc(c.label)} (${count})</button>`;
    }).join("");
    const creatorTag = ui.creatorFilter && CREATOR_MAP[ui.creatorFilter]
      ? `<button class="cat-pill is-active" data-clear-creator="1">${esc(CREATOR_MAP[ui.creatorFilter].handle)} ×</button>`
      : "";
    bar.innerHTML = allPill + creatorTag + catPills;
  }

  function renderHeroSpotlight() {
    const pill = document.getElementById("hero-count-pill");
    pill.textContent = `${PANS.length} verified CC0 photos`;
    const ranked = getRankedPans();
    const top = ranked[0];
    const box = document.getElementById("hero-spotlight");
    if (!top) return;
    box.innerHTML = `
      <img src="${esc(top.pan.image)}" alt="${esc(top.pan.title)}" />
      <div class="spotlight-overlay">
        <small>${top.meta.matchPct}% Match · Top Pick</small>
        <strong>${esc(top.pan.title)}</strong>
        <span>${esc(top.meta.why)} · ${esc(top.pan.license)}</span>
      </div>
    `;
    box.onclick = () => openPanModal(top.pan.id);
  }

  function renderCreatorStrip() {
    const el = document.getElementById("creator-strip");
    el.innerHTML = CREATORS.map(c => {
      const count = PANS.filter(p => p.creatorId === c.id).length;
      const sample = PANS.find(p => p.creatorId === c.id);
      const isSelected = ui.creatorFilter === c.id;
      return `
        <button class="creator-mini ${isSelected ? "is-selected" : ""}" data-filter-creator="${esc(c.id)}">
          <span class="creator-avatar">
            ${sample ? `<img src="${esc(sample.image)}" alt="${esc(c.name)}" loading="lazy" />` : esc(c.initials)}
          </span>
          <span class="creator-mini-meta">
            <strong>${esc(c.handle)}</strong>
            <span>${count} posts · $0.00</span>
          </span>
        </button>
      `;
    }).join("");
  }

  function createPanCardHTML({ pan, meta }, opts = {}) {
    const creator = CREATOR_MAP[pan.creatorId] || { handle: "@onlypans", name: pan.creator };
    const isLiked = state.likes.includes(pan.id);
    const isSaved = state.saved.includes(pan.id);
    const isHidden = state.hidden.includes(pan.id);
    const badgeClass = meta.isWildcard ? "match-chip is-wildcard" : "match-chip";
    const badgeText = meta.isWildcard ? "Wildcard" : `${meta.matchPct}% match`;

    return `
      <article class="pan-card" data-pan-id="${esc(pan.id)}">
        <div class="pan-media" data-open-pan="${esc(pan.id)}">
          <img src="${esc(pan.image)}" alt="${esc(pan.title)}" loading="lazy" />
          <div class="card-badges">
            <span class="${badgeClass}">${esc(badgeText)}</span>
            <span class="cc0-chip">${esc(pan.license === "CC0 1.0" ? "CC0" : "PD")}</span>
          </div>
          <div class="card-hover-actions">
            <button class="media-action-btn ${isLiked ? "is-on" : ""}" data-like="${esc(pan.id)}" title="${isLiked ? "Unlike" : "Sizzle / Like"}" aria-label="Like ${esc(pan.title)}">♥</button>
            <button class="media-action-btn ${isSaved ? "is-saved" : ""}" data-save="${esc(pan.id)}" title="${isSaved ? "Remove bookmark" : "Save"}" aria-label="Save ${esc(pan.title)}">★</button>
            ${opts.showUnhide && isHidden
              ? `<button class="media-action-btn" data-unhide="${esc(pan.id)}" title="Restore to feed" aria-label="Restore ${esc(pan.title)}">↺</button>`
              : `<button class="media-action-btn" data-hide="${esc(pan.id)}" title="Not interested" aria-label="Hide ${esc(pan.title)}">✕</button>`}
          </div>
        </div>
        <div class="pan-body">
          <div class="why-line">${esc(meta.why)}</div>
          <h3 class="pan-title" data-open-pan="${esc(pan.id)}">${esc(pan.title)}</h3>
          <p class="pan-caption">${esc(pan.caption)}</p>
          <div class="pan-meta-row">
            <button class="creator-inline" data-filter-creator="${esc(pan.creatorId)}">${esc(creator.handle)}</button>
            <span class="heat-flames" title="Heat level ${pan.heatLevel}/5">${heatFlames(pan.heatLevel)}</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderCarousels(ranked) {
    const host = document.getElementById("carousel-rows");
    if (ui.category !== "all" || ui.creatorFilter || ui.search.trim()) {
      host.innerHTML = "";
      return;
    }

    const rows = [];
    // Row 1: Personalized / Because you liked...
    const lastLikedId = state.likes[state.likes.length - 1] || state.saved[state.saved.length - 1];
    const lastLiked = lastLikedId ? PANS.find(p => p.id === lastLikedId) : null;
    if (lastLiked) {
      const similar = ranked
        .filter(r => r.pan.id !== lastLiked.id)
        .map(r => ({ ...r, sim: itemSimilarity(r.pan, lastLiked) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, 8);
      rows.push({
        title: `Because you liked "${lastLiked.title}"`,
        subtitle: "Item-to-item similarity across material, heat rating, category, and tags.",
        items: similar,
      });
    } else {
      rows.push({
        title: "Fresh Off the Burner",
        subtitle: "Top cold-start picks with balanced variety across cast iron, skillets, woks, and copper.",
        items: ranked.slice(0, 8),
      });
    }

    // Row 2: Wildcards / Anti-filter-bubble (enforces category diversity!)
    const row1Ids = new Set(rows[0].items.map(r => r.pan.id));
    const row1Cats = new Set(rows[0].items.slice(0, 4).map(r => r.pan.category));
    const wildPool = ranked.filter(r => !row1Ids.has(r.pan.id));
    // Prefer categories NOT already dominating row 1, at most 1 per category first
    const wildcards = [];
    const seenCats = new Set();
    for (const r of wildPool) {
      if (!row1Cats.has(r.pan.category) && !seenCats.has(r.pan.category)) {
        wildcards.push(r);
        seenCats.add(r.pan.category);
      }
      if (wildcards.length >= 8) break;
    }
    for (const r of wildPool) {
      if (wildcards.length >= 8) break;
      if (!wildcards.includes(r) && !seenCats.has(r.pan.category)) {
        wildcards.push(r);
        seenCats.add(r.pan.category);
      }
    }
    for (const r of wildPool) {
      if (wildcards.length >= 8) break;
      if (!wildcards.includes(r)) wildcards.push(r);
    }
    if (wildcards.length >= 4) {
      rows.push({
        title: "Wildcard Picks · Beat the Filter Bubble",
        subtitle: "One standout pick from each category so you don't end up in a single-skillet echo chamber.",
        items: wildcards.map(w => ({
          ...w,
          meta: {
            ...w.meta,
            isWildcard: true,
            why: row1Cats.has(w.pan.category) ? w.meta.why : `Explore ${CATEGORY_MAP[w.pan.category]?.label || w.pan.category}`,
          },
        })),
      });
    }

    host.innerHTML = rows.map(row => `
      <div class="section-block">
        <div class="section-head">
          <div>
            <h2>${esc(row.title)}</h2>
            <p>${esc(row.subtitle)}</p>
          </div>
        </div>
        <div class="carousel-row">
          ${row.items.map(item => createPanCardHTML(item)).join("")}
        </div>
      </div>
    `).join("");
  }

  function renderHome() {
    renderHeroSpotlight();
    renderCreatorStrip();
    const ranked = getRankedPans();
    renderCarousels(ranked);
    const filtered = filterPans(ranked);
    const titleEl = document.getElementById("home-grid-title");
    if (ui.creatorFilter && CREATOR_MAP[ui.creatorFilter]) {
      titleEl.textContent = `${CREATOR_MAP[ui.creatorFilter].name} (${CREATOR_MAP[ui.creatorFilter].handle})`;
    } else if (ui.category !== "all" && CATEGORY_MAP[ui.category]) {
      titleEl.textContent = CATEGORY_MAP[ui.category].label;
    } else if (ui.search.trim()) {
      titleEl.textContent = `Search results for "${ui.search.trim()}"`;
    } else {
      titleEl.textContent = "Your Ranked Discovery Feed";
    }
    const grid = document.getElementById("home-grid");
    grid.className = `pan-grid ${state.layout === "masonry" ? "is-masonry" : "is-grid"}`;
    grid.innerHTML = filtered.length
      ? filtered.map(item => createPanCardHTML(item)).join("")
      : `<div class="empty-state" style="column-span:all"><h3>No matching pans found.</h3><p>Try clearing your search or category filter.</p></div>`;
  }

  function renderExplore() {
    const ranked = getRankedPans();
    const filtered = filterPans(ranked);
    const grid = document.getElementById("explore-grid");
    const empty = document.getElementById("explore-empty");
    const sub = document.getElementById("explore-subtitle");
    sub.textContent = `Showing ${filtered.length} of ${PANS.length} verified CC0/Public Domain cookware photos.`;
    if (!filtered.length) {
      grid.innerHTML = "";
      empty.hidden = false;
    } else {
      empty.hidden = true;
      grid.className = `pan-grid ${state.layout === "masonry" ? "is-masonry" : "is-grid"}`;
      grid.innerHTML = filtered.map(item => createPanCardHTML(item)).join("");
    }
  }

  function renderCreators() {
    const grid = document.getElementById("creators-grid");
    grid.innerHTML = CREATORS.map(c => {
      const posts = PANS.filter(p => p.creatorId === c.id);
      const banner = posts[0]?.image || "";
      const isFollowing = state.followed.includes(c.id);
      return `
        <article class="creator-card">
          <div class="creator-banner">
            ${banner ? `<img src="${esc(banner)}" alt="${esc(c.name)} banner" loading="lazy" />` : ""}
          </div>
          <div class="creator-card-body">
            <div class="creator-card-top">
              <span class="creator-avatar">
                ${banner ? `<img src="${esc(banner)}" alt="${esc(c.name)}" />` : esc(c.initials)}
              </span>
              <button class="${isFollowing ? "btn-secondary" : "btn-primary"} btn-sm" data-follow="${esc(c.id)}">
                ${isFollowing ? "Following ✓" : "Follow ($0.00)"}
              </button>
            </div>
            <h3>${esc(c.name)}</h3>
            <span class="creator-handle">${esc(c.handle)}</span>
            <p>${esc(c.bio)}</p>
            <div class="creator-stats-bar">
              <span><strong>${posts.length}</strong> CC0 posts</span>
              <span><strong>${esc(c.specialty)}</strong></span>
              <button class="link-btn" data-filter-creator-jump="${esc(c.id)}">View feed →</button>
            </div>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderSaved() {
    let ids = state.saved;
    let showUnhide = false;
    if (ui.savedTab === "liked") ids = state.likes;
    if (ui.savedTab === "hidden") { ids = state.hidden; showUnhide = true; }

    document.querySelectorAll("[data-saved-tab]").forEach(btn => {
      btn.classList.toggle("is-active", btn.getAttribute("data-saved-tab") === ui.savedTab);
    });

    const items = ids
      .map(id => PANS.find(p => p.id === id))
      .filter(Boolean)
      .map(pan => ({ pan, meta: scorePan(pan) }));

    const grid = document.getElementById("saved-grid");
    const empty = document.getElementById("saved-empty");
    if (!items.length) {
      grid.innerHTML = "";
      empty.hidden = false;
    } else {
      empty.hidden = true;
      grid.innerHTML = items.map(item => createPanCardHTML(item, { showUnhide })).join("");
    }
  }

  function renderCredits() {
    const srcSelect = document.getElementById("credits-source-filter");
    const sources = [...new Set(PANS.map(p => p.sourceName))].sort();
    if (srcSelect.options.length <= 1) {
      sources.forEach(s => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s.replace(/_/g, " ");
        srcSelect.appendChild(opt);
      });
    }
    const list = ui.creditsSource === "all" ? PANS : PANS.filter(p => p.sourceName === ui.creditsSource);
    document.getElementById("credits-count").textContent = list.length;
    const tbody = document.getElementById("credits-tbody");
    tbody.innerHTML = list.map(pan => `
      <tr>
        <td><img class="credits-thumb" src="${esc(pan.image)}" alt="${esc(pan.title)}" loading="lazy" /></td>
        <td>
          <strong>${esc(pan.title)}</strong>
          <div class="credits-orig">Original: ${esc(pan.originalTitle)}</div>
        </td>
        <td>${esc(pan.creator)}</td>
        <td><a class="pill-cc0" href="${esc(pan.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(pan.license)}</a></td>
        <td><a href="${esc(pan.sourcePageUrl)}" target="_blank" rel="noopener noreferrer">${esc(pan.sourceName.replace(/_/g, " "))} ↗</a></td>
        <td><button class="btn-secondary btn-sm" data-copy-pan="${esc(pan.id)}">Copy credit</button></td>
      </tr>
    `).join("");
  }

  function renderCurrent() {
    renderCategoryBar();
    updateBadges();
    if (ui.view === "home") renderHome();
    else if (ui.view === "explore") renderExplore();
    else if (ui.view === "creators") renderCreators();
    else if (ui.view === "saved") renderSaved();
    else if (ui.view === "credits") renderCredits();
  }

  // ---------------- Modals ----------------
  function openPanModal(id) {
    const pan = PANS.find(p => p.id === id);
    if (!pan) return;
    ui.activePanId = id;
    recordView(id);
    const meta = scorePan(pan);
    const creator = CREATOR_MAP[pan.creatorId] || { name: pan.creator, handle: "@onlypans", initials: "OP" };
    const isLiked = state.likes.includes(id);
    const isSaved = state.saved.includes(id);
    const isFollowing = state.followed.includes(pan.creatorId);
    const similar = PANS
      .filter(p => p.id !== id && !state.hidden.includes(p.id))
      .map(p => ({ p, sim: itemSimilarity(pan, p) }))
      .sort((a, b) => b.sim - a.sim)
      .slice(0, 4);

    const body = document.getElementById("pan-modal-body");
    body.innerHTML = `
      <div class="modal-grid">
        <div class="modal-photo-pane">
          <img src="${esc(pan.image)}" alt="${esc(pan.title)}" />
        </div>
        <div class="modal-info-pane">
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <span class="pill-blue">${meta.matchPct}% Match</span>
            <span class="pill-heat">${heatFlames(pan.heatLevel)} Heat ${pan.heatLevel}/5</span>
            <span class="pill-cc0">${esc(pan.license)}</span>
          </div>
          <h2 id="modal-title">${esc(pan.title)}</h2>
          <p class="modal-caption">${esc(pan.caption)}</p>
          <p style="margin:0; font-size:0.8rem; color:var(--brand); font-weight:700;">Why recommended: ${esc(meta.why)}</p>

          <div class="modal-creator-row">
            <span class="creator-avatar" style="width:38px;height:38px;">
              <img src="${esc(pan.image)}" alt="${esc(creator.name)}" />
            </span>
            <div>
              <strong style="display:block;font-size:0.88rem;">${esc(creator.name)}</strong>
              <span style="font-size:0.76rem;color:var(--text-muted);">${esc(creator.handle)} · $0.00/mo</span>
            </div>
            <button class="${isFollowing ? "btn-secondary" : "btn-primary"} btn-sm" data-follow-modal="${esc(pan.creatorId)}">
              ${isFollowing ? "Following ✓" : "Follow"}
            </button>
          </div>

          <div class="modal-actions-bar">
            <button class="${isLiked ? "btn-primary" : "btn-secondary"} btn-sm" data-modal-like="${esc(pan.id)}">
              ${isLiked ? "♥ Sizzled" : "♡ Sizzle / Like"}
            </button>
            <button class="${isSaved ? "btn-primary" : "btn-secondary"} btn-sm" data-modal-save="${esc(pan.id)}">
              ${isSaved ? "★ Saved" : "☆ Bookmark"}
            </button>
            <button class="btn-secondary btn-sm" id="btn-modal-tip">Tip $0.00</button>
            <button class="btn-ghost btn-sm" data-modal-hide="${esc(pan.id)}">Not interested</button>
          </div>

          <div class="specs-grid">
            <div class="spec-box"><small>Material</small><strong>${esc(pan.material)}</strong></div>
            <div class="spec-box"><small>Category</small><strong>${esc(CATEGORY_MAP[pan.category]?.label || pan.category)}</strong></div>
            <div class="spec-box"><small>Dishwasher Safe?</small><strong>${esc(pan.dishwasher)}</strong></div>
            <div class="spec-box"><small>Relationship Status</small><strong>${esc(pan.status)}</strong></div>
          </div>

          <div class="tag-row">
            ${(pan.tags || []).map(t => `<button class="tag-chip" data-tag-search="${esc(t)}">#${esc(t)}</button>`).join("")}
          </div>

          <div class="attribution-box">
            <strong>Verified CC0 / Public Domain Attribution</strong>
            <p>${esc(formatAttribution(pan))}</p>
            <div class="attribution-links">
              <button class="btn-secondary btn-sm" data-copy-pan="${esc(pan.id)}">Copy Credit</button>
              <a href="${esc(pan.sourcePageUrl)}" target="_blank" rel="noopener noreferrer">Source Page ↗</a>
              <a href="${esc(pan.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(pan.license)} Deed ↗</a>
            </div>
          </div>
        </div>
      </div>
      <div class="modal-similar">
        <h3>More Like This (Computed Live)</h3>
        <div class="similar-row">
          ${similar.map(({ p }) => `
            <button class="similar-mini" data-open-pan="${esc(p.id)}">
              <img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" />
              <span>${esc(p.title)}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `;
    const dlg = document.getElementById("pan-modal");
    if (!dlg.open) dlg.showModal();
  }

  function openQuiz() {
    ui.quizStep = 0;
    ui.quizDraft = state.quiz ? { ...state.quiz } : { heat: "high", material: "any", style: "sear" };
    renderQuizStep();
    document.getElementById("quiz-modal").showModal();
  }

  function renderQuizStep() {
    const steps = [
      {
        key: "heat",
        title: "Step 1 of 3 — How hot do you like it?",
        sub: "No judgment. Some of us live for slow butter melts; others crave jet-engine wok burners.",
        opts: [
          { val: "low", title: "Gentle Simmer (1–3)", desc: "Slow soups, sauces, Sunday comfort" },
          { val: "mid", title: "Balanced Everyday (2–4)", desc: "Eggs, sautéing, reliable weeknight heat" },
          { val: "high", title: "Searing & Wok Hei (4–5)", desc: "Hard crust, dramatic steam, smoke alarm optional" },
        ],
      },
      {
        key: "material",
        title: "Step 2 of 3 — Pick your cookware crush",
        sub: "We'll boost matching surfaces while still mixing in wildcards.",
        opts: [
          { val: "cast-iron", title: "Cast Iron / Heavy Metal", desc: "Lifetime commitment, weighs as much as a brick" },
          { val: "copper", title: "Copper / Bronze / Vintage", desc: "High-gloss heirloom drama" },
          { val: "stainless", title: "Bare Stainless Steel", desc: "Mirror finish, fond queen" },
          { val: "any", title: "Surprise Me (Open Pantry)", desc: "Let the algorithm play matchmaker" },
        ],
      },
      {
        key: "style",
        title: "Step 3 of 3 — What's tonight's move?",
        sub: "Choose a vibe to immediately re-rank your OnlyPans feed.",
        opts: [
          { val: "sear", title: "Sizzle & Sear", desc: "Skillets, steaks, crispy eggs" },
          { val: "simmer", title: "Deep Simmer & Braise", desc: "Dutch ovens, soups, saucy pans" },
          { val: "stirfry", title: "Fast Stir-Fry", desc: "High-flame woks & tossed noodles" },
          { val: "collect", title: "Museum Admiring", desc: "Antique relics & shiny showpieces" },
        ],
      },
    ];
    const s = steps[ui.quizStep];
    const cur = ui.quizDraft[s.key];
    const body = document.getElementById("quiz-modal-body");
    body.innerHTML = `
      <div class="modal-pad">
        <span class="pill-blue">Pan-mate Taste Quiz</span>
        <h2 id="quiz-title" style="margin:10px 0 6px;">${esc(s.title)}</h2>
        <p class="muted" style="margin:0;">${esc(s.sub)}</p>
        <div class="quiz-options">
          ${s.opts.map(o => `
            <button class="quiz-opt ${cur === o.val ? "is-picked" : ""}" data-quiz-val="${esc(o.val)}" data-quiz-key="${esc(s.key)}">
              <strong>${esc(o.title)}</strong>
              <span>${esc(o.desc)}</span>
            </button>
          `).join("")}
        </div>
        <div style="display:flex; justify-content:space-between; gap:10px; margin-top:16px;">
          <button class="btn-secondary" id="btn-quiz-prev" ${ui.quizStep === 0 ? "disabled" : ""}>← Back</button>
          <button class="btn-primary" id="btn-quiz-next">
            ${ui.quizStep === steps.length - 1 ? "Rank My Feed!" : "Next →"}
          </button>
        </div>
      </div>
    `;
  }

  function populateMaterials() {
    const sel = document.getElementById("material-filter");
    const mats = [...new Set(PANS.map(p => p.material))].sort();
    mats.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      sel.appendChild(opt);
    });
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    document.getElementById("theme-label").textContent = theme === "dark" ? "Bright Kitchen" : "Midnight Simmer";
  }

  // ---------------- Event Wiring ----------------
  document.addEventListener("click", (e) => {
    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      e.preventDefault();
      setView(navBtn.getAttribute("data-nav"));
      return;
    }

    const catBtn = e.target.closest("[data-cat]");
    if (catBtn) {
      ui.category = catBtn.getAttribute("data-cat");
      if (ui.category === "all") ui.creatorFilter = null;
      renderCurrent();
      return;
    }

    if (e.target.closest("[data-clear-creator]")) {
      ui.creatorFilter = null;
      renderCurrent();
      return;
    }

    const cFilter = e.target.closest("[data-filter-creator]");
    if (cFilter) {
      const cid = cFilter.getAttribute("data-filter-creator");
      ui.creatorFilter = ui.creatorFilter === cid ? null : cid;
      ui.category = "all";
      renderCurrent();
      return;
    }

    const cJump = e.target.closest("[data-filter-creator-jump]");
    if (cJump) {
      ui.creatorFilter = cJump.getAttribute("data-filter-creator-jump");
      ui.category = "all";
      setView("explore");
      return;
    }

    const followBtn = e.target.closest("[data-follow], [data-follow-modal]");
    if (followBtn) {
      const cid = followBtn.getAttribute("data-follow") || followBtn.getAttribute("data-follow-modal");
      const name = CREATOR_MAP[cid]?.handle || cid;
      const nowFollowing = toggleInArray("followed", cid, `Followed ${name} ($0.00/mo)! Boosting their pans.`, `Unfollowed ${name}.`);
      if (followBtn.hasAttribute("data-follow-modal") && ui.activePanId) {
        followBtn.textContent = nowFollowing ? "Following ✓" : "Follow";
        followBtn.className = `${nowFollowing ? "btn-secondary" : "btn-primary"} btn-sm`;
      }
      return;
    }

    const likeBtn = e.target.closest("[data-like], [data-modal-like]");
    if (likeBtn) {
      e.stopPropagation();
      const id = likeBtn.getAttribute("data-like") || likeBtn.getAttribute("data-modal-like");
      const on = toggleInArray("likes", id, "Sizzled! Feed recommendations updated.", "Removed from likes.");
      if (likeBtn.hasAttribute("data-modal-like")) openPanModal(id);
      return;
    }

    const saveBtn = e.target.closest("[data-save], [data-modal-save]");
    if (saveBtn) {
      e.stopPropagation();
      const id = saveBtn.getAttribute("data-save") || saveBtn.getAttribute("data-modal-save");
      toggleInArray("saved", id, "Saved to your private pan rack.", "Removed from saved.");
      if (saveBtn.hasAttribute("data-modal-save")) openPanModal(id);
      return;
    }

    const hideBtn = e.target.closest("[data-hide], [data-modal-hide]");
    if (hideBtn) {
      e.stopPropagation();
      const id = hideBtn.getAttribute("data-hide") || hideBtn.getAttribute("data-modal-hide");
      if (hideBtn.hasAttribute("data-modal-hide")) document.getElementById("pan-modal").close();
      hidePan(id);
      return;
    }

    const unhideBtn = e.target.closest("[data-unhide]");
    if (unhideBtn) {
      e.stopPropagation();
      unhidePan(unhideBtn.getAttribute("data-unhide"));
      return;
    }

    const copyBtn = e.target.closest("[data-copy-pan]");
    if (copyBtn) {
      const pan = PANS.find(p => p.id === copyBtn.getAttribute("data-copy-pan"));
      if (pan) copyText(`${formatAttribution(pan)} — ${pan.sourcePageUrl}`, "CC0 credit copied!");
      return;
    }

    const tagBtn = e.target.closest("[data-tag-search]");
    if (tagBtn) {
      ui.search = tagBtn.getAttribute("data-tag-search");
      document.getElementById("search-input").value = ui.search;
      document.getElementById("btn-clear-search").hidden = false;
      document.getElementById("pan-modal").close();
      setView("explore");
      return;
    }

    const openBtn = e.target.closest("[data-open-pan]");
    if (openBtn) {
      openPanModal(openBtn.getAttribute("data-open-pan"));
      return;
    }

    if (e.target.id === "btn-modal-tip") {
      toast(TIP_JOKES[Math.floor(Math.random() * TIP_JOKES.length)]);
      return;
    }

    const layoutBtn = e.target.closest("[data-layout]");
    if (layoutBtn) {
      state.layout = layoutBtn.getAttribute("data-layout");
      saveState();
      document.querySelectorAll("[data-layout]").forEach(b => b.classList.toggle("is-active", b === layoutBtn));
      renderCurrent();
      return;
    }

    const sTab = e.target.closest("[data-saved-tab]");
    if (sTab) {
      ui.savedTab = sTab.getAttribute("data-saved-tab");
      renderSaved();
      return;
    }

    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      document.getElementById(closeBtn.getAttribute("data-close")).close();
      return;
    }

    const qOpt = e.target.closest("[data-quiz-val]");
    if (qOpt) {
      ui.quizDraft[qOpt.getAttribute("data-quiz-key")] = qOpt.getAttribute("data-quiz-val");
      renderQuizStep();
      return;
    }

    if (e.target.id === "btn-quiz-prev") {
      if (ui.quizStep > 0) { ui.quizStep--; renderQuizStep(); }
      return;
    }

    if (e.target.id === "btn-quiz-next") {
      if (ui.quizStep < 2) {
        ui.quizStep++;
        renderQuizStep();
      } else {
        state.quiz = { ...ui.quizDraft };
        saveState();
        document.getElementById("quiz-modal").close();
        toast("Feed personalized to your exact cookware vibe!");
        setView("home");
      }
      return;
    }
  });

  // Top-level controls
  document.getElementById("btn-open-quiz").addEventListener("click", openQuiz);
  document.getElementById("btn-hero-quiz").addEventListener("click", openQuiz);
  document.getElementById("btn-mobile-quiz").addEventListener("click", openQuiz);

  document.getElementById("btn-roulette").addEventListener("click", () => {
    const visible = PANS.filter(p => !state.hidden.includes(p.id));
    const pick = visible[Math.floor(Math.random() * visible.length)];
    if (pick) openPanModal(pick.id);
  });

  document.getElementById("btn-reset-taste").addEventListener("click", () => {
    const theme = state.theme;
    const layout = state.layout;
    state = structuredClone(DEFAULT_STATE);
    state.theme = theme;
    state.layout = layout;
    saveState();
    ui.creatorFilter = null;
    ui.category = "all";
    renderCurrent();
    toast("Taste engine reset to cold start.");
  });

  document.getElementById("btn-theme-toggle").addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
    saveState();
  });

  const openRefs = () => document.getElementById("refs-modal").showModal();
  document.getElementById("btn-open-refs").addEventListener("click", openRefs);
  document.getElementById("btn-hero-refs").addEventListener("click", openRefs);
  document.getElementById("btn-footer-refs").addEventListener("click", openRefs);
  document.getElementById("btn-refs-to-credits").addEventListener("click", () => {
    document.getElementById("refs-modal").close();
    setView("credits");
  });

  // Search
  const searchInput = document.getElementById("search-input");
  const clearSearch = document.getElementById("btn-clear-search");
  searchInput.addEventListener("input", () => {
    ui.search = searchInput.value;
    clearSearch.hidden = !ui.search.length;
    renderCurrent();
  });
  document.getElementById("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    renderCurrent();
  });
  clearSearch.addEventListener("click", () => {
    searchInput.value = "";
    ui.search = "";
    clearSearch.hidden = true;
    renderCurrent();
  });

  // Filters & sorting
  document.getElementById("sort-select").addEventListener("change", (e) => {
    ui.sort = e.target.value;
    renderCurrent();
  });
  document.getElementById("material-filter").addEventListener("change", (e) => {
    ui.material = e.target.value;
    renderExplore();
  });
  document.getElementById("heat-filter").addEventListener("change", (e) => {
    ui.minHeat = Number(e.target.value) || 0;
    renderExplore();
  });
  document.getElementById("btn-clear-filters").addEventListener("click", () => {
    ui.category = "all"; ui.creatorFilter = null; ui.material = "all"; ui.minHeat = 0; ui.search = "";
    searchInput.value = ""; clearSearch.hidden = true;
    document.getElementById("material-filter").value = "all";
    document.getElementById("heat-filter").value = "0";
    renderCurrent();
  });
  document.getElementById("btn-reset-filters-empty").addEventListener("click", () => {
    document.getElementById("btn-clear-filters").click();
  });
  document.getElementById("credits-source-filter").addEventListener("change", (e) => {
    ui.creditsSource = e.target.value;
    renderCredits();
  });

  // Export credits
  document.getElementById("btn-copy-all-md").addEventListener("click", () => {
    const lines = [
      "| OnlyPans Title | Original Title | Creator | License | Source |",
      "|---|---|---|---|---|",
      ...PANS.map(p => `| ${p.title} | ${p.originalTitle} | ${p.creator} | [${p.license}](${p.licenseUrl}) | [${p.sourceName}](${p.sourcePageUrl}) |`)
    ];
    copyText(lines.join("\n"), "Copied full Markdown credits table!");
  });

  document.getElementById("btn-download-json").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(PANS, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "onlypans-cc0-credits.json";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Downloaded onlypans-cc0-credits.json");
  });

  // Click backdrop to close native dialog
  document.querySelectorAll("dialog.modal").forEach(dlg => {
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  // Boot
  applyTheme(state.theme);
  populateMaterials();
  document.querySelectorAll("[data-layout]").forEach(b => {
    b.classList.toggle("is-active", b.getAttribute("data-layout") === state.layout);
  });
  renderCurrent();
})();
