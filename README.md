# Side Hustle City

I asked Claude to build me a GTA-style city game with one rule: no crime. No stealing cars, no weapons, and nobody gets hurt. You just drive around a big, bright city and work your way up, one pizza delivery at a time.

Claude Code built the first version in under 45 minutes, and then I kept sending it notes until it looked and drove the way I wanted. I didn't write a single line of code for any of it.

### [Play it free in your browser](https://thataiputzinggirl.github.io/side-hustle-city/)

You don't have to download a thing, and it works on your phone too. The gas, brake and steering buttons pop up on their own.

Hi, I'm Tracy, That AI Putzing Girl. I designed AI products inside Google and DeepMind, and now I teach you how to use AI for yourself. Come hang out with me on [YouTube](https://www.youtube.com/@thataiputzinggirl), [TikTok](https://www.tiktok.com/@thataiputzinggirl) and [Instagram](https://www.instagram.com/thataiputzinggirl), or get my AI tips in [my newsletter](https://www.thataiputzinggirl.com/newsletter).

| | | |
| --- | --- | --- |
| ![The title screen](docs/screenshots/title.jpg) | ![Following the light beam to grab the pies on a night pizza run](docs/screenshots/pizza-pickup-night.jpg) | ![Dropping off a taxi rider downtown](docs/screenshots/taxi-ride.jpg) |
| ![Pulling up to the drop-off with the pizzas](docs/screenshots/pizza-dropoff.jpg) | ![Shopping for a faster car at Lucky Lugnut Motors](docs/screenshots/car-lot.jpg) | ![The city map with locked districts and job markers](docs/screenshots/city-map.jpg) |

## How I made it

I opened Claude Code, pasted in one prompt, and about 23 minutes later I had a whole game. Claude even play tested it itself, from the very first pizza all the way to the win screen.

Here's the exact prompt I used, so go ahead and steal it (the prompt, not a car):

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

Then came the glow up. I grabbed three screenshots of the look I wanted (a red convertible on a palm tree street, a purple sunset over the city, and a sidewalk with people and a scooter), pasted them into the same chat, and sent this:

```text
Let's keep going and enhance the visual style and detail of the cars, buildings, people and surroundings so they match the look and detail of the attached reference images.
```

About 19 minutes later, Claude had matched the colors and lighting from my screenshots and rebuilt the sky, the roads, the buildings, the cars and the people, checking its work against my references as it went. So all in, that's under 45 minutes of Claude building across two prompts.

And then I got picky. I found three more screenshots that looked even more realistic and sent this:

```text
can you double check the GTA-style game in this project, double check all the game logic, check all the driving mechanics, and really enhance the visual styling and detail of the cars, buildings, people, and surroundings to be the aesthetic style and detail as the attached references to make the game as ultra-realistic looking as possible.
```

After that I just played it and told Claude what bugged me, the same way you'd text a friend. The pickups were on the sidewalk, so I kept hopping the curb. The police cars didn't look like police cars. The green lights looked white in the daytime. The sun stopped before it touched the water. The buildings flashed at night, and people leapfrogged out of my way like they were in gym class. Claude tracked each one down and fixed it, and that's the version you're playing now. (These extra rounds came after the first 45 minutes.)

| The first version | After the glow up | Now |
| --- | --- | --- |
| ![The first version, with blocky cars and flat colors](docs/screenshots/before.jpg) | ![After the glow up, a purple sunrise over the city](docs/screenshots/after.jpg) | ![The game now, a red convertible on a palm tree street at sunset](docs/screenshots/now.jpg) |

Want to try it on your own version? Attach two or three screenshots of any look you love, a real city, a movie, a game, whatever, and send that same prompt. Claude uses them as a guide and draws everything in code, just like it did with mine.

## Want your own version?

The easiest way is to open Claude Code and paste this in:

```text
Install the skill from https://github.com/thataiputzinggirl/side-hustle-city into my ~/.claude/skills folder, then use it to build me my own version
```

Claude grabs the [skill](skills/side-hustle-city-builder/SKILL.md) from this page, asks what you want to call your game and what you'd like to change (the jobs, the cars, the whole vibe), and then builds it and tests it for you. Just a heads up, Claude Code needs a paid Claude plan (Pro or higher).

Rather do it yourself? Copy my prompt above into Claude Code in an empty folder, and change whatever you want first.

And if you just want the files, click the green Code button at the top of this page, then Download ZIP.

## How to play

