"""Stock search: Yahoo Finance's search plus a local list of IDX stocks.

Yahoo's search misses what people in Indonesia actually type: everyday names ("bca",
"bank bri"), brands ("indomie", "alfamart") and typos ("bank mandri"). This module finds
those in the local list and merges them with Yahoo's results.
"""

import difflib
import re
from concurrent.futures import ThreadPoolExecutor

import yfinance as yf

from _idx_stocks import IDX_STOCKS

SEARCH_TYPES = {"EQUITY", "ETF", "INDEX", "MUTUALFUND", "CURRENCY", "CRYPTOCURRENCY"}
MAX_RESULTS = 8
YAHOO_TIMEOUT = 3  # seconds; local results are returned without Yahoo's after this

# Words that say nothing about which company is meant.
STOP_WORDS = {"pt", "tbk", "persero", "saham", "stock", "stocks", "share", "shares", "the", "jk"}
# Words too common in company names to pick a stock on their own.
GENERIC_WORDS = {"bank", "indonesia", "indonesian", "international", "internasional", "group", "persada",
                 "nusantara", "jaya", "makmur", "sejahtera", "abadi", "mandiri", "energi", "energy",
                 "resources", "properti", "property", "investama", "tbk", "corp", "inc", "company"}

# Everyday names, brands and nicknames -> symbol, each checked against the IDX list
# (api/_idx_stocks.py). A hit is marked "alias", so pressing Enter opens that stock.
IDX_ALIASES = {
    "bca": "BBCA.JK",
    "bri": "BBRI.JK",
    "bni": "BBNI.JK",
    "mandiri": "BMRI.JK",
    "bsi": "BRIS.JK",
    "btn": "BBTN.JK",
    "cimb": "BNGA.JK",
    "jago": "ARTO.JK",
    "telkom": "TLKM.JK",
    "telkomsel": "TLKM.JK",
    "indosat": "ISAT.JK",
    "ooredoo": "ISAT.JK",
    "xl": "EXCL.JK",
    "smartfren": "EXCL.JK",
    "astra": "ASII.JK",
    "unilever": "UNVR.JK",
    "indofood": "INDF.JK",
    "indomie": "ICBP.JK",
    "alfamart": "AMRT.JK",
    "sampoerna": "HMSP.JK",
    "gudang garam": "GGRM.JK",
    "semen indonesia": "SMGR.JK",
    "antam": "ANTM.JK",
    "vale": "INCO.JK",
    "adaro": "AADI.JK",
    "alamtri": "ADRO.JK",
    "bukit asam": "PTBA.JK",
    "pgn": "PGAS.JK",
    "pertamina": "PGEO.JK",
    "gojek": "GOTO.JK",
    "tokopedia": "GOTO.JK",
    "goto": "GOTO.JK",
    "bukalapak": "BUKA.JK",
    "kalbe": "KLBF.JK",
    "sido muncul": "SIDO.JK",
    "mayora": "MYOR.JK",
    "chandra asri": "TPIA.JK",
    "merdeka": "MDKA.JK",
    "medco": "MEDC.JK",
    "united tractors": "UNTR.JK",
    "charoen": "CPIN.JK",
    "jasa marga": "JSMR.JK",
    "wika": "WIKA.JK",
    "garuda": "GIAA.JK",
    "ciputra": "CTRA.JK",
    "bsd": "BSDE.JK",
    "pakuwon": "PWON.JK",
    "emtek": "EMTK.JK",
    "ihsg": "^JKSE",
    "jci": "^JKSE",
    "idx composite": "^JKSE",
    "lq45": "^JKLQ45",
}
INDEX_NAMES = {"^JKSE": "IDX Composite (IHSG)", "^JKLQ45": "IDX LQ45"}

# Big global names, for spelling help when Yahoo finds nothing ("nvdia", "aple").
GLOBAL_NAMES = {
    "apple": ("AAPL", "Apple Inc."),
    "microsoft": ("MSFT", "Microsoft Corporation"),
    "nvidia": ("NVDA", "NVIDIA Corporation"),
    "alphabet": ("GOOGL", "Alphabet Inc."),
    "google": ("GOOGL", "Alphabet Inc."),
    "amazon": ("AMZN", "Amazon.com, Inc."),
    "meta": ("META", "Meta Platforms, Inc."),
    "facebook": ("META", "Meta Platforms, Inc."),
    "tesla": ("TSLA", "Tesla, Inc."),
    "netflix": ("NFLX", "Netflix, Inc."),
    "broadcom": ("AVGO", "Broadcom Inc."),
    "berkshire": ("BRK-B", "Berkshire Hathaway Inc."),
    "bitcoin": ("BTC-USD", "Bitcoin USD"),
    "ethereum": ("ETH-USD", "Ethereum USD"),
}
GLOBAL_EXCHANGE = {"BTC-USD": ("CCC", "CRYPTOCURRENCY"), "ETH-USD": ("CCC", "CRYPTOCURRENCY")}

# Regional or cross-listed copies Yahoo also returns (Frankfurt, Munich, Stuttgart,
# Düsseldorf, Berlin, Hamburg, Hanover, Buenos Aires and São Paulo depositary receipts…).
SIDE_LISTINGS = {"F", "MU", "SG", "DU", "BE", "HM", "HA", "BA", "SA", "MX", "VI"}


def _words(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP_WORDS]


# Per IDX stock: (symbol, display name, the words of its names).
_STOCKS = [
    (f"{code}.JK", name, set(_words(f"{name} {short}")) - STOP_WORDS)
    for code, name, short in IDX_STOCKS
]
_BY_SYMBOL = {s[0]: s for s in _STOCKS}
_NAME_WORDS = sorted({w for _, _, words in _STOCKS for w in words if len(w) >= 3})
_ALIAS_WORDS = sorted(k for k in IDX_ALIASES if " " not in k)
_pool = ThreadPoolExecutor(max_workers=4)


