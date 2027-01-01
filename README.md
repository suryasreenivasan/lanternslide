# Lanternslide

A 3D drifting game for the browser, set at night.

**You carry a flame that only burns while you slide.** Slide past dark lanterns to light them. Hit a wall hard or spin, and the flame blows out, along with every lantern and point you have not kept yet.

[![Lanternslide trailer: the flame lights as the car slides, and lanterns light as it passes](docs/trailer-preview.webp)](https://suryasreenivasan.github.io/#trailer-lanternslide)

[▶ Watch the trailer with sound](https://suryasreenivasan.github.io/#trailer-lanternslide)

## How to play

| | Keyboard | Gamepad | Phone |
|---|---|---|---|
| Go | ↑ or W | Right trigger | Drives itself |
| Steer | ← → or A D | Left stick | Drag on the left |
| Handbrake | Space | A | Button |
| Look behind | C | B or left bumper | Button |
| Camera behind the car or over the bonnet | V | In Settings | In Settings |
| Brake, reverse | ↓ or S | Left trigger | Button |
| Restart | R | Y | ↺ |
| Pause | Esc | Start | II |

1. Get some speed, turn in, and tap the handbrake. The tail swings out and the flame lights.
2. Keep steering into the bend with the power on. More power gives more angle.
3. Swing the other way for the next bend without straightening up. Each swing raises the multiplier, up to ×8.
4. Going faster, sliding wider and running close to the walls all make the flame grow faster and pay more.
5. A bigger flame reaches further. Tall lanterns and the ones hung over the road need a big one.
6. Points are only safe once kept. Pass between the braziers, reach the finish, or stop sliding and let the flame settle. Letting it settle also ends your chain.

There are ten roads: a practice road that teaches you as you drive, then nine that get faster and tighter, through hairpin stacks, fog and rain. Each has three medals. On the practice road a see-through car shows your best run.

On the mountain roads you can drop an inside wheel into the gutter in a bend. It hooks there and helps pull the car round.

## The cars

The road decides your car. The first five roads give you ranks E, D, C, B and A, one each, and the last five are all rank S. Each rank has more power, a higher top speed and more grip, and sits lower and longer. **Want it harder? Pick a worse car for any road** from the row under the list. You can never pick a better one.

In the garage you can paint all six cars and change the pattern, wheels and wing on each.

They are my own designs, not copies of real cars. [A script](dev/car/car.py) models them in Blender: panels with real gaps, glass over a real cabin, lamps with bulbs inside, brakes behind the wheels, and soft shadow baked into every corner.

## Rattlejaw

A few seconds into every road, something starts following you: a dead saloon car on twelve legs, with its bonnet for a mouth. **If it gets right behind you, it eats you.** It has its own speed for every bit of road and slows down only for bends and hairpins, never because you did. Brake on a straight and it has you in a second or two. Keep your speed up and it falls back, but never more than 15 metres once it has caught up. Drop three seconds behind the bronze time and it comes for you wherever you are. Nothing on the screen tells you how close it is. Listen for its feet, or hold **C** to look behind you.

- **Lanterns hurt it.** Every lantern you light drives it back 0.3 seconds. Light 60% of the lanterns on a road and it dies.
- Now and then it rushes up close behind you. Keep your speed and it falls back. Slow down and it has you.
- It throws crates and mileposts over the car. Hit one and you are slow for three seconds.
- On the practice road it only wakes near the end.

Finishing inside the bronze time always earns at least a bronze medal.

When it catches you it tears the roof off your car, lifts you out and eats you, there on the road. Settings can turn the chase off, and the Calm motion setting skips the scene. On a device set to reduce motion it plays with a steady camera.

![Rattlejaw lifting the driver out of the car](docs/rattlejaw.jpg)

It was modelled, rigged and animated in Blender by [a script](dev/monster/rattlejaw.py), and the game plays that same animation.

## How the drifting works

The car is my own simulation in [js/physics.js](js/physics.js). It runs 240 steps a second, so the same inputs always give the same run.

- **Tyres.** Grip rises with slip, peaks, then falls away. Once a tyre lets go it holds less, and that is what a slide is.
- **Weight.** Braking loads the front tyres and turning loads the outside ones, a moment late, because the body sits on springs.
- **Countersteer.** In a slide the front wheels swing to point where the car is going, as on a real car. Your steering is added on top.
- **Help.** A push catches the car before it spins, and the handbrake gets a little extra kick. Settings can turn the spin catcher off.

Points only come from new road, so driving in circles earns nothing.

## How it looks

Every effect is made in code while the road loads. There are no picture files in the game.

- **Car paint.** A base coat with flakes under a clear coat. At High and Full the paint reflects what is really around the car: each frame redraws one side of a small cube of pictures, so trees, rails and lanterns slide over the bonnet. Tail lamps throw red light on the road ([car.js](js/gfx/car.js)).
- **Trees.** Every tree is built from bent boughs with needles or leaves painted on them. Far from the camera a plainer tree stands in the same place ([trees.js](js/gfx/trees.js)).
- **Surfaces.** Asphalt, rock, wood, stone, metal, car paint and snow each have their own colour, bumps and roughness, and catch the light accordingly ([surface.js](js/gfx/surface.js)).
- **Roadside plants.** Grass, reeds, ferns, flowers, fallen leaves, snow drifts and marker posts, about 4,700 a road. The road's seed decides where each one goes, so a road always looks the same. All of them stand outside the rail ([scatter.js](js/gfx/scatter.js)).
- **Reflections.** Wet road, the sea and the flooded terraces show a real mirror picture, broken up by ripples and rain ([mirror.js](js/gfx/mirror.js)).
- **Light in the air.** Headlamps, lanterns, your flame and Rattlejaw's eyes light up the mist, and solid things block the view of it ([beams.js](js/gfx/beams.js)).
- **Glow.** Only things that shine glow: lanterns, flames, lamps, hot tyre marks and eyes. A brightly lit wall does not.
- **Dark roads.** The moon only shows the shapes of things. The road ahead is lit by your headlamps, your flame and the lanterns you light.
- **Colour.** Each road has its own mood, with cool shadows and warm lights. It drains towards red as Rattlejaw gets close ([grade.js](js/gfx/grade.js)).

| Picture setting | Colour mood | Surfaces, glow, light in the air | Extra plants | Reflections, on water and on the car |
|---|---|---|---|---|
| Low | yes | no | none | on the car, simplified |
| Medium | yes | yes | half | on the car, simplified |
| High (where Automatic starts) | yes | yes | three quarters | yes |
| Full | yes | yes, finer | all | yes, sharper |

## Run it

It needs a small local server, because browsers do not load modules from plain files. You need Python and nothing else.

    python serve.py

Then open http://127.0.0.1:8860. Every path is relative, so it also works on GitHub Pages as it is.

## Tests

    python dev/test.py

This drives the car with scripted drivers in headless Edge or Chrome. It checks that a slide holds steady, links left to right and recovers, that identical inputs give identical runs, and that every road can be finished. Then it plays the real page with key presses, touch and a pretend gamepad. `python dev/test.py quick` runs only the car and road checks. `python dev/gfx.py` checks that each picture effect is on at the right setting. `python dev/bench.py` measures frame times while playing, and `python dev/cost.py` measures what one picture costs.

To rebuild the models you need Blender 5: `blender -b -P dev/car/car.py -- export` for the cars (a few minutes) and `blender -b -P dev/monster/rattlejaw.py -- export` for Rattlejaw. The top of each file lists the picture options.

The trailer is made from real runs too: `python dev/trailer/film.py cues`, then `python dev/trailer/music.py`, then `python dev/trailer/film.py full` (needs ffmpeg, Pillow and numpy).

On a laptop with Intel UHD Graphics at 1366×768, Low, Medium and High run at about 60 frames a second and Full at about 44. The rain road is the heaviest and drops a few frames at High. If a computer is slower, the game lowers its picture quality by itself.

## What is weak

- It was tuned with scripted drivers and one player, who found it a little hard, so it was made slightly easier. The medal scores may be too easy or too hard.
- Touch and gamepad were tested with simulated input, not on a real phone or controller.
- With the driving help off the car is hard to hold. The scripted driver finishes but blows the flame out often.
- There is no traffic and there are no rivals, unless you count Rattlejaw.
- The chase was balanced with scripted drivers. It may be too hard or too easy for people.
- The music is a simple pattern that speeds up and grows with the flame, not a written song.

## Made with

Everything you see and hear is made in code. The only model files are the cars and Rattlejaw, both made in Blender from scripts; there are no sound files. Drawing uses [three.js](https://threejs.org) r183 (MIT licence), kept in `vendor/`. The game's own code is under the [MIT licence](LICENSE).