- You start in Maple Flats with a beat-up car called the Rustbucket and $0 to your name.
- Slow down inside a glowing marker to grab a job. Orange is pizza, yellow is taxi and blue is packages. Follow the pink route on the map (and the arrow over your car) to the pickup and then the drop-off, and slow down so you actually stop inside each light beam.
- Every job pays cash and 1 to 3 stars. You get 1 for finishing, 1 more if you finish with at least 35% of the clock left, and 1 more if you don't crash.
- Stars open up new parts of the city: Brightline Downtown at 6, Sunbay Strip at 15 and Cedar Hills at 26. And the farther out you go, the better the pay.
- Cash buys faster cars at Lucky Lugnut Motors, the purple $ marker in Maple Flats.
- The speed limit is 45 mph everywhere. There are no cops at all until you open your second district, so you can make some easy money first. After that, speed, run a red light or crash while a police car is in view and the ticket comes right out of your cash. That's it, no chases.
- Once every district is open, the mayor's waiting for you at City Hall (the gold marker). Get them to the stadium before kickoff and you win.
- Your progress saves in your browser automatically, so you can pick up right where you left off.

**Controls:** WASD or the arrow keys to drive, Space for the handbrake and M for the city map. On a phone or tablet, steer with the arrows on the left and use GAS and BRAKE on the right. Hold BRAKE to back up.

**Graphics:** there's a Graphics button on the title screen. High is the default on computers and gives you glowing lights, sharper shadows and more people and parked cars. Low is the default on phones and runs faster. You can also add `?quality=low` or `?quality=high` to the end of the address.

## Run it on your computer

The game has to run from a little local web server, so double-clicking `index.html` won't work. Open Terminal inside the game folder and run this:

```bash
python3 -m http.server 8765
```

Then go to http://localhost:8765 in Chrome, Safari or Firefox. You'll need to be online, because the 3D engine (Three.js) loads from the internet.

Want your own copy online too? Upload the folder to a GitHub repository, then go to Settings, then Pages, and pick the `main` branch and the root folder. There's no build step, so that's really it.

## What's in each file

| File | What it does |
| --- | --- |
| `index.html` | Page layout: HUD, title, car lot, map and win screens |
| `css/style.css` | All styling, including the phone layouts |
| `img/billboard.jpg` | My billboard (please swap in your own face if you make your own version) |
| `js/main.js` | Wires everything together, game loop, camera, screens |
| `js/config.js` | Districts, cars, prices, speed limit, day length |
| `js/city.js` | City layout, roads, sidewalks, ocean, special buildings, barriers, collision helpers |
| `js/buildings.js` | What stands on each block, and the building facades (windows, balconies, storefronts) |
| `js/nature.js` | Palms, street trees, pines, hedges and flowers |
| `js/props.js` | Street lamps, benches, bins, hydrants, bus stops, scooters |
| `js/textures.js` | Asphalt, concrete, grass, leaves and other textures, painted in code |
| `js/post.js` | Contact shadows, motion blur, bloom and color grade for the High setting |
| `js/carmodel.js` | Car bodies: sedan, coupe, hatchback, SUV, sports car, convertible, box truck, police |
| `js/car.js` | The player's car and its driving physics |
| `js/controls.js` | Keyboard and touch input |
| `js/traffic.js` | Traffic and police cars |
| `js/signals.js` | Traffic lights that respond to who is waiting |
| `js/pedestrians.js` | People on the sidewalks, and how they get out of your way |
| `js/jobs.js` | Job markers, pickup and drop-off, pay, the mayor job |
| `js/police.js` | Tickets |
| `js/shop.js` | The car lot |
| `js/sound.js` | Engine, music and effects, all made with Web Audio |
| `js/daynight.js` | Sky, sun, golden hour, purple dusk, night, reflections |
| `js/lamplight.js` | Street lamp light at night |
| `js/hud.js` | On-screen display, minimap and city map |
| `js/save.js` | Saving to the browser |
| `js/util.js` | Shared helpers |

## Testing shortcuts

If you're tinkering, add `?dev` to the end of the address (like `http://localhost:8765/?dev`) and you get a few shortcuts in the browser console: `__shc.goMarker()`, `__shc.goTarget()`, `__shc.stars(10)`, `__shc.money(500)` and `__shc.time(0.8)` to jump to night. Add `?touch` to see the phone buttons on a computer.

## License and credits

It's MIT licensed, so you can copy it, change it and share it. If you build your own version, keeping the "Made with Claude Code by @thataiputzinggirl" line on the title and win screens is totally up to you.

Side Hustle City is an original game. It isn't affiliated with or endorsed by Rockstar Games, Take-Two Interactive or GTA, and it doesn't use anything from any other game. Every building, car, person and sound in it is made in code. The only picture in the game is my billboard, so keep an eye out for it while you're delivering pizzas in Maple Flats.
