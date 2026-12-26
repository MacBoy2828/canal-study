# Canal Study

Offline flashcards for learning any language pair — Spanish → English, Dutch → Persian, or whatever you need.

Everything stays on your phone. No account. No cloud.

## What you can do

- **Study** — flip cards, then swipe or tap Correct / Wrong; a ring shows today's progress toward your daily goal, with a summary when you reach it; "Review hard words" runs a short round of the words you miss most  
- **Add** — quickly enter new words (keyboard stays open for the next one)  
- **Cards** — browse and edit your active deck; switch to **Archive** at the top to see cards moved there after enough correct answers, and restore them anytime  
- **Progress** — today's cards, accuracy and time; your streak (one missed day a week is covered by a freeze) and a calendar of study days; 30-day charts; badges; per-pair counts; your hardest words, with a button to review them now  
- **Settings** — appearance (System / Light / Dark), language pairs, learning group, archive rule, daily goal, study modes, backup & import (JSON includes your study history), daily reminder (mentions your streak), updates  

Study mixes both directions (e.g. Spanish→English and English→Spanish) by default. Tap the direction button on Study to ask only one side for that pair (for example *Dutch → Persian* or *Persian → Dutch*); it applies to flashcards, multiple choice, typed answers and the hard-words review, from the next card. About **3 in 4** prompts are classic flashcards; about **1 in 4** are **multiple-choice** with four answers (when you have enough cards).

The look is *Still Water*: calm off-white (or deep green-black in dark mode), white cards and a teal accent, with the warm Canal amber on the streak and empty screens. Persian and other right-to-left text uses the Vazirmatn font.

## Screenshots

Add your screenshots into `docs/screenshots/` and they will show here:

| Study | Add | Cards |
| --- | --- | --- |
| ![Study](docs/screenshots/study.png) | ![Add](docs/screenshots/add.png) | ![Cards](docs/screenshots/cards.png) |

| Archive | Settings |
| --- | --- |
| ![Archive](docs/screenshots/archive.png) | ![Settings](docs/screenshots/settings.png) |

## Install (Android)

1. Open the latest [Release](https://github.com/MacBoy2828/canal-study/releases/latest).
2. Download **Canal-Study.apk**.
3. Allow install from that source if Android asks.
4. Open the app and create a language pair in **Settings**.

In-app **Check for updates** (Settings) looks at GitHub Releases for a newer APK.

## Updating without losing your cards

Your language pairs, cards, archive, and settings live in a local database on the phone (`canal-study.db`).

**Installing a newer Canal Study APK over the existing app does not wipe that data**, as long as you:

- Install the update **on top of** the current app (do not uninstall first)
- Keep using the same app id (`com.canalstudy.app`) — all official Canal Study releases do

Uninstalling the app, clearing app storage in Android settings, or installing a differently signed “same-looking” APK as a fresh install **will** remove local data.

## Daily reminder

In **Settings → Daily reminder**, turn on the switch and pick a time.

On Android you may also need to allow **Alarms & reminders** (exact alarms) so the notification can fire even when the app is closed. Canal Study will try to open that system screen when you enable the reminder.

## Tips

- Switch language pairs with the chips at the top of Study / Add / Cards / Archive.
- **Learning group:** Study works on a group of cards from each pair (Settings → Learning group: 10%, 25% or 50% of the pair's cards, at least 20). A card you get wrong comes back after about 5–8 other cards, then after about 15–20 once you get it right. Three right answers in a row make it *learned*: it leaves the group, the next waiting card takes its place, and it comes back for review after about 3, 7, 16, then 35 days. The Study screen shows how many cards are learning, waiting and learned.
- **Archive after correct answers** is how many times you must answer a card correctly before it goes to the Archive (all pairs). Cards you keep getting wrong stay in Study. Raising the number can bring some archived cards back; lowering it archives cards that already reach it.
- Manual **Restore** in Archive resets that card’s counters.

## Privacy

Canal Study stores cards and settings only on your device (SQLite). Reminders are local notifications — nothing is uploaded for study data.

## For developers

```bash
npm install
npx expo start
```

Android release APKs are built with GitHub Actions: **Actions → Release Android APK**. Optional **notes** become the GitHub Release text; commits between tags are added automatically.

See the workflow in `.github/workflows/release-apk.yml`.

## License

MIT — see [LICENSE](LICENSE).
