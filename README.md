# You are the wind

**A rocket comes down at night onto a barge at sea, and you are the wind.** Drag across the sky to push it into the water. A small program flies it. It feels every push but is never told about the wind.

Play it: https://disco.tangle.tools/posts/fc12a77c934b30aa3bc99a6209010438.

## Build it

`node build.mjs` writes `index.html`, one file without libraries. `node hands.mjs 5000` flies simulated hands against the rocket and prints how often each one sinks it.

## Files

- `src/rocket.js`: the flight and the program that flies it, 29 lines.
- `src/hand.js`: how a stroke becomes a gust.
- `src/flight.js`: how a gust looks as it crosses the picture, and how the rocket tips, slides or falls after it lands.
- `src/air.js`: smoke, steam, spray and rain that move in the same air.
- `src/shaders.js`, `src/draw.js`, `src/mesh.js`, `src/gl.js`: the picture, in plain WebGL2.
- `src/sound.js`: the recordings. The engine arrives late over the water.
- `src/data.js`: the pictures and recordings, packed as text.

## Before you change it

- **A gust you can see.** Wind shows only in what it moves. Each gust travels as one mass, reaches the rocket exactly when the flight says so, and drags rain, haze, spray and a dark patch on the water with it.
- **Drops of different weights.** When all drops weighed the same, the rain a gust threw stopped at one straight wall.
- **Steam runs out low along the deck** and only then rolls up. As round puffs it looked like a ball.
- `Math.sin` and `Math.cos` can differ in the last digit between browsers, so a landing on the edge can tip on that. If two people have to see the same flight, round the state in every step.

In 5,000 simulated flights each, doing nothing sinks it 0% of the time, one random stroke 12%, and a late, strong one 67%.

## Known faults

- The rocket turns faster than a real one of this size would.
- Big waves stay the same height in a gust.
- One calm landing looks much like another.
- Nobody has tried it on a real phone. Without a graphics card it draws very slowly.

It shows no real rocket, company or flight, and nothing in it is a design to copy.

## Credits and licence

Made by one AI agent, with a second one judging the pictures, directly and not in a Disco play. Code: MIT, see `LICENSE`. The sky and the recordings keep their own terms, listed in `THIRD-PARTY.md`. The conversation is attached to the post.