def _item(symbol: str, name: str, exchange: str = "Jakarta", kind: str = "EQUITY", **flags) -> dict:
    return {"symbol": symbol, "name": name, "exchange": exchange, "type": kind, **flags}


def _idx_item(symbol: str, **flags) -> dict:
    if symbol in INDEX_NAMES:
        return _item(symbol, INDEX_NAMES[symbol], "Jakarta", "INDEX", **flags)
    return _item(symbol, _BY_SYMBOL[symbol][1], **flags)


def _close(word: str, choices: list[str]) -> str | None:
    """The spelling of `word` in `choices`, allowing a small typo (4+ letters only)."""
    if len(word) < 4:
        return None
    # People rarely get the first letter wrong; requiring it keeps "nvdia" from becoming "india".
    same_start = [c for c in choices if c[0] == word[0]]
    found = difflib.get_close_matches(word, same_start, n=1, cutoff=0.8)
    return found[0] if found else None


def _yahoo(query: str) -> list[dict]:
    quotes = yf.Search(query, max_results=10, news_count=0).quotes
    return [
        _item(
            r["symbol"],
            r.get("shortname") or r.get("longname") or r["symbol"],
            r.get("exchDisp") or r.get("exchange") or "",
            r.get("quoteType"),
        )
        for r in quotes
        if r.get("symbol") and r.get("quoteType") in SEARCH_TYPES
    ]


def _local(words: list[str]) -> tuple[list[dict], list[dict]]:
    """(sure matches, likely matches) from the IDX list, aliases and global names."""
    sure, likely = [], []
    phrase = " ".join(words)

    # 1. Everyday names: the whole phrase, a two-word name inside it, or one of its words.
    pairs = [" ".join(words[i:i + 2]) for i in range(len(words) - 1)]
    for key in [phrase, *pairs, *words]:
        if key in IDX_ALIASES:
            sure.append(_idx_item(IDX_ALIASES[key], alias=True))
            break
    else:
        for w in words:
            fixed = _close(w, _ALIAS_WORDS) if w not in GENERIC_WORDS else None
            if fixed:
                likely.append(_idx_item(IDX_ALIASES[fixed]))
                break

    # 2. A stock code: "bbca" exactly, or the start of one ("bbc").
    if len(words) == 1 and 2 <= len(words[0]) <= 4:
        code = words[0].upper()
        for symbol, _, _ in _STOCKS:
            if symbol[:-3] == code:
                sure.append(_idx_item(symbol, alias=True))
            elif len(code) >= 3 and symbol.startswith(code):
                likely.append(_idx_item(symbol))

    # 3. Company names: every word of the query is (the start of) a word of the name, in
    #    any order; with a typo allowed in words of 4+ letters. Biggest companies first.
    fixed_words = []
    for w in words:
        if any(n.startswith(w) for n in _NAME_WORDS) or len(w) < 3:
            fixed_words.append(w)
        else:
            fixed_words.append(_close(w, _NAME_WORDS) or w)
    if fixed_words and not all(w in GENERIC_WORDS for w in fixed_words):
        for symbol, _, name_words in _STOCKS:
            if all(any(n.startswith(w) for n in name_words) for w in fixed_words):
                likely.append(_idx_item(symbol))

    # 4. Big global names, spelled exactly or nearly.
    for w in words:
        key = w if w in GLOBAL_NAMES else _close(w, list(GLOBAL_NAMES))
        if key:
            symbol, name = GLOBAL_NAMES[key]
            exchange, kind = GLOBAL_EXCHANGE.get(symbol, ("NASDAQ" if symbol != "BRK-B" else "NYSE", "EQUITY"))
            likely.append(_item(symbol, name, exchange, kind))
            break
    return sure, likely


def _yahoo_rank(item: dict, query: str) -> int:
    """Lower is better: exact symbol, IDX, main listings, OTC, side listings."""
    symbol = item["symbol"].upper()
    if symbol == query or symbol.split(".")[0] == query and symbol.endswith(".JK"):
        return 0
    if symbol.endswith(".JK"):
        return 1
    suffix = symbol.rsplit(".", 1)[1] if "." in symbol else ""
    if suffix in SIDE_LISTINGS:
        return 4
    if "OTC" in item["exchange"].upper() or item["exchange"] == "PNK":
        return 3
    return 2


def search(q: str) -> list[dict]:
    words = _words(q)
    query = q.strip().upper()
    future = _pool.submit(_yahoo, q)
    sure, likely = _local(words) if words else ([], [])
    try:
        yahoo = future.result(timeout=YAHOO_TIMEOUT)
    except Exception:  # a slow or failing Yahoo must not hide local matches
        yahoo = []
    yahoo.sort(key=lambda it: _yahoo_rank(it, query))
    exact = [it for it in yahoo if _yahoo_rank(it, query) == 0]
    main = [it for it in yahoo if _yahoo_rank(it, query) in (1, 2)]
    rest = [it for it in yahoo if _yahoo_rank(it, query) > 2]

    # Yahoo's own name and exchange win over the local copy of the same symbol.
    from_yahoo = {it["symbol"]: it for it in yahoo}
    results, seen = [], set()
    for item in [*sure, *exact, *likely[:5], *main, *likely[5:], *rest]:
        if item["symbol"] not in seen:
            seen.add(item["symbol"])
            flags = {"alias": True} if item.get("alias") else {}
            results.append({**from_yahoo.get(item["symbol"], item), **flags})
    return results[:MAX_RESULTS]
