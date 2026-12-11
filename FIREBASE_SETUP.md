# Live Two-Phone Sync with Firebase (Free, 2-Minute Setup)

PillPop works immediately in **Local Preview Mode** (you can test both partners in one browser), and connects to **Firebase Firestore** (100% free Spark plan) so both of your phones stay synced in real time!

## Step 1: Create a Free Firebase Project
1. Go to [console.firebase.google.com](https://console.firebase.google.com/) and sign in with Google.
2. Click **Add project** → name it `pillpop` → turn off Google Analytics (optional) → **Create project**.

## Step 2: Enable Firestore Database
1. In the left sidebar, click **Build → Firestore Database**.
2. Click **Create database** → choose **Start in test mode** → pick a nearby location → **Enable**.

## Step 3: Get Your Web App Config
1. Click the **Web icon (`</>`)** on your project overview page.
2. Name the app `PillPop` and click **Register app**.
3. Copy the `firebaseConfig` object — it looks like:
   ```json
   {
     "apiKey": "AIzaSy...",
     "authDomain": "pillpop-xxxxx.firebaseapp.com",
     "projectId": "pillpop-xxxxx",
     "storageBucket": "pillpop-xxxxx.appspot.com",
     "messagingSenderId": "123456789",
     "appId": "1:123456789:web:abcdef"
   }
   ```

## Step 4: Paste It into PillPop
**Option A (Permanent — best before deploying to Netlify/GitHub Pages):**
Paste those values into `src/firebase-config.js` so both phones connect automatically!

**Option B (Right inside the app):**
Open PillPop → tap **☁️ Connect Firebase** (on the welcome screen, inside **💑 Couple**, or inside **⚙️ Settings**) → paste your `firebaseConfig` → tap **Save & Connect Firebase 🟢**.

## Step 5: Pair Both Phones!
1. On **your phone**: enter your name, pick **No pills for me 💌**, and tap **Create My Profile & Couple Code**.
2. Tap **Copy Partner Invite Link 🔗** and text it to your boyfriend.
3. On **his phone**: he opens the link (the 6-character code fills in automatically!), enters his name, picks **Yes, 2× a day 💊**, and taps **Join Couple & Start 💕**.

Now whenever he pops a pill on his phone, **his mission appears live on your phone**, and both of you track your own water & weekly sports!
