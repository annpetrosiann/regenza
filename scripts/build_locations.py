"""Build data/locations.json: the planned device locations (one street = one device) with street shapes.

Street shapes come from OpenStreetMap (Overpass API). For each street the longest connected piece is kept,
and the device marker is placed at its middle. Streets that OpenStreetMap does not have are kept in the list
without a position, so they can be added by hand later.

Usage:
    python scripts/build_locations.py              # fetch from Overpass
    python scripts/build_locations.py --cache DIR  # use saved raw_<city>.json files instead
"""

import json
import math
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "locations.json"
OVERPASS = "https://overpass-api.de/api/interpreter"

# city -> (bounding box south, west, north, east), [(name shown on the site, OpenStreetMap name(s) separated by |, or None)]
PLAN = {
    "Երևան": ((40.08, 44.40, 40.26, 44.62), [
        ("Հյուսիսային պողոտա", "Հյուսիսային պողոտա"),
        ("Աբովյան փողոց", "Աբովյան փողոց"),
        ("Մեսրոպ Մաշտոցի պողոտա", "Մեսրոպ Մաշտոցի պողոտա"),
        ("Ամիրյան փողոց", "Պապ Թագավորի փողոց"),  # renamed; OSM old_name = Ամիրյան փողոց
        ("Թումանյան փողոց", "Թումանյան փողոց"),
        ("Մարտիրոս Սարյան փողոց", "Սարյանի փողոց"),
        ("Կոմիտասի պողոտա", "Կոմիտասի պողոտա"),
        ("Տիգրան Մեծ պողոտա", "Տիգրան Մեծի պողոտա"),
        ("Արշակունյաց պողոտա", "Արշակունյաց պողոտա"),
        ("Գայի պողոտա", "Գայի պողոտա"),
    ]),
    "Գյումրի": ((40.75, 43.79, 40.83, 43.89), [
        ("Սայաթ-Նովա փողոց", "Սայաթ-Նովայի պողոտա"),
        ("Աբովյան փողոց", "Աբովյան փողոց"),
        ("Ռուսթավելի փողոց", "Ռուսթավելի փողոց"),
        ("Տիգրան Մեծ պողոտա", "Տիգրան Մեծի պողոտա"),
        ("Գարեգին Նժդեհի փողոց", "Գարեգին Նժդեհի պողոտա"),
    ]),
    "Վանաձոր": ((40.77, 44.40, 40.85, 44.55), [
        ("Տիգրան Մեծ պողոտա", "Տիգրան Մեծի պողոտա"),
        ("Գրիգոր Լուսավորիչ փողոց", "Գրիգոր Լուսավորիչ փողոց"),
        ("Մովսես Խորենացի փողոց", "Խորենացի փողոց"),
        ("Վարդանանց փողոց", "Վարդանանց փողոց"),
        ("Թաթուլ Կրպեյան փողոց", None),
    ]),
    "Կապան": ((39.18, 46.37, 39.23, 46.44), [
        ("Շահումյան փողոց", "Շահումյան փողոց"),
        ("Գարեգին Նժդեհի պողոտա", "Գարեգին Նժդեհի փողոց"),
        ("Մելիք-Ստեփանյան փողոց", "Մ․ Ստեփանյան փողոց|Մ. Ստեփանյան փողոց"),
        ("Արամ Մանուկյան փողոց", "Արամ Մանուկյան փողոց"),
        ("Րաֆֆու փողոց", None),
    ]),
    "Չարենցավան": ((40.38, 44.62, 40.42, 44.67), [
        ("Եղիշե Չարենցի փողոց", None),
        ("Խաչատուր Աբովյան փողոց", "Աբովյան փողոց"),
        ("Աղասի Խանջյան փողոց", "Խանջյան փողոց"),
    ]),
}

# streets that were renamed: the site keeps the team's name and adds the current one
RENAMED = {"Երևան": {"Ամիրյան փողոց": "Պապ Թագավորի փողոց"}}


