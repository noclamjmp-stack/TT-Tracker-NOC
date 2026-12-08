# TT Calibration Tracker (PWA)

An installable phone app for tracking tanker truck calibration certificates.
It keeps all data on the phone (IndexedDB) and can back it up to **your own Google Drive**.

**Status:** the code was written and syntax-checked, but it has *not* been run against a live
Google account or on a real phone by its author. Test with 2–3 trucks first (see Part 4).

## What is in this folder

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `app.js` | The app |
| `config.js` | **You edit this**: paste your Google Client ID |
| `manifest.webmanifest`, `sw.js`, `icons/` | Home-screen icon and offline support |

---

## Part 1 – Create the Google OAuth Client ID (one time, free)

The Google Cloud Console screens change from time to time; names below may differ slightly.

1. Open <https://console.cloud.google.com> and sign in with the Gmail account whose Drive you want to use.
2. Top bar → project picker → **New project** → name it `TT Calibration Tracker` → **Create**. Make sure it is selected.
3. Menu → **APIs & Services → Library** → search **Google Drive API** → **Enable**.
4. Menu → **APIs & Services → OAuth consent screen** (or *Google Auth Platform*):
   - User type: **External** → Create.
   - App name: `TT Calibration Tracker`; User support email and Developer email: your Gmail. Save.
   - Scopes: add `.../auth/drive.file` (this only lets the app see files **it created**, not your other Drive files).
   - Audience / Test users: **Add users** → add your own Gmail (and anyone else who will use the app). Leave the app in **Testing** mode; you do not need to publish it.
5. Menu → **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**; Name: `TT Calibration Tracker web`.
   - **Authorized JavaScript origins:** add the address where you will host the app, for example
     `https://my-tankers.netlify.app` or `https://yourname.github.io` (no trailing slash, no path).
     You can come back and add it after Part 2.
   - Leave *Redirect URIs* empty. Click **Create**.
6. Copy the **Client ID** (it ends with `.apps.googleusercontent.com`).
7. Open `config.js` in a text editor and paste it between the quotes, then save.

## Part 2 – Host the app free

The app must be served over **https** to install and to use the camera.

### Option A: Netlify Drop (easiest, no account tricks)
1. Do Part 1 steps 1–4 first, finish Part 1 after you know your address.
2. Go to <https://app.netlify.com/drop> (create a free account if asked).
3. Drag this whole folder onto the page. You get an address like `https://random-name.netlify.app`.
4. Optional: *Site configuration → Change site name* to something readable.
5. Add this address to **Authorized JavaScript origins** (Part 1 step 5), paste the Client ID into `config.js`,
   then drag the folder onto the *Deploys* page of the same site to update it.

### Option B: GitHub Pages
1. Create a free account at <https://github.com>, then **New repository** (public), e.g. `tanker-tracker`.
2. **Add file → Upload files** → drag all files and the `icons` folder → **Commit**.
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save.
4. After a minute the app is at `https://yourname.github.io/tanker-tracker/`.
   The origin to authorize in Google is `https://yourname.github.io` (without `/tanker-tracker`).

> Note: a public site means anyone with the link can open the *empty app*. Your data is not on the site; it is on your phone and in your Drive.

## Part 3 – Install on the phone

- **Android (Chrome):** open the address → menu ⋮ → **Install app** (or tap **＋ Install app** at the bottom of the page). The truck icon appears on the home screen.
- **iPhone (Safari):** open the address → Share → **Add to Home Screen**.

## Part 4 – First use and test

1. Tap **+ Add**, take a photo, fill in the details, **Save**. Add 2–3 trucks.
2. Tap **☁ Backup now** → sign in with your Gmail → allow access. A **Tanker Backup** folder appears in Google Drive with `data.json` and the photos.
3. Test the restore: Export a CSV, then in a different browser/phone open the app, tap **⟲ Restore**, sign in. Your trucks and photos should return.
4. Test Delete and Renew on a test truck.

## How backup works (and its limits)

- Backup uploads `data.json` (all details) and each photo that is not yet in Drive.
- When you open the app and a backup is more than 24 hours old, it **tries** to back up quietly. Google may require a tap; then the app shows “backup is due”. A phone web app cannot run in the background while closed.
- Photos are uploaded once. If you replace a truck's photo, the old photo file stays in Drive.
- Deleting a truck does not delete its Drive copy.
- Restore needs the **same Client ID**, because `drive.file` only shows files this app created.
- Sign-in tokens last about an hour; after that Google asks again.
- In *Testing* mode Google may ask you to re-approve every ~7 days. Publishing the consent screen avoids that but needs Google verification for some scopes; `drive.file` is usually simple.

## Everyday tips

- Keep a CSV export too (**⬇ Export CSV**). It holds the details but not photos.
- Phones can clear website data if storage runs low or the app is uninstalled. The Drive backup is your protection.
- Dates are Bikram Sambat. “Days left” uses an approximate calendar (may be off by 1–2 days).
- Updating the app: after you change any file, edit `CACHE = 'tanker-tracker-v1'` in `sw.js` to `v2`, re-upload, and reopen the app twice.


## Calibration chart PDF update
New calibration-chart photos are converted locally into a one-page A4 PDF and stored against the relevant tanker. The tanker card displays a **View calibration PDF** action instead of an image thumbnail. Existing certificate images from earlier app versions are converted to PDF the first time they are opened. Google Drive backup uploads PDF certificates as `.pdf` files.


## SMS calibration reminders
- On the exact day a tanker reaches 7 days before its next calibration date, the app shows a reminder popup when opened.
- The truck number and next calibration date are inserted automatically from that tanker's saved record.
- Send to Driver, Send to Owner, or Send to Both opens the phone's default SMS app with the saved phone number(s) and message prefilled. The user must press Send in the SMS app.
- This uses the phone's SMS composer; no SMS gateway or API key is required. Multi-recipient handling for Send to Both depends on the phone's default messaging app.
