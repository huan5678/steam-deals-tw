"use strict";

const LOW_LABEL = {
  new_low: "新史低",
  matches_low: "平史低",
  above_low: "高於史低",
  unknown: "史低未知",
};

const state = { games: [], rank: "savings", filters: { low: "", discount: 0, rating: 0, price: 0, rate: 0 }, group: 90, page: 1 };

const $ = (sel) => document.querySelector(sel);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const discountOf = (g) =>
  g.priceTwd?.discountPercent ?? Math.round(g.savingsPercent);
const priceOf = (g) => g.priceTwd?.final ?? g.salePriceUsd * 32;
const storeUrl = (g) => `https://store.steampowered.com/app/${g.appId}/`;
const imageOf = (g) =>
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.appId}/header.jpg`;

function priceHtml(g) {
  if (g.priceTwd) {
    const final = g.priceTwd.final === 0 ? "免費" : `NT$ ${g.priceTwd.final.toLocaleString()}`;
    return `<span class="price">${final}</span>
      <span class="was">NT$ ${g.priceTwd.initial.toLocaleString()}</span>`;
  }
  return `<span class="price">US$ ${g.salePriceUsd.toFixed(2)}</span>
    <span class="was">US$ ${g.normalPriceUsd.toFixed(2)}</span>`;
}

function lowHtml(g) {
  const label = LOW_LABEL[g.lowStatus] || LOW_LABEL.unknown;
  let extra = "";
  if (g.lowStatus === "above_low" && g.aboveLowPercent != null) {
    extra = `（距史低 +${g.aboveLowPercent}%）`;
  }
  const hist =
    g.historyLowUsd != null
      ? `史低 US$ ${g.historyLowUsd.toFixed(2)}`
      : "無史低紀錄";
  return `<span class="badge low-${g.lowStatus}">${label}</span>
    <span class="hist">${hist}${extra}</span>`;
}

function cardHtml(g) {
  return `<article class="card">
    <a class="thumb" href="${storeUrl(g)}" target="_blank" rel="noopener">
      <img src="${imageOf(g)}" alt="${esc(g.title)} 遊戲圖" loading="lazy"
