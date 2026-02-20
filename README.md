<div align="center">
  <h1>🌟 LazyCal</h1>
  <p>A smart, AI-powered scheduling and calendar application wrapped beautifully for Android.</p>
</div>

## ✨ Features
- **AI-Powered:** Integrates with Gemini AI to intelligently understand and manage your routines.
- **Cross-Platform Foundation:** Built with React & Vite for lightning-fast web performance.
- **Native Android App:** Wrapped with Capacitor, giving you a real native APK that you can install directly on your phone.

## 🚀 Getting Started Locally

### Prerequisites
- [Node.js](https://nodejs.org/) installed
- [Android Studio](https://developer.android.com/studio) (if you want to build the Android APK)

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/Arvi23/LazyCal.git
   ```
2. Navigate into the directory and install dependencies:
   ```bash
   cd LazyCal
   npm install
   ```
3. **Environment Variables**: Create a `.env.local` file in the root directory and add your API keys (e.g., Gemini API key).

## 🛠️ Building the Android App (The Easy Way)

We have included a highly automated PowerShell script to make building the Android APK completely painless! You don't need to fight with Android Studio file locks or Path variables. 

Just run this from your terminal:

```powershell
.\build.ps1
```

**What `build.ps1` does automatically for you:**
1. 🔍 Auto-discovers your Java/Android Studio installation setup.
2. 📦 Runs `npm install` and compiles your frontend (`npm run build`).
3. 🔄 Syncs your compiled web assets to the native Android project via Capacitor.
4. 🧠 Intelligently checks if Android Studio is open (and launches it if needed).
5. ⚙️ Compiles your `debug.apk` in the background using Gradle.
6. 📂 Opens the output folder automatically so you can immediately grab your new APK!

## 💻 Web Development
To run the web version locally in your browser with hot-reloading:
```bash
npm run dev
```

---
*Built with ❤️ utilizing React, Vite, Capacitor, and Tailwind CSS.*
