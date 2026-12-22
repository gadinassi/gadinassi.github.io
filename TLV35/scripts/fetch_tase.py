"""Fetch monthly TA-35 options from the TASE Data Hub API into TLV35/data/options.json.

Environment:
  TASE_API_KEY      API key from the TASE developers portal (required).
  TASE_OPTIONS_URL  Full request URL of the derivatives endpoint (required).
                    May contain {date}, {year}, {month}, {day} placeholders.
  TASE_KEY_HEADER   Name of the API key header (default: apikey).
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

OUTPUT = Path(__file__).resolve().parent.parent / "data" / "options.json"

# T35-C003700M612: C/P, strike, series letter (M = monthly), year digit, month
SYMBOL = re.compile(r"^T35-([CP])(\d{3,6})M(\d)(\d{2})$")

# Candidate field names, compared case-insensitively and ignoring "_" and spaces.
FIELDS = {
    "symbol": ["derivativename", "derivativesymbol", "symbol", "name", "securityname"],
    "strike": ["strikeprice", "exerciseprice", "strike"],
    "expiry": ["exercisedate", "expirationdate", "expirydate"],
    "last": ["lastprice", "lastrate", "closingprice", "closeprice", "closingrate"],
    "bid": ["bidprice", "bidrate", "bid"],
    "ask": ["askprice", "askrate", "ask"],
    "volume": ["volume", "tradedvolume", "turnovervolume", "overallturnoverunits"],
    "openInterest": ["openinterest", "openpositions"],
    "delta": ["delta"],
    "indexValue": ["underlyingprice", "underlyingassetprice", "underlyingvalue", "baseassetrate"],
}


def normalize_key(key):
    return re.sub(r"[_\s]", "", str(key)).lower()


def pick(record, field):
    keys = {normalize_key(k): v for k, v in record.items()}
    for candidate in FIELDS[field]:
        value = keys.get(candidate)
        if value not in (None, ""):
            return value
    return None


def to_number(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(str(value).replace(",", ""))
    except ValueError:
        return None


def to_date(value):
    text = str(value or "").strip()
    for pattern, fmt in ((r"^\d{4}-\d{2}-\d{2}", "%Y-%m-%d"), (r"^\d{2}/\d{2}/\d{4}", "%d/%m/%Y")):
        match = re.match(pattern, text)
        if match:
            try:
                return datetime.strptime(match.group(0), fmt).date().isoformat()
            except ValueError:
                return None
    return None


def iter_records(node):
    """Yield every dict found anywhere in the response."""
    if isinstance(node, dict):
        yield node
        for value in node.values():
            yield from iter_records(value)
    elif isinstance(node, list):
        for item in node:
            yield from iter_records(item)


def parse_options(payload, today=None):
    """Return (monthly options, index value or None)."""
    today = today or date.today()
    options, index_value = {}, None
    for record in iter_records(payload):
        symbol = str(pick(record, "symbol") or "").strip().upper()
        match = SYMBOL.match(symbol)
        if not match:
            continue
        kind, strike_text, year_digit, month = match.groups()
        year = today.year - today.year % 10 + int(year_digit)
        if year < today.year - 5:
            year += 10
        strike = to_number(pick(record, "strike")) or float(strike_text)
        # The deep in-the-money series with strike 1 is a synthetic instrument, not a chain strike.
        if strike <= 1 or not 1 <= int(month) <= 12:
            continue
        option = {
            "symbol": symbol,
            "type": "call" if kind == "C" else "put",
            "strike": strike,
            "month": f"{year}-{month}",
            "expiry": to_date(pick(record, "expiry")),
        }
        for field in ("last", "bid", "ask", "volume", "openInterest", "delta"):
            option[field] = to_number(pick(record, field))
        options[symbol] = option  # last record wins
        index_value = to_number(pick(record, "indexValue")) or index_value
    ordered = sorted(options.values(), key=lambda o: (o["month"], o["strike"], o["type"]))
    return ordered, index_value


def request_json(url, key, header):
    request = urllib.request.Request(
        url,
        headers={header: key, "accept": "application/json", "accept-language": "he-IL", "User-Agent": "TLV35/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        body = response.read().decode("utf-8-sig").strip()
    return json.loads(body) if body else {}


def main():
    key = os.environ.get("TASE_API_KEY", "").strip()
    template = os.environ.get("TASE_OPTIONS_URL", "").strip()
    header = os.environ.get("TASE_KEY_HEADER", "").strip() or "apikey"
    if not key or not template:
        print("TASE_API_KEY / TASE_OPTIONS_URL are not set - nothing to do.")
        return 0
    if not template.startswith("https://"):
        print("TASE_OPTIONS_URL must start with https://", file=sys.stderr)
        return 1

    today = datetime.now(ZoneInfo("Asia/Jerusalem")).date()
    dated = any(p in template for p in ("{date}", "{year}", "{month}", "{day}"))
    payload, options, index_value, trade_date = None, [], None, None
    for back in range(8 if dated else 1):
        day = today - timedelta(days=back)
        url = (template.replace("{date}", day.isoformat()).replace("{year}", str(day.year))
               .replace("{month}", f"{day.month:02d}").replace("{day}", f"{day.day:02d}"))
        try:
            payload = request_json(url, key, header)
        except urllib.error.HTTPError as error:
            if dated and error.code == 404:
                continue
            print(f"TASE API returned HTTP {error.code}: {error.read()[:300]!r}", file=sys.stderr)
            return 1
        options, index_value = parse_options(payload, today)
        if options:
            trade_date = day.isoformat() if dated else None
            break

    if not options:
        keys = sorted({k for record in iter_records(payload) for k in record})
        print("No monthly TA-35 options found in the response. Existing data was kept.", file=sys.stderr)
        print(f"Field names in the response: {keys}", file=sys.stderr)
        return 1

    result = {"tradeDate": trade_date, "indexValue": index_value, "options": options}
    if OUTPUT.exists():
        previous = json.loads(OUTPUT.read_text(encoding="utf-8"))
        previous.pop("fetchedAt", None)
        if previous == result:
            print("No change.")
            return 0
    result = {"fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), **result}
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Saved {len(options)} monthly options.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