>
      <span class="off">-${discountOf(g)}%</span>
    </a>
    <div class="card-body">
      <h3><a href="${storeUrl(g)}" target="_blank" rel="noopener">${esc(g.title)}</a></h3>
      <p class="low-line">${lowHtml(g)}</p>
      <p class="price-line">${priceHtml(g)}</p>
      <p class="stats">
        <span title="Steam 好評率">★ ${g.steamRatingPercent}%
          <small>(${g.steamRatingCount.toLocaleString()} 則)</small></span>
        <span title="CheapShark Deal Rate（0–10）">Rate ${g.dealRating.toFixed(1)}</span>
      </p>
      <a class="store-btn" href="${storeUrl(g)}" target="_blank" rel="noopener">
        前往 Steam 商店 ↗</a>
    </div>
  </article>`;
}

function renderRecommended() {
  const picks = state.games
    .filter(
      (g) =>
        (g.lowStatus === "new_low" || g.lowStatus === "matches_low") &&
        g.steamRatingPercent >= 80 &&
        g.steamRatingCount >= 500
    )
    .sort((a, b) => discountOf(b) - discountOf(a) || b.dealRating - a.dealRating)
    .slice(0, 6);
  $("#recommended").innerHTML =
    picks.map(cardHtml).join("") || "<p>目前沒有符合條件的推薦。</p>";
}

const RANKERS = {
  savings: {
    sort: (a, b) => discountOf(b) - discountOf(a) || b.dealRating - a.dealRating,
    value: (g) => `-${discountOf(g)}%`,
  },
  dealRating: {
    sort: (a, b) => b.dealRating - a.dealRating || discountOf(b) - discountOf(a),
    value: (g) => `Rate ${g.dealRating.toFixed(1)}`,
  },
  rating: {
    filter: (g) => g.steamRatingCount >= 1000,
    sort: (a, b) =>
      b.steamRatingPercent - a.steamRatingPercent ||
      b.steamRatingCount - a.steamRatingCount,
    value: (g) => `★ ${g.steamRatingPercent}%`,
  },
};

function renderRanking() {
  const ranker = RANKERS[state.rank];
  const rows = state.games
    .filter(ranker.filter || (() => true))
    .sort(ranker.sort)
    .slice(0, 10);
  $("#ranking").innerHTML = rows
    .map(
      (g, i) => `<li>
        <span class="rank-no">${i + 1}</span>
        <a class="rank-thumb" href="${storeUrl(g)}" target="_blank" rel="noopener">
          <img src="${imageOf(g)}" alt="" loading="lazy"></a>
        <span class="rank-main">
          <a class="rank-title" href="${storeUrl(g)}" target="_blank" rel="noopener">${esc(g.title)}</a>
          <span class="rank-row">${lowHtml(g)}<span class="off-pill">-${discountOf(g)}%</span></span>
          <span class="rank-row">${priceHtml(g)}</span>
          <small>★ ${g.steamRatingPercent}%（${g.steamRatingCount.toLocaleString()} 則）· Rate ${g.dealRating.toFixed(1)}</small>
        </span>
        <strong class="rank-value">${ranker.value(g)}</strong>
      </li>`
    )
    .join("");
}

function rowHtml(g) {
  return `<article class="row-item">
    <a href="${storeUrl(g)}" target="_blank" rel="noopener">
      <img src="${imageOf(g)}" alt="" loading="lazy"></a>
    <div class="row-mid">
      <a class="row-title" href="${storeUrl(g)}" target="_blank" rel="noopener">${esc(g.title)}</a>
      <div class="row-meta">${lowHtml(g)} · ★ ${g.steamRatingPercent}% · Rate ${g.dealRating.toFixed(1)}</div>
    </div>
    <div class="row-right">
      <span class="off-pill">-${discountOf(g)}%</span>
      <span class="row-price">${priceHtml(g)}</span>
    </div>
  </article>`;
}

const GROUPS = [
  { key: 90, test: (g) => discountOf(g) >= 90 },
  { key: 75, test: (g) => discountOf(g) >= 75 && discountOf(g) < 90 },
  { key: 50, test: (g) => discountOf(g) >= 50 && discountOf(g) < 75 },
  { key: 0, test: (g) => discountOf(g) < 50 },
];

function pageSize() {
  const el = $("#games");
  const top = el.getBoundingClientRect().top;
  const avail = window.innerHeight - top - 150; // pager + breathing room
  return Math.max(4, Math.min(20, Math.floor((avail + 6) / 58)));
}

function renderAll() {
  const query = $("#search").value.trim().toLowerCase();
  const sort = $("#sort").value;
  const f = state.filters;
  let rows = state.games.filter(
    (g) =>
      (!query || g.title.toLowerCase().includes(query)) &&
      (!f.low || g.lowStatus === f.low) &&
      discountOf(g) >= f.discount &&
      g.steamRatingPercent >= f.rating &&
      (!f.price || priceOf(g) <= f.price) &&
      g.dealRating >= f.rate
  );
  const sorters = {
    savings: RANKERS.savings.sort,
    dealRating: RANKERS.dealRating.sort,
    rating: RANKERS.rating.sort,
    priceAsc: (a, b) => priceOf(a) - priceOf(b),
    priceDesc: (a, b) => priceOf(b) - priceOf(a),
  };
  rows = rows.sort(sorters[sort]);
  for (const grp of GROUPS) {
    const el = document.querySelector(`[data-group-count="${grp.key}"]`);
    if (el) el.textContent = `(${rows.filter(grp.test).length})`;
  }
  const group = GROUPS.find((g) => g.key === state.group) || GROUPS[0];
  const inGroup = rows.filter(group.test);
  const size = pageSize();
  const pages = Math.max(1, Math.ceil(inGroup.length / size));
  state.page = Math.min(state.page, pages);
  const pageRows = inGroup.slice((state.page - 1) * size, state.page * size);
  $("#count").textContent =
    `符合 ${rows.length} 款 · 本組 ${inGroup.length} 款 · 第 ${state.page} / ${pages} 頁`;
  $("#games").innerHTML =
    pageRows.map(rowHtml).join("") || "<p>這一組沒有符合條件的遊戲，換一組或清除篩選看看。</p>";
  $("#pager").innerHTML = pages > 1
    ? `<button data-pager="prev" ${state.page === 1 ? "disabled" : ""}>‹ 上一頁</button>
       <span>${state.page} / ${pages}</span>
       <button data-pager="next" ${state.page === pages ? "disabled" : ""}>下一頁 ›</button>`
    : "";
  document.querySelectorAll("[data-pager]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.page += btn.dataset.pager === "next" ? 1 : -1;
      renderAll();
    }));
}

async function init() {
  try {
    const res = await fetch("data/deals.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.games = data.games;
    const when = new Date(data.updatedAt).toLocaleString("zh-TW", {
      timeZone: "Asia/Taipei", month: "numeric", day: "numeric",
      hour: "numeric", minute: "2-digit",
    });
    const newLow = data.games.filter((g) => g.lowStatus === "new_low").length;
    const matchLow = data.games.filter(
      (g) => g.lowStatus === "matches_low"
    ).length;
    const free = data.games.filter((g) => discountOf(g) >= 100).length;
    $("#meta").textContent =
      `${when} 更新 · ${data.count} 款 · 新史低 ${newLow} · 平史低 ${matchLow}` +
      (free ? ` · 免費 ${free}` : "");
    renderRecommended();
    renderRanking();
    renderAll();
  } catch (err) {
    $("#meta").textContent = "資料載入失敗，請稍後重新整理。";
    console.error(err);
  }
}

document.querySelectorAll("[data-rank]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.rank = btn.dataset.rank;
    document
      .querySelectorAll("[data-rank]")
      .forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
    renderRanking();
  });
});
["search", "sort"].forEach((id) =>
  document.getElementById(id).addEventListener("input", () => { state.page = 1; renderAll(); })
);

init();

/* Page tabs: one section at a time, deep-linkable via #hash. */
function showPage(page) {
  const valid = ["recommended", "ranking", "all"];
  if (!valid.includes(page)) page = "recommended";
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== page;
  });
  document.querySelectorAll("[data-page]").forEach((btn) => {
    btn.setAttribute("aria-selected", String(btn.dataset.page === page));
  });
  if (page === "all" && state.games.length) renderAll();
}
document.querySelectorAll("[data-page]").forEach((btn) => {
  btn.addEventListener("click", () => {
    history.replaceState(null, "", `#${btn.dataset.page}`);
    showPage(btn.dataset.page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});
showPage(location.hash.replace("#", ""));

document.querySelectorAll(".chip[data-filter]").forEach((chip) => {
  chip.addEventListener("click", () => {
    const key = chip.dataset.filter;
    state.filters[key] = key === "low" ? chip.dataset.value : Number(chip.dataset.value);
    document.querySelectorAll(`.chip[data-filter="${key}"]`).forEach((c) =>
      c.setAttribute("aria-pressed", String(c === chip)));
    state.page = 1;
    renderAll();
  });
});
$("#filter-clear").addEventListener("click", () => {
  state.filters = { low: "", discount: 0, rating: 0, price: 0, rate: 0 };
  $("#search").value = "";
  document.querySelectorAll(".chip[data-filter]").forEach((c) =>
    c.setAttribute("aria-pressed", String(c.dataset.value === "" || c.dataset.value === "0")));
  renderAll();
});

document.querySelectorAll("[data-group]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.group = Number(btn.dataset.group);
    state.page = 1;
    document.querySelectorAll("[data-group]").forEach((b) =>
      b.setAttribute("aria-selected", String(b === btn)));
    renderAll();
  });
});
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!document.querySelector('[data-panel="all"]').hidden) renderAll();
  }, 200);
});
