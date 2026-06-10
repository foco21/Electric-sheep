# Privacy Policy — Electric Sheep

**Last updated:** June 2026

---

## Overview

Electric Sheep is a Chrome new tab extension. This policy describes what data the extension accesses, how it is used, and what is stored.

**The short version:** Electric Sheep collects no personal data, sends nothing to any server we operate, and stores everything locally on your device.

---

## Data Collected and How It Is Used

### Location (Geolocation)
- Your device's coordinates are requested **once per tab open** solely to fetch current weather conditions from [Open-Meteo](https://open-meteo.com), a free and open weather API.
- Coordinates are sent directly to Open-Meteo and are **never stored**, logged, or transmitted anywhere else.
- If you deny the geolocation permission, weather is simply not shown. All other features work normally.

### Unsplash Photos
- If you configure an Unsplash collection, requests are made to the [Unsplash API](https://unsplash.com/developers) to retrieve a background photo.
- Your Unsplash access key and collection ID are stored **locally** in your browser's `localStorage`. They are never sent to any server we operate.
- Photo data (URL, photographer name, location) is cached locally in `localStorage` to avoid unnecessary API calls.

### User Preferences
The following settings are stored locally in your browser's `localStorage` and never leave your device:

- Unsplash collection ID
- Location label (display text for weather subline)
- Timezone preference
- Time format (12h / 24h)
- Temperature unit (°F / °C)
- Photo refresh interval
- Shortcut links
- Footer caption override
- Cached Unsplash photo data

---

## Data We Do Not Collect

- No personal identifiable information
- No browsing history or web activity
- No analytics or usage tracking
- No crash reporting
- No data is ever transmitted to any server operated by Electric Sheep

---

## Third-Party Services

Electric Sheep makes requests to the following third-party services on your behalf:

| Service | Purpose | Privacy Policy |
|---|---|---|
| [Open-Meteo](https://open-meteo.com) | Live weather data | [open-meteo.com/en/terms](https://open-meteo.com/en/terms) |
| [Unsplash](https://unsplash.com) | Background photos | [unsplash.com/privacy](https://unsplash.com/privacy) |
| [Google Fonts](https://fonts.google.com) | Space Mono typeface | [policies.google.com/privacy](https://policies.google.com/privacy) |

---

## Changes to This Policy

If this policy changes, the **Last updated** date at the top will be updated. Continued use of the extension after changes constitutes acceptance of the updated policy.

---

## Contact

If you have questions about this privacy policy, open an issue on the [GitHub repository](https://github.com).