def fetch(city, bbox, names, cache):
    saved = Path(cache) / f"raw_{city}.json" if cache else None
    if saved and saved.exists():
        return json.loads(saved.read_text())
    regex = "|".join(n for n in names if n).replace(".", "[.]")
    q = f'[out:json][timeout:60];way["highway"]["name"~"^({regex})$"]({",".join(map(str, bbox))});out tags geom;'
    for attempt in range(8):
        try:
            req = urllib.request.Request(OVERPASS, data=urllib.parse.urlencode({"data": q}).encode(),
                                         headers={"User-Agent": "regenza-locations/1.0"})
            elements = json.load(urllib.request.urlopen(req, timeout=90))["elements"]
            if saved:
                saved.parent.mkdir(parents=True, exist_ok=True)
                saved.write_text(json.dumps(elements, ensure_ascii=False))
            return elements
        except Exception as ex:  # the public server is often busy
            print("  retry", city, attempt + 1, ex)
            time.sleep(10 + 5 * attempt)
    sys.exit(f"could not fetch {city}")


def dist(a, b):  # metres, good enough at this scale
    dy = (a[0] - b[0]) * 111_320
    dx = (a[1] - b[1]) * 111_320 * math.cos(math.radians(a[0]))
    return math.hypot(dx, dy)


def components(ways):
    """Group way segments that share an end point; return each group as a list of point lists."""
    parent = list(range(len(ways)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    ends = {}
    for i, w in enumerate(ways):
        for p in (w[0], w[-1]):
            key = (round(p[0], 6), round(p[1], 6))
            if key in ends:
                parent[find(i)] = find(ends[key])
            else:
                ends[key] = i
    groups = {}
    for i, w in enumerate(ways):
        groups.setdefault(find(i), []).append(w)
    return list(groups.values())


def near(group, main, metres):
    return any(dist(p, q) <= metres for line in group for p in line[::3] for mline in main for q in mline[::3])


def length(lines):
    return sum(dist(a, b) for line in lines for a, b in zip(line, line[1:]))


def midpoint(lines):
    """Point halfway along the street (following its segments in order of position)."""
    pts = [p for line in sorted(lines, key=lambda l: (l[0][1], l[0][0])) for p in line]
    half, run = length(lines) / 2, 0.0
    for line in lines:
        for a, b in zip(line, line[1:]):
            d = dist(a, b)
            if run + d >= half:
                t = (half - run) / d if d else 0
                return [round(a[0] + t * (b[0] - a[0]), 6), round(a[1] + t * (b[1] - a[1]), 6)]
            run += d
    return pts[len(pts) // 2]


def main():
    cache = sys.argv[sys.argv.index("--cache") + 1] if "--cache" in sys.argv else None
    out = []
    for city, (bbox, streets) in PLAN.items():
        elements = fetch(city, bbox, [osm for _, osm in streets], cache)
        for shown, osm in streets:
            item = {"city": city, "street": shown, "lat": None, "lon": None, "lines": [], "length_m": 0}
            if shown in RENAMED.get(city, {}):
                item["now"] = RENAMED[city][shown]
            wanted = set(osm.split("|")) if osm else set()
            ways = [[[round(g["lat"], 6), round(g["lon"], 6)] for g in e["geometry"]]
                    for e in elements if e.get("tags", {}).get("name") in wanted]
            if ways:
                groups = sorted(components(ways), key=length, reverse=True)
                main = groups[0]
                # keep the other carriageway / short gaps, drop same-named streets elsewhere in town
                best = main + [l for g in groups[1:] if near(g, main, 300) for l in g]
                item["lat"], item["lon"] = midpoint(main)
                item["lines"] = [[[round(p[0], 5), round(p[1], 5)] for p in line] for line in best]
                item["length_m"] = round(length(best))
            print(f"{city:12} {shown:28} {'found' if ways else 'NOT IN OSM':10} {item['length_m']} m")
            out.append(item)
        if not cache:
            time.sleep(3)
    OUT.write_text(json.dumps({"source": "OpenStreetMap contributors (Overpass API)", "locations": out},
                              ensure_ascii=False, separators=(",", ":")))
    print("wrote", OUT, f"{OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
