# AeroSentry - React Native (plain command line, no Expo)

The same app as the Expo version, built as a normal React Native CLI project (React Native 0.88.1).
It talks only to the AeroSentry backend (`/api/v1`).

## Libraries that replace Expo
| Need | Library |
|---|---|
| login token (encrypted) | `react-native-keychain` |
| delete face pictures | `react-native-fs` |
| siren sound | `react-native-sound` (file: `android/app/src/main/res/raw/siren.wav`) |
| HLS backup video | `react-native-video` |
| face camera | `react-native-vision-camera` (+ `react-native-nitro-modules`, `react-native-nitro-image`) |
| "Use my location" | `@react-native-community/geolocation` |
| icons | `react-native-vector-icons` |
| MJPEG video, detection preview | `react-native-webview` |

## Run on Android
```bash
npm install
cd android
JAVA_HOME=$(/usr/libexec/java_home -v 21) ANDROID_HOME=~/Library/Android/sdk \
  ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a      # first build is slow (about 30 minutes)
adb install -r app/build/outputs/apk/release/app-release.apk
```
Live reload while coding: `npm start` (Metro), then `npm run android`.

## Server address
Type it in the app (bottom of the sign-in screen), for example `http://192.168.0.20:5078`.
Phone on USB: `adb reverse tcp:5078 tcp:5078` (also 8888, 8889, 8189 for video) and use `http://127.0.0.1:5078`.
The default (`src/config.js`) is `http://10.0.2.2:5078`, which only works in the Android emulator.

## Not done / differences from the Expo version
- Only Android is built and tested. iOS has the native project but has not been built.
- "Test Stream" shows the delay but not the picture size.
- The face camera preview is not mirrored.
