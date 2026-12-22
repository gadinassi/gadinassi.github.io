import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from fetch_tase import parse_options  # noqa: E402

PAYLOAD = {"result": [
    {"derivativeName": "T35-C004200M701", "strikePrice": "4,200", "exerciseDate": "2027-01-29T00:00:00",
     "closingPrice": 5100, "delta": 61},
    {"derivativeName": "T35-P004200M701", "strikePrice": 4200, "exerciseDate": "29/01/2027", "closingPrice": 2900},
    {"derivativeName": "T35-C004200A701", "strikePrice": 4200},  # weekly
    {"derivativeName": "T35-C000001M701", "strikePrice": 1},     # synthetic
    {"derivativeName": "TL1-FM701", "strikePrice": 0},           # future
]}


class ParseOptionsTest(unittest.TestCase):
    def test_keeps_only_monthly_ta35_options(self):
        options, _ = parse_options(PAYLOAD, date(2026, 12, 22))
        self.assertEqual([o["symbol"] for o in options], ["T35-C004200M701", "T35-P004200M701"])

    def test_normalizes_values(self):
        call, put = parse_options(PAYLOAD, date(2026, 12, 22))[0]
        self.assertEqual((call["month"], call["strike"], call["last"]), ("2027-01", 4200.0, 5100.0))
        self.assertEqual(call["expiry"], "2027-01-29")
        self.assertEqual(put["expiry"], "2027-01-29")
        self.assertIsNone(put["bid"])


if __name__ == "__main__":
    unittest.main()
