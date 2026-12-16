# MemeOverlap 2.1 — Direct Overlay

**Two graphics. One message. Stack them to reveal it.**

MemeOverlap is a private, offline HTML5 visual sharing tool. It converts two of your own images into a pair of independently recognizable graphics containing a hidden visual message. Send the images separately; anyone who finds both can stack the images.

![Direct overlay demonstration](marketing/demo.png)

## Create and share

1. Open `index.html` in a modern browser.
2. Choose **Direct overlay JPG · Normal 50%**, the default.
3. Replace both example images with your own graphics. Enter the message and choose output size and aspect ratio.
4. Adjust the texture strength. Lower settings look more subtle; higher settings are easier to reveal.
5. Generate and download the two JPG shares. Send the files independently. Both use the same exact canvas dimensions.
6. The recipient can use the **Overlap images** tab or an ordinary layered image editor.

Direct JPG intentionally converts each carrier to grayscale while preserving its detail and adding fine, randomized warm/cool color texture. This is the trade-off that allows two otherwise unrelated artworks to cancel their distracting color signal when stacked. For full-color carriers, select the classic direct-color PNG Multiply mode (stronger halftone texture) or the older subtle/Hunter JPG modes (app-assisted decoding).

## Reveal anywhere — no MemeOverlap required

1. Open the two original JPGs as layers in any suitable image editor.
2. Keep the bottom layer at 100% opacity. Align their upper-left corners exactly; don't resize or rotate either image.
3. Set the upper layer to **Normal** blending, **50% opacity**, with ordinary sRGB/perceptual compositing if the editor offers a choice.
4. The random tint cancels in the background and remains in the shape of the message. Depending on the texture setting and carrier imagery it may appear faint at first.
5. If needed, merge a copy of the visible layers and increase saturation. The secret appears as colored text on a grayscale composite. A red-versus-blue chroma/channel visualization of the composite can also isolate the message.

The application exposes **opacity**, **horizontal/vertical positioning**, **saturation**, and **Normal / Multiply / Difference** blend controls. Direct JPG should use Normal 50% and zero offset. Drag the upper layer to experiment. Reset to exact alignment. **Isolate color** visualizes the red-blue separation of the blended pixels; this is a generic color operation, not secret payload decoding.

Try the actual JPEG example files in `examples/direct-overlay/`. The included `ordinary-50-percent-overlap.png` was generated independently using a standard canvas compositor; `saturation-enhanced-overlap.png` and `color-isolated-overlap.png` show the optional adjustments.

## How the direct JPG mode works

The secret text is rasterized on an 8×8 cell grid. Inside each cell, both grayscale carrier images receive small random red/blue-opponent tints in four-pixel grains. Outside the secret, the tints are complementary; inside, the tints agree. Taking the standard average of the two images at 50% opacity cancels complementary tints and retains agreeing tints. Individual tint patterns have the same random distribution regardless of the secret. No hidden text payload, magic header, pair ID, or special decoder is required.

JPEG exports use quality 95%. Chroma subsampling and recompression may weaken the texture. Keeping the original image files and their exact geometry is recommended. The direct overlay is not guaranteed to survive social-media resampling/cropping or color filters, and the carrier must be grayscale (any original image can be used as input). This is an educational visual technique, not a security-audited cryptographic system.

## Other modes (optional)

- **Direct color PNG / Multiply:** conventional visual secret sharing with more obvious textured color carriers. Set image-editor blend mode to Multiply at 100% opacity. Keep lossless PNG dimensions.
- **Subtle JPEG v1.1:** full-color compression-like pattern encoding, app-assisted decoding.
- **Hunter v2:** message bytes split across full-color JPGs, repeated frequency blocks, pair identifiers and checksums, experimental resize restoration. The advanced Hunter tab can scan locally selected collections. These modes do not expose their message through simple visual stacking.
- Older JPG/PNG files remain supported. Select their codec manually if needed.

## GitHub Pages / itch.io

No backend, accounts, network calls or build step. Extract the GitHub ZIP into a repository with `index.html` at root. Push to main and enable GitHub Pages from the branch root.

Upload the separate itch.io HTML5 ZIP to an HTML project and enable play in browser. See [ITCH_IO.md](ITCH_IO.md). Test file uploads/downloads within the actual host before publishing; the release has not been tested in a live itch.io embed.

## Validation

Node 20+ for development.

```sh
npm test
```

32 automated tests cover all 4 codec families, including normal alpha blending, hue cancellation, independence of each direct share, exact positioning, opacity endpoints and standard blend formulas. A separate canvas-based integration test exported actual JPGs, reimported them, and confirmed the built-in normal blend matched an independent native source-over composite (within rounding), with strong separation of message and background chroma. The integration also checked horizontal offset/reset and legacy Hunter/PNG compatibility. A full live-browser deployment test remains outstanding.

## License

MIT. The original built-in illustrations are project assets. Uploaded graphics retain their respective ownership.
