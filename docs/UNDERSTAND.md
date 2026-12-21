# Patna Air Quality Dashboard | Understand

Research date **21 December 2026** · Patna, Bihar · All public times in IST

A visitor should be able to answer three questions on a phone. How polluted is the air around Patna now? How might it change over the next 48 hours? If I can move an outdoor activity, when might particle levels be lower?

**Proposed text beside the headline, in both languages**

> Estimated Indian AQI from PM2.5 and PM10 only. Based on the CAMS model via Open-Meteo. This is not an official CPCB reading from a monitoring station.
>
> केवल PM2.5 और PM10 से अनुमानित भारतीय वायु गुणवत्ता सूचकांक (AQI)। यह अनुमान Open-Meteo के ज़रिए मिले CAMS मॉडल के आँकड़ों पर आधारित है। यह CPCB के निगरानी केंद्र की आधिकारिक रीडिंग नहीं है।

## People and decisions

These are likely use cases to validate with Patna residents. No interviews were conducted.

| Visitor | Decision | What the page should make easy |
| --- | --- | --- |
| Commuter, street vendor or delivery worker | Can I shift an errand or a break? | Compare specific local times, including overnight, with minimal data use. |
| Parent, teacher or coach | Should outdoor play be shorter or postponed? | See the category, advice for children and tomorrow's forecast together. |
| Older adult, pregnant person, caregiver or someone with heart or lung disease | Is there extra guidance for me? | Find advice for higher-risk groups in Hindi or English and a link to official readings. |

A city estimate cannot resolve a busy junction, local burning, construction dust or indoor exposure. A person with little control over work hours still needs the risks, even when no better hour stands out.

## One live request

