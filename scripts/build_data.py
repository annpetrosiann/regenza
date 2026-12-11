"""Clean the hackathon air-monitoring Excel file and write the JSON files the website reads.

Usage (from the repo root):
    pip install pandas openpyxl
    python scripts/build_data.py                      # uses data/Air Monitoring.xlsx
    python scripts/build_data.py "path/to/other.xlsx"

Writes to data/:
    stations.json      one entry per monitoring point
    station_year.json  yearly average per point and pollutant (µg/m³)
    city_month.json    monthly average per city, sampling method and pollutant (µg/m³)
    meta.json          what the cleaning did (row counts, date ranges)
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data" / "Air Monitoring.xlsx"
OUT = Path(__file__).resolve().parent.parent / "data"

CITY_EN = {
    "Երևան": "Yerevan", "Գյումրի": "Gyumri", "Վանաձոր": "Vanadzor", "Ալավերդի": "Alaverdi",
    "Հրազդան": "Hrazdan", "Արարատ": "Ararat", "Չարենցավան": "Charentsavan",
    "Ծաղկաձոր": "Tsaghkadzor", "Կապան": "Kapan", "Քաջարան": "Kajaran",
}
COLUMNS = ["city_hy", "station_hy", "pollutant", "start", "end", "lon", "lat", "value"]
OUTLIER_FACTOR = 10  # a value above 10x its station's median is treated as an entry error
ARMENIA_LAT = (38.8, 41.4)  # a point outside this latitude range has a wrong coordinate


def load_sheet(df: pd.DataFrame, method: str) -> pd.DataFrame:
    df = df.copy()
    df.columns = COLUMNS
    df["method"] = method
    df["city"] = df["city_hy"].map(CITY_EN).fillna(df["city_hy"])
    df["pollutant"] = df["pollutant"].replace({"Օ3": "O3"})  # ozone is spelled with Armenian Օ
    df["station"] = df["city"] + "-" + df["station_hy"].str.split("-").str[-1]
    df["start"] = pd.to_datetime(df["start"], errors="coerce")
    df = df.dropna(subset=["start", "value"])
    return df[(df["start"].dt.year >= 2020) & (df["value"] >= 0)]


def fix_2023_units(df: pd.DataFrame) -> tuple[pd.DataFrame, int, int]:
    """Most 2023 active-sampling values were stored in mg/m³ (1000x smaller than µg/m³).

    A 2023 value is multiplied by 1000 only when that brings it closer to the
    station's usual level (median of the other years).
    """
    is2023 = df["start"].dt.year == 2023
    usual = df[~is2023].groupby(["station", "pollutant"])["value"].median().rename("usual")
    df = df.join(usual, on=["station", "pollutant"])
    v, u = df["value"].clip(lower=1e-6), df["usual"].clip(lower=1e-6)
    convert = is2023 & (np.abs(np.log(v * 1000 / u)) < np.abs(np.log(v / u)))
    df.loc[convert, "value"] *= 1000
    return df.drop(columns="usual"), int(convert.sum()), int(is2023.sum())


def drop_outliers(df: pd.DataFrame) -> tuple[pd.DataFrame, int]:
    median = df.groupby(["station", "pollutant"])["value"].transform("median")
    bad = df["value"] > OUTLIER_FACTOR * median
    return df[~bad], int(bad.sum())


def table(df: pd.DataFrame) -> dict:
    """Compact JSON: column names once, then rows as lists."""
    return {"columns": list(df.columns), "rows": df.values.tolist()}


def fix_coordinates(stations: pd.DataFrame) -> tuple[pd.DataFrame, list]:
    """Some points have a latitude outside Armenia (e.g. Vanadzor-PS23: latitude = longitude, 44.516).

    The true latitude is not in the file, so it is estimated as the mean latitude of the two
    points of the same city with the closest longitude.
    """
    fixes = []
    ok = stations["lat"].between(*ARMENIA_LAT)
    for i in stations.index[~ok]:
        row = stations.loc[i]
        same = stations[ok & (stations["city"] == row["city"])]
        near = same.iloc[(same["lon"] - row["lon"]).abs().argsort()[:2]]
        new = round(float(near["lat"].mean()), 5)
        fixes.append({"station": row["station"], "wrong_lat": float(row["lat"]), "estimated_lat": new,
                      "from": list(near["station"])})
        stations.loc[i, "lat"] = new
    return stations, fixes


def main() -> None:
    meta = {"source": "Hydrometeorology and Monitoring Center, air monitoring (hackathon dataset)",
            "outlier_factor": OUTLIER_FACTOR, "methods": {}}
    parts = []
    for name, raw in pd.read_excel(SRC, sheet_name=None).items():
        method = "passive" if "Պասիվ" in name else "active"
        d = load_sheet(raw, method)
        info = {"rows_raw": len(raw), "rows_kept_after_dates": len(d)}
        if method == "active":
            d, converted, rows2023 = fix_2023_units(d)
            info.update(converted_2023=converted, rows_2023=rows2023)
        d, outliers = drop_outliers(d)
        info.update(outliers_removed=outliers, rows_clean=len(d),
                    first=str(d["start"].min().date()), last=str(d["start"].max().date()),
                    points=int(d["station"].nunique()), cities=int(d["city"].nunique()),
                    pollutants=sorted(d["pollutant"].unique()))
        meta["methods"][method] = info
        parts.append(d)
        print(method, info)
    data = pd.concat(parts, ignore_index=True)
    OUT.mkdir(exist_ok=True)

    stations = (data.groupby(["station", "method"])
                .agg(city=("city", "first"), lat=("lat", "median"), lon=("lon", "median"),
                     pollutants=("pollutant", lambda s: " ".join(sorted(s.unique()))))
                .reset_index())
    stations[["lat", "lon"]] = stations[["lat", "lon"]].round(5)
    stations, meta["coordinate_fixes"] = fix_coordinates(stations)
    print("coordinate fixes:", meta["coordinate_fixes"])

    data["year"] = data["start"].dt.year
    station_year = (data.groupby(["station", "pollutant", "year"])["value"]
                    .agg(["mean", "size"]).round(2).reset_index())
    data["month"] = data["start"].dt.strftime("%Y-%m")
    # city-month = mean of each station's monthly mean, so dense cities don't dominate by sample count
    st_month = data.groupby(["city", "method", "pollutant", "station", "month"])["value"].mean()
    city_month = (st_month.groupby(["city", "method", "pollutant", "month"]).mean()
                  .round(2).reset_index())

    for fname, obj in [("stations.json", table(stations)), ("station_year.json", table(station_year)),
                       ("city_month.json", table(city_month)), ("meta.json", meta)]:
        (OUT / fname).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
        print("wrote", OUT / fname, f"{(OUT / fname).stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
