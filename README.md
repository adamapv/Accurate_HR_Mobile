# AccurateHR Mobile

The AccurateHR Field view as a native Android and iPhone app. Built with React Native and Expo, in TypeScript. It talks to the AccurateHR Worker at `app.accuratehr.co` and has no server or database of its own.

## What it does today

- Sign in with a company code, email and PIN. The session is kept in the phone's secure store.
- A PIN that was set for you must be changed to your own before anything else opens.
- Home shows who is signed in and where the clock stands (on the clock and for how long, a card left open from an earlier day, or a rest period after a night shift), using the same rules as the web Field view.
- Clock on from Home. With no signal it is saved on the phone and sent once when the signal returns; anything the server then refuses is listed with its reason, to try again or discard.
- Clock off and Add time, on the job card: date, start, finish and lunch, the job (searched by number, name, customer or site), its cost centre (chosen for you when the job has one, or the one you used last time), and the time shared between several cost centres. It is checked and saved by the web form's own rules, and works with no signal.
- The Job card tab: any day's cards and hours, where the day stands with your approver, and what an approver would query. A card opens to change or delete while the day is still yours.
- Submit day and Pull back, from the Job card tab: what stops a day going (still on the clock, something on the phone not sent yet), what an approver would query, a confirm with the day's hours, and what happened afterwards.
- A tab bar (Home, Job card, More). More shows who is signed in and has Sign out.
- Time on an activity instead of a job (training, a toolbox talk, a public holiday on a public holiday, an RDO). One that needs a manager's approval is not time: the form says to request it as leave.
- Home lists the jobs published for you today and tomorrow: the job, customer and site, address, notes, who else is on it and what plant, with Navigate, Call PM and Call team leaders.
- Safety on each of today's jobs: its safe work method statements, each to read and sign on to (with no signal too: the statement is kept on the phone and the sign-on is sent later with the time it was typed), and its start checklists to tick, with a photo where an item asks for one.
- Start on a scheduled job. It is held until the job's statements are signed on to and its start checklists ticked, and while a required item is Not OK. With one cost centre it clocks on straight away; otherwise the job card opens to choose. With a card already open it moves that card onto the job.
- A Safety tab: the same checks for today's and tomorrow's jobs in one place, and the company's policies to read and acknowledge by typing your name.
- My week: a pay period day by day with each day's cards, hours and where it stands, the week's safety counts and leave balances, Copy last week, Submit for one day or all that can go (with a note), and Pull back.
- Chat: the list of chats with the last message and how many are waiting, and a chat with its messages under day chips, the unread line, names in a group, photos shown, links that open, and a box to send a text message. A message typed with no signal waits in the chat and is sent once.
- POs: the ones you have raised (a tap copies the number), and Raise a PO on a job with a supplier (your starred ones first), the job's cost centre, and an optional reference and note. It is raised in simPRO there and then, so it needs signal.
- My leave (from More): your balances, your requests with Submit, Discard or Cancel where each still applies, and the team leave calendar for a level whose Leave reaches their team. Request leave says what a request would be as you fill it in (its hours, the balance after, leave you already have on those days, who else is off), and an activity on a job card that needs approval leads straight to it. Needs signal.
- My expenses (from More): the four figures over your claims and the claims themselves. A claim has its date, description and lines; a line is a receipt or amount (with a photo of the receipt) or a distance paid at the company's rate, and can be charged to a job's cost centre. A draft or a claim sent back can be changed, sent or deleted. Needs signal.
- My qualifications (from More): the four figures over your tickets, what you have sent in for review (Withdraw while it waits), and the tickets on your record with Renew / update. Submit a ticket takes photos of the card with the camera and what is printed on it, and sends it for an admin to check. Needs signal. Scan a card is still to come.
- My documents (from More, for a level with the Documents area): the three figures over them, the ones waiting on you (Sign or Acknowledge with your typed name), and everything on file, with Open the file where a document has one (it opens in the phone's own app for it and is not kept on the phone). A contract is still read and signed in the browser.
- My assets (from More): the three figures over what you hold, and each item with Report issue (its condition has changed, it is damaged, lost or stolen, or just a check-in, with the condition it is in now and a note). Needs signal.
- My forms (from More): the forms still to fill in and the ones already sent. A form is filled in with each question in the box its kind asks for (text, a choice, yes or no, a date, a photo taken with the camera), your earlier answers filled in, and can be updated any time. Needs signal.
- Safety reports (from the Safety tab, for a level with the safety register): the emergency numbers with the company's own regulator, Report incident, Property damage and Report hazard (the same questions as the web forms, with photos taken with the camera), your own reports and the hazards everyone sees, and a report read back in its sections. Needs signal.
- Notifications (from More): what you have been told, newest first; a tap marks one read and opens the screen it is about, and Mark all read clears the count. Under More, your own settings: notification emails on or off, My morning note (the hour it arrives, and whether it is emailed too) and Change PIN.
- Today's tasks (on Home, under the clock, for a driver: a level with the Tasks area and Takes tasks): the tasks the office has put on your day, with how many are done. The next one is a large card with where it is picked up and where it goes (each opens the phone's maps), the notes and one wide green Done button; the next task then takes its place, Undo stays for ten seconds, and a finished task has its own Undo. One left over from an earlier day is marked. With no signal Done waits on the phone and is sent once when the signal returns. Nothing shows for anyone else.
- Booked today (on Home, after the tasks): the bookings the office has made for you today (a survey, an inspection, a measure-up) at their times, with where, who to ask for, the job and the notes, Call and Map, Start when it is at a job, and Mark done. Start is the same Start as a scheduled job's, with the same safe work method statements and start checklists in front of it, and a booking's job is read with the schedule's. With no signal Mark done waits on the phone and is sent once. Postponing, moving and writing up the visit are on the website for now.
- My uniforms (from More, for a level with the Uniforms area): what you hold, what you have been given, and Take from the stockroom for the things the office has marked for staff to take themselves (needs signal; the Worker says if a take is outside an item's rules, in its own words). Asking for uniform, following requests and confirming what you received are on the website for now.
- Times are in quarter hours, always up (Clock on at 07:03 says 07:15), a job card counts the day's lunch across its cards, My daily notes has an evening note as well as the morning one, Job docs opens the shared folders, and a public holiday or an RDO is said above the clock.
- Home opens with no signal, on the copy kept from last time.
- Sign out, which forgets everything kept on the phone.

Still on the website until AccurateHR's mobile contract (`scripts/test-mobile-contract.mjs`) lists their routes: company news, Everyone today, the calendar, Forgot PIN, the other-leave choices when approving leave that goes short, asking for uniform with its requests list and confirming receipt, and postponing, moving and visit notes on a booking. Also still to be built: the week's history, sending photos, voice messages and documents in Chat (and replies, reactions, new chats and groups).

## Trying it on an Android phone

No store account is needed.

1. On GitHub, open the **Actions** tab, choose **Android build**, then **Run workflow**. Choose `production` (your real company) or `staging`.
2. When the run finishes, download the file under **Artifacts** and unzip it. Inside is `app-release.apk`.
3. Send the file to the phone and open it. Android asks once to allow installing from that source.

The staging build installs beside the production one as "AccurateHR (staging)".

Every build has its own number: the one at the end of the file's name under Artifacts (`AccurateHR-production-57`). The bottom of the More tab says which build is on the phone, with the commit it was made from: "Version 0.1.0 · build 57 (1a2b3c4)". Android also uses the number to know a newer build from an older one.

An iPhone cannot install an app this way. iPhone builds need the Apple Developer account (next section).

## Trying it on an iPhone

An iPhone app is signed through an Apple Developer account (about US$99 a year) and installed through TestFlight, Apple's testing app. No Mac is needed: the build runs on Expo's servers (EAS Build), started from the **iPhone build** workflow on GitHub.

One-time setup:

1. Enrol at developer.apple.com/programs. A company account needs a D-U-N-S number and can take a few days.
2. Make a free account at expo.dev. On a computer with Node, from this folder run `npx eas-cli login`, then `npx eas-cli init`. It prints a project id: paste it into `EAS_PROJECT_ID` at the top of `app.config.js` and commit.
3. Run `npx eas-cli build --platform ios --profile production` once by hand. It asks for the Apple login and makes the certificate, the App ID (`co.accuratehr.app`) and the provisioning profile itself. Let it also set up push notifications when it offers.
4. In App Store Connect (appstoreconnect.apple.com) make a new app with that bundle ID. Copy its numeric Apple ID into `ascAppId` under `submit.production.ios` in `eas.json`. Run `npx eas-cli submit --platform ios --profile production` once by hand; it offers to make the App Store Connect API key it uses from then on.
5. On expo.dev, make an access token (Account settings, Access tokens) and save it on GitHub as the secret `EXPO_TOKEN`.
6. In App Store Connect, under TestFlight, add testers (by email, or a public link). They install TestFlight from the App Store, then the app from your invite.

After that: Actions tab, **iPhone build**, **Run workflow**. About 20 minutes later the build is in TestFlight (Apple takes a few more minutes to process it first). A TestFlight build lasts 90 days. The staging app has its own bundle ID, so it needs its own App Store Connect app (steps 3 and 4 again with `--profile staging`) before the workflow can send it.

No iPhone or Mac to hand: the **iPhone simulator** workflow (Actions tab) builds the app on GitHub's Mac with no Apple or Expo account, opens it in a simulator, fails if it closes on opening, and gives a picture of what opened and a zip of the app. Upload that zip to a browser simulator such as Appetize.io to click through the app on a PC. It is for checking layout and flow only: it cannot be installed on a real iPhone, and it cannot test the camera, Face ID, voice recording or notifications.

Notifications from the Worker on an iPhone: the app registers its token (`src/lib/push.ts`, `platform: "ios"`) only in a build that asks for it, because the Worker can send to an iPhone only once it holds the Apple account's push key (AccurateHR's README, "push": `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_TOPIC`). Tick **push** when running "iPhone build", or for a build made by hand put `"pushIos": true` in `build-info.json`. A build without it says under More that notifications are not switched on yet. Not yet tried on a real phone. Everything else is the same code as Android.

