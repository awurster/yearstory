#!/usr/bin/env python3
"""Compute auditable travel counts and covered distances from a normalized private ledger.

No network calls. Geodesic estimates are straight-line distances, not traveled routes.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
from pathlib import Path
from typing import Any

EARTH_RADIUS_KM = 6371.0088
KM_PER_MILE = 1.609344
VALID_STATES = {"confirmed", "possible", "planned", "cancelled"}


def date(value: str) -> dt.date:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(f"Expected local ISO date, got {value!r}")
    return dt.date.fromisoformat(value)


def coordinate(value: Any) -> tuple[float, float]:
    if not isinstance(value, (list, tuple)) or len(value) != 2 or any(
        isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) for x in value
    ):
        raise ValueError("Coordinates must be [latitude, longitude] finite numbers")
    lat, lon = map(float, value)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Coordinate outside latitude/longitude range")
    return lat, lon


def great_circle_km(origin: Any, destination: Any) -> float:
    lat1, lon1 = map(math.radians, coordinate(origin))
    lat2, lon2 = map(math.radians, coordinate(destination))
    a = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(max(0.0, min(1.0, a))))


def valid_country(code: Any) -> bool:
    # Validate syntax; normalization to an actual ISO code belongs upstream.
    return isinstance(code, str) and bool(re.fullmatch(r"[A-Z]{2}", code))


def unique_ids(records: list[dict], label: str) -> None:
    seen: set[str] = set()
    for record in records:
        identifier = record.get("id")
        if not isinstance(identifier, str) or not identifier or identifier in seen:
            raise ValueError(f"Missing/duplicate {label} ID: {identifier!r}")
        seen.add(identifier)


def validate_membership(record: dict, people: set[str]) -> None:
    members = record.get("person_ids")
    if not isinstance(members, list) or not members or len(members) != len(set(members)) or not set(members) <= people:
        raise ValueError(f"Invalid person_ids for {record.get('id')!r}")
    if record.get("status") not in VALID_STATES:
        raise ValueError(f"Invalid status for {record.get('id')!r}")
    refs = record.get("evidence_ids")
    if not isinstance(refs, list) or not refs or not all(isinstance(ref, str) and ref for ref in refs):
        raise ValueError(f"Missing evidence reference for {record.get('id')!r}")


def calculate(ledger: dict[str, Any], person: str) -> dict[str, Any]:
    year = ledger["year"]
    if isinstance(year, bool) or not isinstance(year, int) or not 1900 <= year <= 2200:
        raise ValueError("year must be an integer from 1900 to 2200")
    start, stop = dt.date(year, 1, 1), dt.date(year + 1, 1, 1)
    people = ledger["people"]
    visits, legs = ledger["visits"], ledger["legs"]
    if not all(isinstance(x, list) for x in [people, visits, legs]):
        raise ValueError("people, visits and legs must be lists")
    unique_ids(people, "person")
    unique_ids(visits, "visit")
    unique_ids(legs, "leg")
    person_ids = {p["id"] for p in people}
    if person not in person_ids:
        raise ValueError(f"Unknown traveler {person!r}")
    home = ledger.get("home_country")
    if home is not None and not valid_country(home):
        raise ValueError("home_country must be a two-letter uppercase code or null")
    include_home = ledger.get("include_home_country", False)
    include_estimates = ledger.get("include_estimates", True)
    if not isinstance(include_home, bool) or not isinstance(include_estimates, bool):
        raise ValueError("inclusion options must be booleans")

    countries: set[str] = set()
    cities: set[tuple[str, str]] = set()
    city_labels: dict[tuple[str, str], str] = {}
    trips: set[str] = set()
    excluded_visits = {"transit": 0, "residence": 0, "home": 0, "unconfirmed": 0}
    for v in visits:
        validate_membership(v, person_ids)
        begin, end = date(v["start"]), date(v["end"])
        if begin > end:
            raise ValueError(f"Visit end precedes start: {v['id']}")
        if v["kind"] not in {"visit", "residence", "transit"} or not valid_country(v["country"]):
            raise ValueError(f"Invalid visit kind or country: {v['id']}")
        if person not in v["person_ids"] or end < start or begin >= stop:
            continue
        if v["status"] != "confirmed":
            excluded_visits["unconfirmed"] += 1
            continue
        if v["kind"] == "transit":
            excluded_visits["transit"] += 1
            continue
        if v["kind"] == "residence":
            excluded_visits["residence"] += 1
            continue
        if v.get("trip_id"):
            trips.add(v["trip_id"])
        code = v["country"]
        if code == home and not include_home:
            excluded_visits["home"] += 1
            continue
        countries.add(code)
        city = v.get("city", "").strip()
        if city:
            key = (code, " ".join(city.split()).casefold())
            cities.add(key)
            city_labels.setdefault(key, city)

    measured: list[float] = []
    estimated: list[float] = []
    unknown: list[str] = []
    leg_results: list[dict[str, Any]] = []
    modes: dict[str, int] = {}
    unconfirmed_legs = 0
    departure_outside = 0
    for leg in legs:
        validate_membership(leg, person_ids)
        depart, arrive = date(leg["depart"]), date(leg["arrive"])
        if depart > arrive:
            raise ValueError(f"Leg arrival precedes departure: {leg['id']}")
        if leg["mode"] not in {"air", "rail", "car", "bus", "ferry", "walk", "bike", "other"}:
            raise ValueError(f"Unknown transport mode: {leg['id']}")
        if "measured_km" in leg:
            amount = leg["measured_km"]
            if isinstance(amount, bool) or not isinstance(amount, (int, float)) or not math.isfinite(amount) or amount < 0:
                raise ValueError(f"Invalid measured distance: {leg['id']}")
            if not isinstance(leg.get("measurement"), str) or not leg["measurement"].strip():
                raise ValueError(f"Measured distance requires a route source/method: {leg['id']}")
        if ("origin_coords" in leg) != ("destination_coords" in leg):
            raise ValueError(f"Both endpoint coordinates are required: {leg['id']}")
        if "origin_coords" in leg:
            coordinate(leg["origin_coords"]); coordinate(leg["destination_coords"])
        if person not in leg["person_ids"]:
            continue
        if not start <= depart < stop:
            departure_outside += 1
            continue
        if leg["status"] != "confirmed":
            unconfirmed_legs += 1
            continue
        if leg.get("trip_id"):
            trips.add(leg["trip_id"])
        modes[leg["mode"]] = modes.get(leg["mode"], 0) + 1
        if "measured_km" in leg:
            amount = float(leg["measured_km"])
            measured.append(amount)
            method = "measured-route"
        elif include_estimates and "origin_coords" in leg:
            amount = great_circle_km(leg["origin_coords"], leg["destination_coords"])
            estimated.append(amount)
            method = "great-circle-estimate"
        else:
            amount = None
            unknown.append(leg["id"])
            method = "unknown"
        leg_results.append({"leg_id": leg["id"], "mode": leg["mode"], "method": method,
                            "distance_km": None if amount is None else round(amount, 2)})

    measured_total, estimated_total = math.fsum(measured), math.fsum(estimated)
    covered = measured_total + estimated_total
    if not measured and not estimated:
        quality = "unknown-no-covered-legs"
    elif measured and estimated:
        quality = "mixed-measured-and-great-circle"
    elif estimated:
        quality = "great-circle-estimate"
    else:
        quality = "measured-covered-legs"
    completeness = "partial" if unknown or not leg_results else "all-confirmed-ledger-legs-covered"
    notes = [
        "Counts use confirmed visits overlapping the local calendar year; transit-only and residence records excluded.",
        "Home country excluded" if home and not include_home else "Home-country visits included (residence excluded)",
        "Home country unknown; no home-country exclusion possible" if home is None else f"Configured home country: {home}",
        "Trips count explicit trip IDs from confirmed visits and completed legs; missing IDs are not inferred.",
        "Legs are assigned by local departure date and counted once per selected traveler; upstream ledger must de-duplicate equivalent legs.",
        "Measured route distance and great-circle estimates are kept separate; surface estimates are straight-line, not road or rail mileage.",
        "Coverage is only for the supplied normalized ledger; do not imply whole-year completeness.",
    ]
    return {
        "year": year, "person_id": person, "countries_visited": len(countries), "country_codes": sorted(countries),
        "cities_visited": len(cities), "city_list": [{"country": k[0], "city": city_labels[k]} for k in sorted(cities)],
        "explicit_trips": len(trips), "excluded_visits": excluded_visits,
        "confirmed_legs": len(leg_results), "unconfirmed_legs_excluded": unconfirmed_legs,
        "legs_outside_departure_year": departure_outside, "modes": dict(sorted(modes.items())),
        "measured_legs": len(measured), "estimated_legs": len(estimated), "unknown_legs": len(unknown), "unknown_leg_ids": unknown,
        "measured_km": round(measured_total, 2), "estimated_km": round(estimated_total, 2),
        "covered_total_km": round(covered, 2) if measured or estimated else None,
        "covered_total_mi": round(covered / KM_PER_MILE, 2) if measured or estimated else None,
        "distance_quality": quality, "ledger_distance_coverage": completeness,
        "leg_results": leg_results, "methods": notes,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ledger", type=Path)
    parser.add_argument("--person", required=True, help="person ID from the normalized ledger")
    parser.add_argument("--output", type=Path, help="write JSON here instead of stdout")
    args = parser.parse_args()
    try:
        # A local user-controlled normalized ledger, not an arbitrary provider dump.
        if args.ledger.stat().st_size > 20_000_000:
            raise ValueError("Ledger exceeds 20 MB; normalize in smaller batches")
        result = calculate(json.loads(args.ledger.read_text(encoding="utf-8")), args.person)
        payload = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        if args.output:
            args.output.write_text(payload, encoding="utf-8")
        else:
            print(payload, end="")
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.exit(2, f"Invalid ledger: {error}\n")


if __name__ == "__main__":
    main()
