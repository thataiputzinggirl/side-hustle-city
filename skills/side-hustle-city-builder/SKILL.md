---
name: side-hustle-city-builder
description: Build your own copy of Side Hustle City, a 3D open-world city driving game with no crime, where you win by working city jobs. Use when someone asks to build Side Hustle City, make their own version of it, or build a browser driving game like it.
---

# Side Hustle City builder

This skill builds a fresh copy of Side Hustle City, a bright 3D city driving game that runs in a web browser. That AI Putzing Girl built the original with Claude Code from the prompt below in about 23 minutes, then did one polish round on the look. Play the original at https://thataiputzinggirl.github.io/side-hustle-city/

## Before you build

Ask the person three quick questions, all in one message, and wait for the answers:

1. What should the game be called? (Keep "Side Hustle City", or pick a new name.)
2. Anything to change? For example the jobs (pizza, taxi, packages), the cars, the city's look, or the final job.
3. Which empty folder should the game go in? Suggest a new folder named after the game.

Then work in that folder and apply their answers to the build brief below. Keep the no-crime rule whatever else changes, and use original names only: nothing named after or copied from an existing game, brand or real city.

## The build brief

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

## The polish round

When the first version works, offer this next step: the person finds two or three screenshots of the look they want (a sunny street, a sunset, a busy sidewalk) and pastes them in with a line like "Make the cars, buildings, people and surroundings match the style and detail of these references." Then:

1. Sample the colors, light and camera angle from each reference first.
2. Rebuild in layers: lighting and sky, roads and sidewalks, buildings and trees, cars, people.
3. After each layer, take a screenshot and compare it with the references.
4. Keep everything drawn in code. Never copy the reference images into the project.
5. Re-run the play test afterward, since the cars and collisions change.

## Play-test checklist

- The title screen loads, and Play starts the game.
- A job can be started, followed to the pickup and drop-off, and paid.
- Stars open the next district, and the car lot sells a faster car.
- A speeding ticket happens near a police car, and there is no chase.
- The final job leads to the win screen.
- Touch buttons work at phone size, in both orientations.
- No console errors.
- Progress is still there after a reload.

## Putting it online

The game is plain files with no build step. Upload the folder to a GitHub repository, then turn on Settings, Pages, branch main, root folder. It goes live at https://YOUR-USERNAME.github.io/REPO-NAME/
