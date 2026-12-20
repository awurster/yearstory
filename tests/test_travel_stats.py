import copy
import json
import math
import unittest
from pathlib import Path

from tools.travel_stats import calculate, great_circle_km, KM_PER_MILE

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = json.loads((ROOT / "examples/fictional/travel.json").read_text())


class AnnualStatsTests(unittest.TestCase):
    def setUp(self):
        self.data = copy.deepcopy(FIXTURE)

    def test_excludes_planned_transit_residence_and_deduplicates_places(self):
        result = calculate(self.data, "traveler")
        self.assertEqual(result["country_codes"], ["BE", "PT"])
        self.assertEqual(result["cities_visited"], 2)
        self.assertEqual(result["explicit_trips"], 2)
        self.assertEqual(result["excluded_visits"], {"transit": 1, "residence": 1, "home": 0, "unconfirmed": 1})

    def test_separates_measured_estimated_unknown(self):
        result = calculate(self.data, "traveler")
        self.assertEqual(result["measured_km"], 307)
        self.assertEqual(result["estimated_legs"], 2)
        self.assertEqual(result["unknown_leg_ids"], ["l4"])
        self.assertAlmostEqual(result["covered_total_mi"], result["covered_total_km"] / KM_PER_MILE, places=1)
        self.assertEqual(result["ledger_distance_coverage"], "partial")
        self.assertEqual(result["unconfirmed_legs_excluded"], 1)

    def test_companions_are_individual(self):
        traveler = calculate(self.data, "traveler")
        companion = calculate(self.data, "companion")
        self.assertEqual(companion["country_codes"], ["PT"])
        self.assertEqual(companion["confirmed_legs"], 2)
        self.assertEqual(companion["estimated_km"], traveler["estimated_km"])

    def test_disabled_estimates(self):
        self.data["include_estimates"] = False
        result = calculate(self.data, "traveler")
        self.assertEqual(result["covered_total_km"], 307)
        self.assertEqual(result["unknown_legs"], 3)

    def test_departure_date_and_overlapping_visits(self):
        self.data["legs"][0]["depart"] = "2025-12-31"
        self.data["legs"][0]["arrive"] = "2026-01-01"
        self.data["visits"][0]["start"] = "2025-12-31"
        result = calculate(self.data, "traveler")
        self.assertEqual(result["estimated_legs"], 1)
        self.assertIn("PT", result["country_codes"])

    def test_negative_or_duplicate_rejected(self):
        self.data["legs"][2]["measured_km"] = -1
        with self.assertRaises(ValueError):
            calculate(self.data, "traveler")
        self.data = copy.deepcopy(FIXTURE)
        self.data["legs"].append(copy.deepcopy(self.data["legs"][0]))
        with self.assertRaises(ValueError):
            calculate(self.data, "traveler")

    def test_home_inclusion(self):
        v = copy.deepcopy(self.data["visits"][2])
        v.update(id="new-visit", kind="visit")
        self.data["visits"].append(v)
        self.assertNotIn("FR", calculate(self.data, "traveler")["country_codes"])
        self.data["include_home_country"] = True
        self.assertIn("FR", calculate(self.data, "traveler")["country_codes"])

    def test_no_distance_is_unknown_not_zero_year(self):
        self.data["legs"] = []
        result = calculate(self.data, "traveler")
        self.assertIsNone(result["covered_total_km"])
        self.assertEqual(result["distance_quality"], "unknown-no-covered-legs")

    def test_geodesic(self):
        self.assertEqual(great_circle_km([0, 0], [0, 0]), 0)
        self.assertAlmostEqual(great_circle_km([0, 0], [0, 90]), 10007.56, places=1)
        with self.assertRaises(ValueError):
            great_circle_km([100, 0], [0, 2])


if __name__ == "__main__":
    unittest.main()
