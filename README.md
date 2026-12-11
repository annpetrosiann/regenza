# Regenza

**Every bottle recycled, measured in cleaner air.**

Regenza links plastic recycling with real air-quality data in Armenia. The website, in Armenian, shows how burning plastic pollutes the air. It maps six years of government air monitoring (2020–2025, 232 points in 10 cities) and presents the PlastIQ smart collection device: how it works, its eco points, business model, impact and planned locations.

**Live page:** https://annpetrosiann.github.io/regenza/

## The hackathon

Regenza was made for the **[Green Innovation Hackathon](https://www.ysu.am/en/announcement/122175)** at Yerevan State University (YSU), held on December 10–11, 2026.

- **Organizer:** the YSU Business Incubator.
- **Program:** "Private Sector Development and Technical Vocational Education and Training in Armenia" (PSD TVET), co-funded by the governments of Germany, Switzerland and Austria and implemented by GIZ.
- **Theme:** "Data and Artificial Intelligence for Environmental Solutions".

## From PlastIQ to Regenza

Regenza grows out of **[PlastIQ](https://github.com/anahitbareghamyan2009-lgtm/PlastIQ)**, the students' own project. PlastIQ is an app for a smart plastic bin:
- users scan the bin's QR code and photograph the plastic, which AI checks
- each item earns +10 eco points
- bottle caps become keychains

The hackathon lasted two days, and we had one working day to expand PlastIQ for all of Armenia. We built on the climate and air-quality data we have: the state monitoring network of the Hydrometeorology and Monitoring Center.

## Team

| | |
| --- | --- |
| **Aren Vardanyan** | Student, Calouste Gulbenkian High School No. 190; author of the book «Քանի դեռ ուշ չէ» |
| **Anahit Bareghamyan** | Student, Calouste Gulbenkian High School No. 190; author of a book on Python |
| **Anahit Petrosyan** (mentor) | Lecturer at Yerevan State University, AI instructor |

## What's on the page

1. **Առկա խնդիր (The problem):** plastic burning in Armenia and the pollutants it releases.
2. **Տվյալներ (Air-quality data):** an interactive map and dashboard. You can filter by sampling method, pollutant (NO₂, SO₂, PM, O₃), city and year, compare against the WHO guidelines, and see the most polluted points.
3. **Մեր լուծումը (Our solution):** how the PlastIQ device collects and sorts bottles, step by step.
4. **Սարքավորումներ (Equipment):** photos and 3D models of the device.
5. **Էկո միավորներ (Eco points):** 1 bottle = 10 points, 5 caps = 1 keychain, and how caps become keychains.
6. **Բիզնես մոդել (Business model):** how the eco-business works, and its partners.
7. **Ազդեցություն (Impact):** what 10 devices change in a year, with an interactive calculator.
8. **Հասցեներ (Locations):** 25 planned devices on 25 streets in 5 cities, on an interactive street map.
9. **Իմ հաշիվը (My account):** a clickable demo of a user's eco-account: points, gifts and the keychain collection.

## Data

| Source | Use |
| --- | --- |
| Hydrometeorology and Monitoring Center of Armenia, air monitoring 2020–2025 (`data/Air Monitoring.xlsx`) | map and dashboard |
| WHO Global Air Quality Guidelines (2021) | limit lines |
| OpenStreetMap contributors | street lines for the planned device locations |
| Team estimates (10 devices, 100,000 bottles a year) | impact block and calculator |

Cleaning, done by `scripts/build_data.py`:
- Converted the 2023 active-sampling values from mg/m³ to µg/m³.
- Removed values above 10× a station's median as entry errors (about 0.1%).
- Fixed a wrong coordinate in the source file. Point Vanadzor-PS23 had its latitude equal to its longitude (44.516, which would put it in Russia). Its latitude is estimated from the two nearest Vanadzor points (≈40.802). Its measurements are unchanged.
- Averaged by point and year, and by city and month.

## Run it

The site is static: `index.html`, `account.html`, `assets/`, `data/` and `images/`. To view it locally:

```
python3 -m http.server 8000
# open http://localhost:8000
```

To rebuild the data files:

```
pip install pandas openpyxl
python scripts/build_data.py        # air data from data/Air Monitoring.xlsx
python scripts/build_locations.py   # device locations from OpenStreetMap
```
