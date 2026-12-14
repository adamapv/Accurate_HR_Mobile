// One app, two builds: production talks to app.accuratehr.co; APP_ENV=staging makes a separate "AccurateHR (staging)" app that talks to staging.accuratehr.co and
// installs beside the real one. The address the app talks to is fixed at build time and never typed in by a person.
const fs = require('fs');
const path = require('path');
const staging = process.env.APP_ENV === 'staging';
// Every build has its own number, so the More tab can say exactly which one is on a phone. The Android build on GitHub passes its run number (the same number as in
// the name of the file it makes) and the commit it was built from; a build made any other way is "dev".
// The iPhone build runs on Expo's servers, which do not see this computer's environment, so its workflow writes the same two values into build-info.json (never committed).
let info = {};
try { info = JSON.parse(fs.readFileSync(path.join(__dirname, 'build-info.json'), 'utf8')); } catch { /* no such file: a build made another way */ }
const build = Number(process.env.BUILD_NUMBER || info.build) || 0;
const commit = String(process.env.BUILD_COMMIT || info.commit || '').slice(0, 7);
// This project's id on expo.dev, filled in once by `npx eas-cli init` (see "Trying it on an iPhone" in README.md). Only the iPhone build needs it.
const EAS_PROJECT_ID = 'd43b80a7-2246-456a-af38-12ed955c55e8';
// The Expo account (team) that owns it: Expo needs it named when the project belongs to a team and not to the person logged in.
const EAS_OWNER = 'adsymacks-team';

// Push notifications need Firebase's file, and the file names one app (co.accuratehr.app), so only the production build takes it: the staging app has another package name,
// and a build whose package the file does not name fails. Kept out of the repo (it is public): the Android build workflow writes it from a secret, and a phone's own copy may
// sit beside this file.
// Site tags: a phone tapped on a sticker opens the app at its job. The app always opens accuratehr://tag/<id>; it claims the web address
// (https://<the app's address>/tag/<id>) only in a build made with SITE_TAG_LINKS=1, because Apple and Android each check the claim against a file the
// Worker serves once its IOS_APP_ID and ANDROID_APP_CERTS settings are in, and the iPhone build needs the Associated Domains capability on the app's id.
const tagLinks = process.env.SITE_TAG_LINKS === '1';
const appHost = staging ? 'staging.accuratehr.co' : 'app.accuratehr.co';
// The lock-screen clock card (a Live Activity) is in an iPhone build only when it is asked for (IOS_LOCK_CLOCK=1, or "lockClock" in build-info.json, which
// the iPhone workflows write): it adds a second small target to the app, with its own bundle id and an app group that the Apple account has to sign,
// so every other build is exactly as it was.
const lockClock = process.env.IOS_LOCK_CLOCK === '1' || info.lockClock === true;
// Siri, Spotlight and the Action button ("clock on", "raise a PO", "report a hazard"): a little Swift put into the iPhone app by plugins/siri-shortcuts.js,
// only in a build that asks for it (IOS_SIRI=1, or "siri" in build-info.json, which the iPhone workflows write). Each shortcut only opens a screen.
const siri = process.env.IOS_SIRI === '1' || info.siri === true;
const scheme = staging ? 'accuratehr-staging' : 'accuratehr';
// Notifications from the Worker on an iPhone: the app registers its token only in a build that asks (IOS_PUSH=1, or "pushIos" in build-info.json, which the
// iPhone build workflow writes), because the Worker can send to it only once it holds the Apple account's push key.
const pushIos = process.env.IOS_PUSH === '1' || info.pushIos === true;
const iosId = staging ? 'co.accuratehr.app.staging' : 'co.accuratehr.app';
const hasPush = !staging && fs.existsSync(path.join(__dirname, 'google-services.json'));

module.exports = {
  expo: {
    name: staging ? 'AccurateHR (staging)' : 'AccurateHR',
    slug: 'accuratehr',
    ...(EAS_PROJECT_ID ? { owner: EAS_OWNER } : {}),
    version: require('./package.json').version,
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme,
    userInterfaceStyle: 'dark',
    backgroundColor: '#0A0A12',
    ios: { bundleIdentifier: iosId, supportsTablet: true, buildNumber: String(build || 1),
      // The app uses only the phone's own encryption (HTTPS), which Apple treats as exempt; this answers its export question for every upload.
      config: { usesNonExemptEncryption: false },
      ...(tagLinks ? { associatedDomains: [`applinks:${appHost}`] } : {}),
      // An iPad runs the app as itself, in any direction (Apple expects that for multitasking); a phone stays upright (orientation above). The app is one centred column either way.
      infoPlist: { 'UISupportedInterfaceOrientations~ipad': ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'] } },
    android: {
      package: staging ? 'co.accuratehr.app.staging' : 'co.accuratehr.app',
      versionCode: build || 1,
      // The push service's own file (Firebase): notifications from the Worker reach the phone only in a build that has it.
      ...(hasPush ? { googleServicesFile: './google-services.json' } : {}),
      ...(tagLinks ? { intentFilters: [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: appHost, pathPrefix: '/tag/' }], category: ['BROWSABLE', 'DEFAULT'] }] } : {}),
      adaptiveIcon: { backgroundColor: '#3DA9E6', foregroundImage: './assets/images/android-icon-foreground.png' },
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      // The camera is used only for a photo (a checklist item, a chat, a card to scan); the app never reads the phone's photo library and never films.
      // Its microphone setting is left alone on purpose: switching it off here takes the microphone away from the whole app, and voice messages need it.
      ['expo-image-picker', { cameraPermission: 'AccurateHR uses the camera to take a photo for a checklist item.', photosPermission: false, microphonePermission: 'AccurateHR uses the microphone to record a voice message in a chat.' }],
      // The microphone is used only while a voice message is being recorded in a chat; nothing records or plays in the background.
      ['expo-audio', { microphonePermission: 'AccurateHR uses the microphone to record a voice message in a chat.', enableBackgroundRecording: false, enableBackgroundPlayback: false }],
      // The app lock asks the phone who is holding it; the app never sees a face or a fingerprint.
      ['expo-local-authentication', { faceIDPermission: 'AccurateHR uses Face ID to unlock the app when you have switched the app lock on.' }],
      // A notification stays up while someone is on the clock, and the Worker's notifications are shown by the phone itself; nothing is done in the background, so background remote notifications are off.
      ['expo-notifications', { color: '#5468FF', enableBackgroundRemoteNotifications: false }],
      // The fall gauge reads only which way is down (the accelerometer), which needs no permission; the motion and fitness permission is left out on purpose.
      ['expo-sensors', { motionPermission: false }],
      ...(lockClock ? [['expo-widgets', { bundleIdentifier: `${iosId}.ExpoWidgetsTarget`, groupIdentifier: `group.${iosId}`, widgets: [] }]] : []),
      // "AccurateHR" is said aloud as two words, so Siri is given it that way as well.
      ...(siri ? [['./plugins/siri-shortcuts', { scheme, spoken: ['Accurate HR'] }]] : []),
      ['expo-splash-screen', { backgroundColor: '#0A0A12', image: './assets/images/splash-icon.png', imageWidth: 120 }],
    ],
    extra: { push: hasPush, pushIos, lockClock, apiUrl: staging ? 'https://staging.accuratehr.co' : 'https://app.accuratehr.co', env: staging ? 'staging' : 'production', build, commit, ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}) },
  },
};
