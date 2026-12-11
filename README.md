# Regenza

**Every bottle recycled, measured in cleaner air.**

Regenza links recycling with real air-quality data in Armenia. It shows six years of government monitoring data (2020–2025, 232 points in 10 cities) on an interactive map and dashboard, and calculates what recycling PET bottles saves.

**Live page:** https://annpetrosiann.github.io/regenza/

## What's on the page

- **Idea:** the problem, who it's for, and how it fits the hackathon (Option B, built on the Challenge 1 data).
- **Air-quality dashboard:** filter by sampling method, pollutant (NO₂, SO₂, PM, O₃), cities and years. It shows a map, the yearly trend with the WHO guideline, seasons, and the 10 most polluted points.
- **Recycling impact:** a calculator for energy, CO₂, water and landfill space saved.
- **Data & methods:** sources, cleaning steps and limitations.

## Data

| Source | Use |
| --- | --- |
| Hydrometeorology and Monitoring Center of Armenia, air monitoring 2020–2025 (hackathon dataset) | the dashboard |
| WHO Global Air Quality Guidelines (2021) | limit lines |
| PET recycling impact estimates (per tonne of PET) | the calculator |
| EMEP/EEA Emission Inventory Guidebook, ch. 5C2 | open-burning factor (to be added) |

Cleaning, done by `scripts/build_data.py`:
- Converted the 2023 active-sampling values from mg/m³ to µg/m³.
- Removed values above 10× a station's median as entry errors (about 0.1%).
- Fixed a wrong coordinate in the source file: point Vanadzor-PS23 has its latitude equal to its longitude (44.516, which is in Russia). Its latitude is estimated from the two nearest Vanadzor points (≈40.802). Its measurements are unchanged.
- Averaged by point and year, and by city and month.

## Run it

The site is static: `index.html`, `assets/` and `data/`. To view it locally:

```
python3 -m http.server 8000
# open http://localhost:8000
```

The original measurements are in `data/Air Monitoring.xlsx` (passive and active sampling sheets).
To rebuild the JSON files from it:

```
pip install pandas openpyxl
python scripts/build_data.py
```