The clock on the lock screen (iPhone only): while someone is on the clock, a card on the lock screen, and in the Dynamic Island and on a paired Apple Watch, says what they are on and since when, with a timer that counts by itself; tapping it opens the app. It is a Live Activity, drawn by Expo's own `expo-widgets` (no Swift of the app's own), and it is in a build only when asked for: tick **lock_clock** when running "iPhone build" or "iPhone simulator". It adds a second small target to the app (`co.accuratehr.app.ExpoWidgetsTarget`, in the app group `group.co.accuratehr.app`), so the first build with it has the Apple account sign that target: if the workflow stops asking for credentials, run `npx eas-cli build --platform ios` once by hand and let it make them. Apple takes the card down 8 hours after it starts, and it is changed or taken down only while the app is open (a person clocked off by the office keeps the card until they next open the app). Every other build, and Android, keep the notification. Not yet tried on a real phone.

Marking up a plan (iPhone and iPad only): in More → Shared documents, pressing a PDF or a picture offers **Mark up and send to a chat** to someone who can send in a chat. Apple's own markup tools (pen, highlighter, text, shapes, ruler) draw on a copy, and the copy goes into the chat picked. The Dropbox original is never changed (the link only reads). This is the app's first native code of its own: a small Swift module in `modules/plan-markup`, which only the iPhone build includes. It compiles and the app opens with it in the "iPhone simulator" workflow; it is not yet tried on a real phone.

