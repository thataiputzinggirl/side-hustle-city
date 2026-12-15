# Side Hustle City

A bright 3D open-world city driving game that runs in your browser, on a computer or a phone. There's no crime in it at all. You win by working your way up through city jobs: pizza deliveries, taxi rides and package runs.

### [Play it free in your browser](https://thataiputzinggirl.github.io/side-hustle-city/)

Nothing to download or install. On a phone, the touch buttons show up on their own.

Made by **Tracy, That AI Putzing Girl**. I designed AI products inside Google and DeepMind, and now I teach everyday people how to use AI for themselves. Follow along on [YouTube](https://www.youtube.com/@thataiputzinggirl), [TikTok](https://www.tiktok.com/@thataiputzinggirl) and [Instagram](https://www.instagram.com/thataiputzinggirl), or get my AI tips in [my newsletter](https://www.thataiputzinggirl.com/newsletter).

| | |
| --- | --- |
| ![Title screen](docs/screenshots/title.jpg) | ![Driving downtown in the day](docs/screenshots/day.jpg) |
| ![Driving at dusk](docs/screenshots/dusk.jpg) | ![A pizza delivery in progress](docs/screenshots/job.jpg) |

## How it was made

I built this with Claude Code from one prompt. The first version took about 23 minutes, and Claude play tested it itself from the first job to the win screen. Then I did one polish round: I pasted in a few screenshots of the look I wanted and asked Claude to match the style and detail of the cars, buildings, people and streets. That took about 19 more minutes. I didn't write any of the code myself.

Here's the exact prompt I used:

```text
Build me a 3D open-world city driving game that runs in a web browser, called Side Hustle City. It should feel like a big open-world city game, but with no crime at all: no stealing cars, no weapons, no fighting, no gangs, no drugs, and nobody ever gets hurt. You win by working your way up through city jobs.

How it plays:
- You start with a beat-up car and $0 in the first district of the city.
- Job markers sit around the map: pizza deliveries, taxi rides and package runs. Drive into a marker to start a job. Each job has a pickup, a drop-off and a timer, with an arrow and a minimap that guide you.
- Finishing a job pays cash and stars, with a bonus for being fast and for not crashing.
- Cash buys faster cars at a car lot. Stars unlock new districts: downtown first, then a beach strip, then the hills.
- Once every district is unlocked, one final job shows up: get the mayor to the stadium before the big game starts. Finishing it wins the game with a "You made it" screen and your total earnings.
- Police only care about traffic. Speeding past a police car or crashing into things gets you a ticket that costs money. There are no chases.
- There's a day and night cycle, traffic cars on the roads, and people on the sidewalks who hop out of the way.

How it looks and sounds:
- Bright, stylized low-poly look, with everything built from code: no downloaded images, models, fonts or music.
- Engine sounds and a simple music loop made with Web Audio.
- Use original names only. Nothing named after or copied from GTA or any other existing game, brand or real city.

Controls:
- Keyboard: WASD or arrow keys to drive, Space to brake, M for the map.
- On phones and tablets: on-screen touch buttons for steering, gas and brake.
- A title screen with a Play button and a controls card. Progress saves in the browser, so players can come back later.

How to build it:
- Plain HTML, CSS and JavaScript in this folder, with Three.js loaded from a CDN and no build step, so the whole folder can be put on GitHub Pages as it is.
- Keep the code in small files, one per part of the game (car, city, jobs, police, shop, sound, controls, saving).
- Start a local server and play test it yourself in a browser, at desktop size and at phone size. Fix every console error, and make sure a full run works from the first job to the win screen.
- When you're done, tell me how to open and play it, list what you built, and suggest what you'd improve next.
```

## Make your own version

**The easy way.** Open Claude Code and paste this in:

```text
Install the skill from https://github.com/thataiputzinggirl/side-hustle-city into my ~/.claude/skills folder, then use it to build me my own version
```

Claude downloads the skill in [`skills/side-hustle-city-builder`](skills/side-hustle-city-builder/SKILL.md), asks you what to name your game and what to change (the jobs, the cars, the look), then builds and play tests a fresh copy for you. Claude Code needs a paid Claude plan.

**The do-it-yourself way.** Copy the prompt above into Claude Code in an empty folder, and change whatever you like first.

**Just want the files?** Click the green Code button on this page, then Download ZIP.

## How to play

- Start with the Rustbucket and $0 in Maple Flats.
- Drive into a glowing marker (orange pizza, yellow taxi, blue package) to take a job. Follow the arrow over your car and the light beacon to the pickup, then the drop-off. Slow down to stop inside each beacon.
- Finishing pays cash and 1 to 3 stars: 1 for the job, +1 for finishing with at least 35% of the time left, +1 for no crashes.
- Stars open districts: Brightline Downtown at 6, Sunbay Strip at 15, Cedar Hills at 26. Later districts pay more.
- Cash buys faster cars at Lucky Lugnut Motors (the purple $ marker in Maple Flats).
- The speed limit is 45 mph everywhere. Speeding within sight of a police car, or crashing where police can see it, costs a ticket. No chases.
- Once every district is open, the mayor waits at City Hall (gold marker). Get them to the stadium before kickoff to win.
- Progress saves in the browser automatically.

Graphics: the title screen has a Graphics button. High (the default on computers) adds bloom on lights, sharper shadows, more people and parked cars. Low (the default on phones) runs faster. Add `?quality=low` or `?quality=high` to the address to force one.

Controls: WASD or arrow keys to drive, Space for the handbrake, M for the map. On phones and tablets, on-screen buttons appear: steering on the left, GAS and BRAKE on the right (hold BRAKE to reverse).

## Run it on your computer

The game uses JavaScript modules, so it has to be served by a web server. Double-clicking `index.html` won't work. In Terminal, inside the game folder:

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765 in Chrome, Safari or Firefox. The 3D engine (Three.js) loads from a CDN, so you need an internet connection.

To put your own copy online, upload the folder to a GitHub repository, then go to Settings, Pages, and choose the `main` branch, root folder. There's no build step.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page layout: HUD, title, car lot, map and win screens |
| `css/style.css` | All styling, including the phone layouts |
| `js/main.js` | Wires everything together, game loop, camera, screens |
| `js/config.js` | Districts, cars, prices, speed limit, day length |
| `js/city.js` | City layout, roads, sidewalks, ocean, special buildings, barriers, collision helpers |
| `js/buildings.js` | What stands on each block, and the building facades (windows, balconies, storefronts) |
| `js/nature.js` | Palms, street trees, pines and bushes |
| `js/props.js` | Street lamps, benches, bins, hydrants, bus stops, scooters |
| `js/textures.js` | Asphalt, concrete, grass, leaves and other textures, painted in code |
| `js/post.js` | Bloom, color grade and vignette for the High setting |
| `js/carmodel.js` | Car bodies: sedan, coupe, hatchback, SUV, sports car, convertible, box truck, police |
| `js/car.js` | The player's car and its driving physics |
| `js/controls.js` | Keyboard and touch input |
| `js/traffic.js` | Traffic and police cars |
| `js/pedestrians.js` | People on the sidewalks |
| `js/jobs.js` | Job markers, pickup and drop-off, pay, the mayor job |
| `js/police.js` | Tickets |
| `js/shop.js` | The car lot |
| `js/sound.js` | Engine, music and effects, all made with Web Audio |
| `js/daynight.js` | Sky, sun, golden hour, purple dusk, night, reflections |
| `js/hud.js` | On-screen display, minimap and city map |
| `js/save.js` | Saving to the browser |
| `js/util.js` | Shared helpers |

## Testing shortcuts

Add `?dev` to the address (for example `http://localhost:8765/?dev`) to expose `window.__shc` in the browser console: `__shc.goMarker()`, `__shc.goTarget()`, `__shc.stars(10)`, `__shc.money(500)`, `__shc.time(0.8)` for night. Add `?touch` to force the on-screen touch buttons on a computer.

## License and credits

MIT license, so you can copy it, change it and share it. Made by [That AI Putzing Girl](https://www.thataiputzinggirl.com/links) with Claude Code. If you build your own version, keep or drop the "Made with Claude Code by @thataiputzinggirl" line on the title and win screens, your call.

Side Hustle City is an original game. It isn't affiliated with or endorsed by Rockstar Games or Take-Two Interactive, and it uses no assets from any other game. Every building, car, person and sound is made in code.
