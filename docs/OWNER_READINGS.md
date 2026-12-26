# Readings on a real block (phase 23)

What the app needs from the owner to say how far it is from a real instrument. One evening with one probe is enough to start. Every row counts by itself.

## Short start: one hole, four angles

Use one phased array probe and one side-drilled hole, about 20 minutes. Copy this, fill it in and send it. Leave empty what you do not know: an empty field is asked for, not guessed.

```
Block, material, measured speed:
Hole diameter:
Hole depth, surface to the middle of the hole:
Probe: name, frequency, elements, pitch, elevation:
Wedge: name, angle, speed, height of element 1:
Active elements: first and how many:
Focus: none, or its depth:
TCG: off
Gain to 80 %, highest echo:  45° =     55° =     60° =     70° =
45° once more at the end =
```

The second 45° shows whether the coupling stayed the same.

## Before

1. Calibrate the instrument as in your procedure.
2. Write down, for the project in the app:
   - Probe: name, frequency, elements, pitch, elevation. Wedge: name, angle, height of element 1, distance to the front.
   - Block: name, thickness and material. Measure its holes and notches yourself with a caliper.
   - Measured shear or longitudinal speed of the block.
   - Couplant, and the filter, pulse width and voltage of the instrument.
3. Keep gain, TCG and focus the same for the whole table. TCG off is best.

## A. Side-drilled holes: dB for each angle

For each hole and each angle: move the probe to the highest echo. Set it to 80 % of the screen and write down the gain.

| Hole diameter | Hole depth | Beam angle | Gain to 80 % | Sound path shown | Depth shown |
|---|---|---|---|---|---|
| | | 45° | | | |
| | | 55° | | | |
| | | 60° | | | |
| | | 70° | | | |

## B. Notches: dB against a hole

Take the hole at the nearest sound path as the reference.

| Notch depth | Top or bottom | Notch angle | Beam angle | Leg | Gain to 80 % | Gain of the hole |
|---|---|---|---|---|---|---|
| | | | | | | |

## C. TOFD: millimetres

| Tip depth, known | Wall | PCS | Probe and angle | Lateral wave, µs | Tip, µs | Back wall, µs |
|---|---|---|---|---|---|---|
| | | | | | | |

## Then

- Fill in the tables here, or send photos of the screen with the settings in view. The photos stay on this computer and are not put in the repository without your word.
- Or do it in the app: build the block, add the hole or notch as a flaw, keep its echo in the list of echoes, and type the real height and depth beside it. The badge "How sure?" then gives the mean and the largest difference.

## What happens with them

The gains go into `packages/physics/test/data/readings.json`, and `readings.test.ts` works out the differences. The gain of the instrument is not known to the app, so the mean of the table is taken off. Nothing else is fitted. Each row becomes a case in VALIDATION.md with its difference: dB for each angle, mm for tips. The model is not bent to fit. If a difference is larger than what repeated readings give, its reason is searched.

Repeat one row three times on another day. That gives the spread of the readings themselves.