Siri, Spotlight and the Action button (iPhone and iPad only): "Clock on with AccurateHR", "Clock off with AccurateHR", "Raise a PO with AccurateHR" and "Report a hazard with AccurateHR" (or "in AccurateHR"), and the same four in Spotlight, the Shortcuts app and on the Action button, with nothing to set up. **Each one only opens the app at a screen**: clock on and clock off open Home, where Start (behind the safety checks) and Finish are; raise a PO opens purchase orders for a level that can raise one; report a hazard opens the form for a level with safety reports. Anyone else, and anyone signed out, lands on Home; the app lock still comes first. The Swift is `plugins/siri/AppShortcuts.swift`, put into the app's own target by `plugins/siri-shortcuts.js`, and it is in a build only when asked for: tick **siri** when running "iPhone build" or "iPhone simulator". It needs no extra signing. Not yet tried on a real phone, so how well Siri hears the app's name is not yet known.

Site tags: a phone tapped on a sticker at a site opens the app on that job (`src/app/tag/[id].tsx`). Every build opens `accuratehr://tag/<id>`. A build made with `SITE_TAG_LINKS=1` also claims the tag's web address (`https://<the app's address>/tag/<id>`), which is what a sticker holds: make one only once the Worker's `IOS_APP_ID` and `ANDROID_APP_CERTS` settings are in (Apple and Android check the claim against a file the Worker serves) and the app's id has the Associated Domains capability. Until then a tap opens the Field view in the phone's browser. Not yet tried on a real phone.

## Working on it

```bash
npm install
```

```bash
npm run check
```

```bash
npx expo start
```

The app shares its rules with the web app. They are copied from the AccurateHR repo, never written twice:

```bash
npm run sync:shared -- ../AccurateHR
```

See `CLAUDE.md` for the rules of the project.
