#!/usr/bin/env python3
"""Fetch current Steam deals and write data/deals.json.

Sources:
- CheapShark API: Steam-store deals, discount %, Steam rating, deal rating,
  and cheapest-price-ever (USD, across stores tracked by CheapShark).
- Steam store API (cc=tw): TWD price for display.

Historical-low status is judged in USD against CheapShark's
cheapestPriceEver: below it = new historical low, equal = matches
historical low, above = distance from historical low is reported.
"""
import json
import time
from concurrent.futures import ThreadPoolExecutor
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "deals.json"
HEADERS = {
    "User-Agent": "SteamDealsTW/1.0 (personal open-source project)",
    "Accept": "application/json",
}

# (sortBy, pages) — cover deepest discounts, best deal ratings, best reviewed.
QUERIES = [("Savings", 4), ("Deal Rating", 2), ("Metacritic", 2)]
PAGE_SIZE = 60
MIN_SAVINGS = 20.0
MIN_RATING_COUNT = 200
MAX_GAMES = 180


def get_json(url, retries=3):
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.load(resp)
        except Exception as exc:  # noqa: BLE001 - retry any transient failure
            last = exc
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"GET failed: {url}: {last}")


def fetch_deals():
    by_app = {}
    for sort_by, pages in QUERIES:
        for page in range(pages):
            params = urllib.parse.urlencode(
                {
                    "storeID": 1,  # Steam
                    "pageSize": PAGE_SIZE,
                    "pageNumber": page,
                    "sortBy": sort_by,
                    "onSale": 1,
                }
            )
            rows = get_json(f"https://www.cheapshark.com/api/1.0/deals?{params}")
            print(f"{sort_by} p{page}: {len(rows)} rows")
            for row in rows:
                app_id = row.get("steamAppID")
                if not app_id:
                    continue
                savings = float(row.get("savings") or 0)
                rating_count = int(row.get("steamRatingCount") or 0)
                if savings < MIN_SAVINGS or rating_count < MIN_RATING_COUNT:
                    continue
                by_app.setdefault(app_id, row)
            time.sleep(1)
    return list(by_app.values())


def fetch_history(game_ids):
    history = {}
    for i in range(0, len(game_ids), 25):
        chunk = game_ids[i : i + 25]
        data = get_json(
            "https://www.cheapshark.com/api/1.0/games?ids=" + ",".join(chunk)
        )
        for game_id, info in data.items():
            cheapest = info.get("cheapestPriceEver") or {}
            if cheapest.get("price") is not None:
                history[game_id] = {
                    "price": float(cheapest["price"]),
                    "date": cheapest.get("date"),
                }
        time.sleep(1)
    return history


def fetch_twd_price(app_id):
    try:
        data = get_json(
            "https://store.steampowered.com/api/appdetails?"
            + urllib.parse.urlencode(
                {"appids": app_id, "cc": "tw", "l": "tchinese",
                 "filters": "price_overview"}
            ),
            retries=2,
        )
        entry = (data.get(str(app_id)) or {}).get("data")
        overview = entry.get("price_overview") if isinstance(entry, dict) else None
        if overview:
            return {
                "currency": overview["currency"],
                "initial": overview["initial"] / 100,
                "final": overview["final"] / 100,
                "discountPercent": overview["discount_percent"],
            }
    except Exception as exc:  # noqa: BLE001 - TWD price is best-effort
        print(f"TWD price failed for {app_id}: {exc}")
    return None


def low_status(sale_price, history_price):
    if history_price is None:
        return "unknown", None
    if sale_price < history_price - 0.005:
        return "new_low", 0.0
    if abs(sale_price - history_price) <= 0.005:
        return "matches_low", 0.0
    if history_price <= 0:  # was free once; percentage is undefined
        return "above_low", None
    return "above_low", round((sale_price / history_price - 1) * 100, 1)


def main():
    deals = fetch_deals()
    # Keep a balanced set: deepest discounts first, cap the total.
    deals.sort(key=lambda r: float(r["savings"]), reverse=True)
    deals = deals[:MAX_GAMES]
    history = fetch_history([r["gameID"] for r in deals])

    with ThreadPoolExecutor(max_workers=8) as pool:
        twd_prices = list(pool.map(lambda r: fetch_twd_price(r["steamAppID"]), deals))

    games = []
    for row, twd_price in zip(deals, twd_prices):
        app_id = row["steamAppID"]
        sale = float(row["salePrice"])
        hist = history.get(row["gameID"], {})
        status, above_pct = low_status(sale, hist.get("price"))
        games.append(
            {
                "appId": int(app_id),
                "title": row["title"],
                "image": (
                    "https://shared.akamai.steamstatic.com/store_item_assets/"
                    f"steam/apps/{app_id}/header.jpg"
                ),
                "thumb": row.get("thumb"),
                "storeUrl": f"https://store.steampowered.com/app/{app_id}/",
                "salePriceUsd": sale,
                "normalPriceUsd": float(row["normalPrice"]),
                "savingsPercent": round(float(row["savings"]), 1),
                "dealRating": float(row.get("dealRating") or 0),
                "steamRatingPercent": int(row.get("steamRatingPercent") or 0),
                "steamRatingCount": int(row.get("steamRatingCount") or 0),
                "steamRatingText": row.get("steamRatingText"),
                "metacriticScore": int(row.get("metacriticScore") or 0),
                "historyLowUsd": hist.get("price"),
                "historyLowDate": hist.get("date"),
                "lowStatus": status,
                "aboveLowPercent": above_pct,
                "priceTwd": twd_price,
            }
        )

    payload = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "CheapShark (Steam deals, USD history) + Steam TW prices",
        "count": len(games),
        "games": games,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), "utf-8")
    print(f"Wrote {len(games)} games to {OUT}")


if __name__ == "__main__":
    main()
