# Null Orbit

An interactive black hole ray tracer written in Blood, WebAssembly and GLSL.

![A render from Null Orbit showing the far side of the disc arcing above the black hole](preview.webp)

**Try this first.** Select **Trace ray**. The starting ray sweeps through 497° before escaping. Drag the crosshair a little closer to the centre and the path ends at the horizon. The difference between those two outcomes is a few pixels.

## Run offline

The compiled Blood module is included. From the repository root, run `python3 pack.py` and open the resulting `index.html` in a browser with WebGL 2. Python uses only its standard library. The resulting file works on its own without a server or network connection.

| Control | Action |
| --- | --- |
| Drag horizontally / vertically | Orbit the disc / change inclination |
| Scroll or use Zoom | Change the field of view |
| T | Switch between orbiting and tracing a ray |
| Space | Pause or resume the disc |
| R | Restore the initial camera and leave the inspector |
| Camera icon | Export the current render as a PNG without controls |

## Why the disc appears twice

A light ray travelling from the far side of the disc can bend over the black hole before reaching the observer. Some rays loop around it, so the same patch of disc appears at several places on screen.

Each photon travels in a plane through the centre. In units where the black hole mass is one, the inverse radius $u=1/r$ obeys

$$
\frac{d^2u}{d\phi^2}=3u^2-u,\qquad u(0)=0,\qquad u'(0)=1/b.
$$

Here $b$ is the impact parameter of the incoming ray. The critical value is $3\sqrt{3}$. The solver stops at the horizon ($u=1/2$), escape ($u=0$ after approach), or two full turns. The inspector shows the ray in its own orbital plane, with the photon sphere dashed and the event horizon solid.

- [Blood solver](lib.blood) integrates the equation with fourth-order Runge–Kutta. It exports a single-ray function and a table builder.
- [Browser runtime](web/app.js) loads the WebAssembly module once and uploads 2,048 paths with 513 angular samples per path. Orbital symmetry lets the camera move without recomputing the table. The inspector integrates the selected ray separately.
- [Disc shader](web/orbit.frag) samples the first three possible crossings of the disc plane, separated by half a turn. A [second pass](web/bloom.frag) adds glare.

This models a distant observer and a non-rotating black hole. The disc is thin. Its turbulence, brightness asymmetry, stars and glow are illustrative. Finite sampling blurs the narrowest rings near the capture threshold. Rays that exceed the integration window appear as unresolved in the inspector.

## Rebuild and test

Use [Blood 0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25), Clang, wasm-ld, Python 3 and Node.js. The compiler version is pinned in [package.blood](package.blood).

```sh
make rebuild
make check
```

The [Blood tests](orbit_tests.blood) check capture, escape, weak-field deflection, step-size convergence, horizon termination and table layout. [verify.mjs](verify.mjs) calls the compiled exports in Node and checks the full table against the analytic capture threshold.