[Reproduce the Patna request](https://air-quality-api.open-meteo.com/v1/air-quality?latitude=25.5941&longitude=85.1376&hourly=pm2_5,pm10&domains=cams_global&past_days=1&forecast_days=4&timezone=GMT&timeformat=unixtime). This keyless GET returned HTTP 200 and JSON on **21 December 2026 at 12:01:57 UTC** (17:31:57 IST), from the response's HTTP Date header. Repeating it moves the time window.

| Request choice | What came back |
| --- | --- |
| City reference point 25.5941° N, 85.1376° E, `domains=cams_global` | Returned grid coordinates 25.599998, 85.100006 and elevation 55 m. These coordinates identify a model cell. |
| `hourly=pm2_5,pm10`, `timeformat=unixtime`, `timezone=GMT` | `hourly_units` reported seconds as `unixtime` and both PM series in μg/m³. Offset was 0 seconds. |
| `past_days=1`, `forecast_days=4` | Three parallel arrays in `hourly` named `time`, `pm2_5` and `pm10`. Each had 120 entries with no nulls. All timestamps were 3,600 seconds apart. The four days include today. |

Selected rows from the response, with dates converted for readability. Concentrations are hourly model values in μg/m³.

| Array index | Unix seconds | UTC | Patna (IST) | PM2.5 | PM10 |
| ---: | ---: | --- | --- | ---: | ---: |
| 0 | 1797724800 | 20 Dec 00:00 | 20 Dec 05:30 | 189.5 | 196.0 |
| 36 | 1797854400 | 21 Dec 12:00 | 21 Dec 17:30 | 103.6 | 107.1 |
| 84 | 1798027200 | 23 Dec 12:00 | 23 Dec 17:30 | 129.0 | 135.5 |
| 119 | 1798153200 | 24 Dec 23:00 | 25 Dec 04:30 | 265.4 | 273.8 |

The last timestamp at or before the request was row 36. Rows 13–36 averaged **132.379… PM2.5** and **136.5 PM10**. Using the proposed rules below gives sub-indices 309 and 125, hence **309, Very Poor**. Rows 37–84 cover the next 48 hours. These figures illustrate the calculation for that sample only.

## How much detail can we promise?

The [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) describes PM as near-surface concentrations at a point in time. The [CAMS global forecast](https://ads.atmosphere.copernicus.eu/datasets/cams-global-atmospheric-composition-forecasts?tab=overview) used for India has roughly 45 km resolution, three-hourly native values, a five-day horizon and a 12-hour update cycle according to Open-Meteo. Hourly API output does not imply an independent observation every hour. Historical values are also model output. Forecasts can change, especially farther ahead.

Use the latest model timestamp at or before now. Keep its time separate from the successful download time. The response's `generationtime_ms` measures server work and cannot date a model run. Format epoch seconds in `Asia/Kolkata` and preserve the half-hour shown above. A rolling average can stay high after a short improvement or lag a sudden spike. Show both the hourly concentrations and the rolling estimate.

## Indian National AQI scale

Sources are CPCB's [About National Air Quality Index](https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf) for the bands and [How is AQI calculated?](https://airquality.cpcb.gov.in/ccr_docs/How_AQI_Calculated.pdf) for averaging, coverage and aggregation. The two PM columns are **24-hour means in μg/m³**. Hindi labels are drafts for review.

| Category | हिन्दी | AQI | PM2.5 | PM10 |
| --- | --- | ---: | ---: | ---: |
| Good | अच्छा | 0–50 | 0–30 | 0–50 |
| Satisfactory | संतोषजनक | 51–100 | 31–60 | 51–100 |
| Moderately polluted | मध्यम | 101–200 | 61–90 | 101–250 |
| Poor | खराब | 201–300 | 91–120 | 251–350 |
| Very Poor | बहुत खराब | 301–400 | 121–250 | 351–430 |
| Severe | गंभीर | 401–500 | >250 | >430 |

CPCB prints the last thresholds as 250+ and 430+. The preceding row includes 250 and 430, so the first whole values in Severe here are 251 and 431. CPCB uses the highest pollutant sub-index and requires at least 16 hours of data per sub-index. An official overall AQI needs at least three pollutants including one of these two PM measures. **Two modelled pollutants cannot meet that rule.** Other pollutants, such as ozone, could drive a higher official index. Link to [CPCB station data](https://airquality.cpcb.gov.in/ccr/all-india-aqi-portal) beside the disclosure.

### Proposed calculation for this dashboard

1. For each target time, take the 24 hourly samples ending there, including the target and the preceding 23. Require all 24 for both pollutants, a stricter completeness rule than CPCB's minimum. Missing values mean unavailable. Never fill gaps with zeros or use later points.
2. Average each pollutant separately at full precision. To use the integer table, round each mean once to the nearest whole μg/m³, with halves up. This is a project convention. Keep the original values for hourly comparisons.
3. Within a bounded band with concentration endpoints L and H and index endpoints A and B, use `A + (C − L) × (B − A) / (H − L)` for rounded mean C. Round the result to the nearest integer, halves up. CPCB's example of PM2.5 at 45 gives 75.
4. Use the larger sub-index. If either mean reaches Severe, show **Severe (401–500)**. The cited table gives no upper concentration for interpolation there. Showing a range avoids inventing a precise score. Explain these conventions in the public methodology.

## Advice and risk communication

Summarised from the [Ministry of Health and Family Welfare / NCDC air pollution advisory, AQI protective measures table, pp. 6–7](https://ncdc.mohfw.gov.in/uploads/pdf/Enclosure%201.%20DO%20letter%20from%20Secretary%2C%20DoHFW%20to%20CS_AP%20Advisory_2025.pdf#page=10). Higher-risk groups include children, older adults, pregnant people and people with heart or lung conditions. Outdoor workers may face prolonged exposure.

| Category | General guidance | Higher-risk groups |
| --- | --- | --- |
| Good | Usual activities. | Usual activities. |
| Satisfactory | Usual activities. | Cut back on prolonged or strenuous outdoor exertion. |
| Moderately polluted | Cut back on prolonged or strenuous outdoor exertion. | Avoid long or strenuous outdoor exertion. |
| Poor | Avoid exertion outdoors. | Avoid outdoor physical activity. |
| Very Poor | Avoid outdoor physical activity, especially in the morning and late evening. | Stay indoors and limit activity. |
| Severe | Avoid physical activity outdoors. | Stay indoors and keep exertion low. |

Present general guidance with its source in both languages. Never promise a safe hour or give individual medical advice. Compare lower particle levels within the forecast and retain warnings even at a relative low. Suppress outdoor suggestions when data are stale, incomplete or consistently poor. Keep last saved values dated and flag any gaps. Colour alone cannot convey the category.

## Use and attribution

The [free API terms](https://open-meteo.com/en/terms) allow keyless non-commercial use within rate limits. Fetch centrally on a schedule. Review terms before any commercial change. Follow the [Open-Meteo licence](https://open-meteo.com/en/licence) and [Copernicus attribution guidance, §5](https://ads.atmosphere.copernicus.eu/licences/licence-to-use-copernicus-products). Keep links beside the data in both languages, including when showing saved data.

> Contains modified [Copernicus Atmosphere Monitoring Service (CAMS)](https://atmosphere.copernicus.eu/) information (2026) via [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We converted times, averaged particle levels and estimated AQI. Neither the European Commission nor ECMWF is responsible for how these data are used.

Use the applicable data year on the site. Keep the fixed city coordinates public and collect no visitor location, identity or health information.
