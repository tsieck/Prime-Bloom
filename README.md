# Prime Bloom

Prime Bloom is a contemplative generative audio-visual instrument that turns prime numbers into light and sparse ambient sound. It uses a Sacks-style polar prime spiral on a full-screen canvas: integers unfold from the center, composites remain nearly silent, and primes appear as soft glowing events.

## Run Locally

```bash
npm install
npm run dev
```

Then open the local Vite URL printed in the terminal.

## How It Works

The spiral places `1` at the center, then maps each integer outward using a radius and angle based on `sqrt(n)`. Prime numbers form curved families along the coil; Prime Bloom renders those primes as quiet warm points instead of treating the sequence like a chart.

Sound is generated directly with the Web Audio API. Prime events are first gathered into regions, then analyzed as shapes: their angular contour, radial span, density, clusters, asymmetry, and prime-gap pattern become a compact musical fingerprint. A seeded composition engine turns the first fingerprint into a persistent motif and curated rhythmic identity.

Each performance follows a fixed eight-bar form: **A → A′ → B → return**. The A′ section changes one note and one timing detail, B transforms the motif, and the return restores it over a tonic pedal. Later prime regions influence chord inversions, register, orchestration, stereo width, and accents without replacing the piece's central identity. Notes use voice-leading, gentle envelopes, low gain, compression, and a delay feedback path for space.

Bloom places the latest prime region into the next bar-aligned cycle. Sweep takes exactly one musical form to cross the field; each completed revolution supplies the following phrase. Light pulses and event numerals are emitted by the audio transport when notes are actually performed, keeping sound and canvas synchronized.

Each visit starts with a fresh session seed. The same seed and prime regions produce the same score and completed-spiral drift, so **Reset** replays the current take while **New Seed** creates another interpretation.

When Bloom reaches the max number, the completed spiral slowly loosens into seeded fragments and faint orbiting traces. The finished field also keeps sampling quiet prime constellations, so it can remain running as a meditative ambient state.

Event numerals can be toggled from the controls. When enabled, newly triggered primes briefly appear as tiny fading numbers before resolving back into points of light.

Sweep mode acts like a slow observatory instrument. A soft aperture rotates through the completed field, primes brighten as they enter the beam, and the sweep reads small radial constellations into the harmonic scheduler.

Browsers require a user gesture before audio can start, so Prime Bloom waits for the **Begin** button before creating or resuming the audio context.
