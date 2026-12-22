<div align="center">

<a href="https://velia.lucidlakelabs.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/velia-lockup-plush.svg">
    <img src="brand/velia-lockup-mono.svg" alt="Velia: Lake Tahoe Sim" width="210">
  </picture>
</a>

# Velia: Lake Tahoe Sim

Sail a 28-foot sloop, catch a thermal over Emerald Bay or dive beneath the fleet as Tahoe Tessie.

**[Play in your browser](https://velia.lucidlakelabs.com/)**　·　**[Watch the film ↗](https://youtu.be/NhKpZgqF4Ns?is=elHlZ4zWR-YGI-_m)**

[![Watch the film on YouTube. A yellow lupine balloon lifts from its launch boat beside the granite boulders of Sand Harbor.](docs/tahoe/sand-harbor.webp)](https://youtu.be/NhKpZgqF4Ns?is=elHlZ4zWR-YGI-_m)

<sub>SAND HARBOR　 /　 Lake Tahoe, Nevada</sub>

</div>

## Watch

**[Lake Tahoe Simulator · Sailing & Gliding in Velia](https://youtu.be/NhKpZgqF4Ns?is=elHlZ4zWR-YGI-_m)**　 4K · 1 min 28 sec

Lift off from Sand Harbor, round the mark off Tahoe City and bank over the Tea House on Fannette Island. Before the fireworks start, look closely at the water beside the Dixie.

We filmed this in Velia with programmed camera moves and extra detail for capture. We edited the shots and mixed the soundtrack afterward. The game adjusts detail to your device.

<details>
<summary>Earlier films and development footage</summary>

[The sailing sim](https://www.youtube.com/watch?v=yGWWeA01w8I) · [Week three](https://www.youtube.com/watch?v=hbosudzwbSk) · [Fireworks and kayaks](https://www.youtube.com/watch?v=uqyhSGskhOs) · [Week two](https://www.youtube.com/watch?v=gvN_RuO8S2A) · [First sail](https://www.youtube.com/watch?v=MDWkyLbLV9g)

</details>

## Play the lake

[Velia](https://velia.lucidlakelabs.com/) is a free, open-source Lake Tahoe simulator by Lucid Lake Labs. Open it in a browser with WebGPU. No account or installation required. Sail on a phone, tablet or desktop. For gliders and Tessie, use a tablet or desktop.

<a href="docs/tahoe/regatta.webp"><img width="49%" src="docs/tahoe/regatta.webp" alt="Four sloops converge on the yellow turning mark off Tahoe City"></a>
<a href="docs/tahoe/fannette.webp"><img width="49%" src="docs/tahoe/fannette.webp" alt="The Tea House on Fannette Island off the right wing of a banking sailplane"></a>

**Sail Halcyon.** Choose one of seven starts. For a first sail, try Off Fannette. Steer with `A` / `D` and trim the main with `W` / `S`. Let the autopilot take you on a **Cruise** or join the fleet in a **Regatta**.

**Fly over Emerald Bay.** Launch a sailplane, hang glider or paraglider. Bank with `A` / `D`. Look for an eagle circling in rising air and try to climb with it. Press `Space` in the sailplane to deploy the airbrakes.

<a href="docs/tahoe/dixie.webp"><img width="49%" src="docs/tahoe/dixie.webp" alt="Tessie surfaces behind the Dixie at sunset"></a>
<a href="docs/tahoe/kayak.webp"><img width="49%" src="docs/tahoe/kayak.webp" alt="Light spills through the transparent hull of a kayak onto the lake bed"></a>

**Swim as Tessie.** Choose **Tessie** at the start or tap `T` when she surfaces near your boat. Dive with `Q` and rise with `E`. See how close you can get to your old boat. The skipper will try to get away.

[Field guide and controls](docs/PHOTOBOOK.md) · [Glider courses](docs/PHOTOBOOK.md#fly-a-glider) · [Photobook](docs/PHOTOBOOK.md#photobook)

## Architecture

Velia runs on a custom JavaScript engine. WebGPU draws the lake with WGSL shaders. The simulation can run on its own in Node, which lets us test a tack, a landing or a dive without opening a browser.

### From the Tea House to the lake bed

![Cross-section through Fannette Island. Two sampled points on the lake bed sit 22 metres below lake level to the west and 60 metres below it to the east.](docs/tahoe/emerald-bay.svg)

That little stone building in the cockpit view marks the island in this section. We sampled the game's terrain every two metres along an east–west line through the ruin. The profile combines [USGS elevation, lidar and lake surveys](ATTRIBUTION.md). The underlying survey resolution varies. The vertical scale is exaggerated three times.

[Decode the terrain](v2/terrain/decode.js) · [Sample a height](v2/terrain/sample.js) · [Rebuild this figure](tools/bay-profile.mjs)

### How a wave moves a boat

1. **Wind to water.** The [wave spectrum](v2/sim/spectrum.js) splits the lake surface into four scales. The [GPU water pass](v2/render/water.js) uses four 256 × 256 FFT grids. The 600 m, 85 m and 12 m tiles move the surface. The 2.1 m tile adds fine ripples to the shading.
2. **Water to hull.** The GPU sends wave displacement back to the [surface sampler](v2/sim/surface.js). It accounts for sideways wave motion and estimates the water height between updates. That gives the [boat](v2/sim/boat.js) a ride on the waves you see.
3. **Hull to crew.** The sailing model advances in 1/60-second steps. The [crew rig](v2/render/boat/crew.js) solves for the skipper's hands as the wheel turns and the skipper changes seats.

| Trace a system | Start here |
| --- | --- |
| Frame timing and GPU cost | [Frame graph](v2/engine/frame.js) · [Quality governor](v2/engine/governor.js) |
| Glider performance | [Lift](v2/sim/glider/lift.js) · [Polars](v2/sim/glider/polars.js) · [Flight dynamics](v2/sim/glider/flight.js) |
| Crossing the waterline | [Tessie's movement](v2/sim/tessiePlay.js) · [Underwater pass](v2/render/underwater.js) |
| Extend the game | [Engine map](v2/README.md) · [Subsystem notes](v2/notes/INDEX.md) · [Reuse guide](docs/REUSE.md) |

## Run

Use Node.js 26 and a WebGPU browser. The shared tests also need Python 3. Run these commands from the repository root.

```sh
npm ci
npm run dev:v2
```

Open [localhost on port 5174](http://127.0.0.1:5174/). Build the game with `npm run build:v2` (`dist-v2/`). To include [Classic](classic/), the original Three.js version, run `npm run build:site` (`dist-site/`). Classic runs separately with `npm run dev` on port 5173.

## Test

```sh
npm run test:v2        # Current engine and simulation
npm test               # Shared modules
npm run test:classic   # Original game
```

With a GPU, run `npm run test:pages:v2 -- waterAir forestAbove` for two aerial checks or `npm run goldens:v2` for reference frames. [CI](.github/workflows/ci.yml) also builds the site, checks the distribution and compiles shaders on a software adapter.

[![Fireworks reflected on the lake beside Halcyon, looking toward South Shore](docs/tahoe/fireworks.webp)](https://youtu.be/NhKpZgqF4Ns?is=elHlZ4zWR-YGI-_m)

## Contributing

[Report an issue](https://github.com/lucid-lake/velia/issues). If a place looks wrong, tell us where you were, which way you were facing and what you expected to see. For performance problems, include your device and browser.

Pull requests are by invitation. Read the [contributing guide](CONTRIBUTING.md) and run `git config core.hooksPath .githooks` before committing. Use the [security reporting instructions](SECURITY.md) for vulnerabilities.

## Credits and licence

The [MIT licence](LICENSE) covers the code and our [photobook](docs/photobook/) renders. Third-party data, models, audio, fonts and textures retain their [own licences](LICENSES/). See [attribution](ATTRIBUTION.md) for sources and [NOTICE](NOTICE.md) for trademarks and the separate terms for AI-generated music and images.

[Lucid Lake Labs](mailto:contact@lucidlakelabs.com) · [Support Velia on Ko-fi](https://ko-fi.com/lucidlake) · [Play Velia](https://velia.lucidlakelabs.com/)
