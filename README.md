# Prediction Bot — Setup Guide

## Quick start

1. **Install dependencies**
   ```
   npm install
   ```

2. **Create a Discord bot**
   - Go to https://discord.com/developers/applications
   - New Application → Bot → Reset Token → copy token
   - Enable "applications.commands" scope + "bot" scope
   - Bot permissions: Send Messages, Use Slash Commands, Embed Links
   - Invite the bot to your server using the OAuth2 URL

3. **Set your token**
   Create a `.env` file (or set environment variable):
   ```
   DISCORD_TOKEN=your_token_here
   ```
   Then in bot.js, add at the top:
   ```js
   require('dotenv').config()
   ```
   (and `npm install dotenv`)

4. **Run the bot**
   ```
   node bot.js
   ```

---

## Commands

| Command | Who | What it does |
|---|---|---|
| `/addmatch` | Admins | Creates a new match with prediction buttons |
| `/result` | Admins | Sets the winner and awards points automatically |
| `/leaderboard` | Everyone | Shows top 10 with points + accuracy |
| `/mypicks` | Everyone | Shows your personal prediction history |
| `/openpicks` | Everyone | Lists open matches you can still predict |

---

## How it works

1. Admin runs `/addmatch Lakers Celtics NBA`
2. Bot posts an embed with **Lakers wins** / **Celtics wins** buttons
3. Members click their pick (they can change it before lock)
4. Admin runs `/result 1 a` when Lakers win
5. Bot automatically: awards 10 pts to correct predictors, updates streaks, updates leaderboard

---

## Point system

- Correct prediction = **+10 points**
- Wrong prediction = **+0 points**
- Streak tracker — 🔥 shown on leaderboard for 3+ win streaks
- Accuracy % tracked per player

---

## Hosting (free)

You can host for free on **Railway** or **Render**:
- Push this folder to a GitHub repo
- Connect Railway/Render to the repo
- Set `DISCORD_TOKEN` as an environment variable
- Done — bot runs 24/7
