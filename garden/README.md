# Bloom Garden

A calm 3D garden that grows every day you keep your word. Built as an iPhone web app (install it to your home screen) with three.js.

## The rules

| Mon–Sat | Sunday (rest and reflection) |
|---|---|
| Up by 5:00 | Up by 5:00 |
| Morning workout (Legs → Push → Pull, then repeat) | Groceries at Jumbo |
| Ate clean (ticks itself from the Food log) | Reflect on the week (a short journal) |
| Meditate | Take a walk |
| KZBB sales (target rises, see below) | |
| In bed by 22:00 | In bed by 22:00 |

- **Every task you tick earns a seed packet.** Tap to tear it open and the flower plants itself in the garden's beds, in a spiral around the house path, so you never have to plant 100 daisies by hand. Each task has its own flower: workout = red poppy, clean = daisy, meditate = lavender, KZBB = sunflower, Jumbo = cornflower, reflect = foxglove, walk = wild tulip, sleep = moonflower.
- **Rarity:** common 70%, rare 22% (a different colour), epic 7% (a flower that glows softly at night) and legendary 1% (a crystal flower or a golden tree that you place yourself). Garden → Collection shows what you have found. The roll is fixed per task and day, so reloading does not reroll it.
- **Sleep:** "In bed by 23:00" counts from 5 Dec 2026 (older days stay won). Moonflowers glow at night, and every night you slept on time adds fireflies to the evening garden.
- **The sale moment:** ticking 2+ KZBB sends golden light and sparks over your sunflowers before the packet opens.
- **Your story:** Garden → Your story plays a timelapse from Day 1 to today (seasons, storms, the house growing). "Save as video" records it for Photos or sharing (MP4 on iPhone, WebM elsewhere).
- **Winning a day** (all tasks done) unlocks a landmark: birch, boulders, elderflower bush, oak, stone lantern, pine, bench and cherry blossom. Every 5th won day brings a lily pond and every 10th a waterfall.
- **The house** grows with your total won days: a plot, then a cottage at 3, a porch at 7, a chimney and fence at 14, a second wing at 30, a greenhouse at 60 and a tower at 100. It never shrinks.
- **A missed day takes nothing away.** Only the streak resets. A day with zero tasks done brings a storm the next day (rain, lightning, thunder). Win that day and the sky clears with a rainbow.
- **Seasons follow the calendar.** Spring brings cherry blossom and falling petals, summer is green and golden, autumn turns the trees yellow and orange with falling leaves, and winter brings snow and bare branches. You can preview a season under Garden → Season.
- **Sound:** every sound is generated in code: wind, birds by day, crickets at night, the waterfall and pond getting louder as you walk closer, rain, thunder, and a chime when you plant something or win the day. It can be switched off under Garden → Sound. On iPhone, the silent switch mutes it.
- You can fix the last 7 days if you forgot to tick something.

## The 12-week challenge (16 Dec 2026 – 10 Mar 2027)

- **Strength:** a step up every 3 weeks, hit with an 8-rep heavy set. Incline DB press 34 → 36 → 38 → 40 kg. Leg press 160 → 170 → 180 kg, then 180 kg on all 3 sets (the machine goes up in 10 kg). Pull-ups: 8 bodyweight reps → +2.5 → +5 → +10 kg. Each step raises a standing stone in your stone circle, 12 in total.
- **KZBB:** counted with − / + on Today. The weekly target is the daily rate × 6 work days, and the rate starts at 1.5 a day and rises 0.2 every week to 3.7 (the floor is 3). The daily task ticks itself at the rounded daily rate: 2 a day at first, then 3 from week 6 and 4 from week 11.
- **Urgent callback slots:** tap the 9:00 to 10:30 slots you filled. The target is 2 a morning, then one more every 3 weeks (up to 5).
- **Rewards:** hitting a weekly KZBB target gives a beehive and a weekly slots target gives a birdhouse. Both place themselves in the flowerbeds. All 12 stones plus 3+ KZBB a day in the final week raise the monument in the middle of the circle.
- Progress → 12-week challenge shows every step, a week-by-week KZBB chart with the target line, and your totals. The workout log shows your next step under each challenge lift. Change the numbers in `src/data/challenge.ts`.

## Food

- The Food tab tracks calories and protein per meal (breakfast, lunch, dinner, snacks). The default target is 3,000 kcal and 150 g protein (a lean bulk at 83 kg, 186 cm, training 6× a week). Change it under Food → Targets.
- Add food from: recent foods, home-cooked plate estimates (stamppot, bolognese and so on, in 0.75×/1.5× portions), basic foods per 100 g, your own foods, **Quick add** (type the numbers), **saved meals** (one tap), or **Scan barcode**, which looks the product up in Open Food Facts and needs the camera and internet.
- From 21 Dec 2026, **Ate clean ticks itself** when the day lands within ±10% of the calorie target with at least 90% of the protein target.
- The morning weigh-in shows a 7-day average and the weekly trend, with advice on whether to adjust the calories.

## Sales

The Sales tab holds the KZBB counter, the six urgent callback slots, this challenge week's progress, the week-by-week KZBB chart and the last two weeks. Today shows KZBB as a status line that links here.

## Workouts

Edit `src/data/config.ts` (`WORKOUTS`) to change exercises. Every exercise has 3 sets, and you log kg and reps for each. The last session is shown as placeholders so you know what to beat. The Progress tab charts estimated 1RM, top weight or total reps.

## Controls

- **iPhone:** drag on the left side of the screen to walk (joystick) and on the right side to look around, or just tap a spot on the ground to walk there. The view button (top right) cycles through first person, third person and the bird's-eye view (drag to pan, +/− to zoom).
- **Menu:** the arrow on the left edge opens the sidebar: Today, Workout, Food, Sales, Progress and Garden. "Garden view" at the bottom closes it.
- **Character:** Garden → Your character. Pick from five original looks, seen in third person: The Gardener, Storm Captain, Thunder Monk, Shadow Knight or Gym King.
- **Desktop:** WASD or the arrow keys, drag to look, Shift to walk faster.

## Data

Everything is stored on the device (localStorage). Use **Garden → Save backup** now and then.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173, also reachable from your phone on the same Wi-Fi
npm run build    # static site in dist/
```

## Put it on your iPhone

The build is a static site, so any static host works:

1. **GitHub Pages:** the workflow in `.github/workflows/garden-pages.yml` builds and deploys it. Enable it under *Settings → Pages → Source: GitHub Actions*. GitHub Pages needs a public repo, or GitHub Pro for a private one.
2. **Netlify Drop (no account setup needed):** run `npm run build`, then drag the `dist` folder onto https://app.netlify.com/drop.

Then open the URL in Safari, tap **Share → Add to Home Screen**, and open it from the icon. It runs full-screen and works offline.
