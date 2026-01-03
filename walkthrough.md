# LazyCal Build Walkthrough

Since the `npm` command is not available in the agent's environment, you will need to run the build commands in your standard command prompt (CMD) or PowerShell where Node.js is configured.

## Prerequisites
- Node.js installed (with `npm`).
- Android Studio installed.

## Step 1: Install Dependencies
Open your terminal in the `LazyCal` directory and run:

```powershell
npm install
```

## Step 2: Build the Web App
Compile the React application into static files (creates a `dist` folder):

```powershell
npm run build
```

## Step 3: Sync with Capacitor
Copy the build assets to the Android project:

```powershell
npx cap sync
```

## Step 4: Build APK in Android Studio
Open the Android project:

```powershell
npx cap open android
```

1. Wait for Gradle sync to finish (bottom right status bar in Android Studio).
2. Go to **Build** > **Build Bundle(s) / APK(s)** > **Build APK(s)**.
3. Once finished, a popup will appear. Click **locate** to find your `.apk` file.
4. Transfer this APK to your Android device to install.

## Changes Made
- Refactored project to use `src/` directory.
- Configured **Tailwind CSS** locally (removed CDN).
- Configured **Vite** for React + TypeScript.
- Updated [index.html](file:///c:/Users/carpa/Desktop/LazyCal/index.html) entry point.
