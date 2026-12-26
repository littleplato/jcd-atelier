# Mille Atelier

[Open the viewer](https://jcd.millejewellery.com/) in a WebGL 2 browser. The public Cloudflare Worker serves static files. JCD bytes are read in a browser worker. No upload endpoint, remote fonts, accounts or saved sessions are used. The file picker and drop zone accept one JCD at a time. Export before replacing a file or refreshing.

## Using the viewer

- Drag to orbit, right-drag to pan and scroll to zoom. The six axis views use orthographic projection for comparing proportions. Choose Perspective or press R for the normal camera. F fits visible surfaces.
- **Dimensions** shows approximate mesh bounds in CAD X, Y, Z order, independent of camera zoom. For the two reviewed collections, choose **Setting only** to measure the head without the band or post. Switch designs to compare the same angle. The band cross-section comes from its lower seam.
- **Auto** routes gem swatches to visible stone labels and metal swatches to the visible body. A CAD paint such as M_BLACK-1 stays in the body group. If a target is missing, choose a surface explicitly. The reference onyx band uses the separate Ring band and Setting targets.
- Click a part in the viewport or a component row to override Auto. Shift-click adds or removes parts. Alt-click selects a single half of the reference band. Choose Auto under **Apply to** to resume automatic targeting.
- Hover over a row to locate a part. Expand grouped rows for individual surfaces. Eyes control visibility. **Isolate** hides other parts. **Reset view** restores the starting visibility for the current design.
- Changes to finishes and visibility support undo and redo. Switching design positions resets visibility and history while retaining material edits in memory. Selecting a material in wireframe switches to shaded view. Before opening a file, swatches show independent material previews.
- Choose **Studio lighting → Gem detail** for compatible stones. **Auto** starts with a fast preview while navigating or editing and sharpens after a short pause. **Low** keeps that preview for slower devices. **High** runs at full resolution throughout and smooths fine edges at rest. The browser remembers this preference locally when storage is available. All three modes use High for PNG exports.
- Under **Studio lighting**, use **Rotation** to move reflections and **Brilliance** to change the intensity on compatible stones. Diamond has the strongest flashes and colour separation. Coloured stones absorb more light. Onyx retains its opaque polish. Set Brilliance to 0% for standard shading on slower devices, or reset the lights to restore 100%.
- Export a 2400 px long-edge PNG with or without the background, or a GLB with the visible meshes, PBR finishes and source metadata. The GLB uses a 0.001 root scale to convert assumed millimetres to metres. Studio lighting is specific to the viewer.
- Open the footer's **Approximate preview** report for counts and limitations. **All source grids** exposes auxiliary geometry, possible cutters and repeated objects that can obscure each other.

## Local development

Use Node.js 24. From this directory run `npm ci`, then `npm run dev`. Open the printed localhost URL. Use HTTPS or localhost for the Web Crypto digest used to identify the reference file. Run `npm run build` for static output in `dist/`.

## Delivery

The GitHub repository is the release source. Change the app, headers and Cloudflare runtime configuration here. Keep designs in the ignored fixtures directory. Never place private files in public/ or dist/.

1. Open a pull request against main. GitHub Actions uses Node 24, installs the lockfile, runs the test and build gate and checks a dry-run deployment. It has read-only repository access.
2. On pushes to main, Cloudflare Workers Builds checks out that revision and runs `npm ci && npm run ci` at the repository root. This repeats the gate independently of GitHub Actions. A failed gate stops deployment. The gate rejects unexpected public assets and writes the Git SHA to `dist/revision.json`.
3. Cloudflare runs `npm run deploy` using its managed build credential. The pinned CLI publishes dist/ as static assets. `cloudflare.config.ts` declares the Worker and custom domain. The GitHub connection and main-only build trigger live in Cloudflare. No Cloudflare secret is stored in this repository.
4. Compare [the live revision](https://jcd.millejewellery.com/revision.json) with the main commit. To roll back, revert the change in Git and merge the revert. Avoid direct uploads and dashboard edits.

## Decoder and scope

The reader is experimental. Use it for inspection. Validate with native CAD before measuring, manufacturing or relying on missing features.

- The parser consumes the observed little-endian SILKIDEASIGN0100 record stream in order, validates lengths and control values and requires balanced groups and a final #. It rejects unknown records, nonzero control flags, invalid dimensions, unsupported closures and truncated files. Guardrails include 48 MB, 30,000 records, 200,000 controls per grid and 650,000 controls per file.
- Type 3 stores a label and rectangular grid of 16-byte control tuples. The two inferred closure flags at offsets 16 and 36 after the controls drive open clamped or periodic uniform spline evaluation. Degree is at most cubic with a linear four-point cross-section convention retained from the previous viewer. Dense collections use adaptive sampling. Coordinates map from XYZ to XZ−Y. The parser assumes world-space controls. Nested transforms are not reapplied.
- Type 32 groups, record offsets, flags, source labels and inferred layer numbers are retained in metadata. The component inspector groups by source label and layer. Layouts split on X gaps over 2 assumed mm. The split is a navigation heuristic. It may separate loose components or merge neighbouring designs.
- A local worker evaluates supported solid groups with Manifold 3D (Apache 2.0, bundled license). Operations 2, 3 and 4 are inferred to be union, intersection and ordered difference. The worker welds coincident samples at 0.00001 mm resolution and triangulates approximately planar end loops of periodic grids. These caps and cuts are inferred. General trims remain unsupported. Exports of evaluated parts include the source operand offsets. **All source grids** keeps the untouched inputs separately inspectable.
- Incomplete groups, groups crossing design positions, pure collections, stones and auxiliary groups stay on the original surface path. On failure or when a group exceeds 256 inputs or 500,000 input triangles the report flags the fallback. The surface preview hides likely subtractive operands, layer −1 groups and repeated grids. Duplicate suppression compares full control grids within 0.0001 mm in candidate buckets.
- Two file digests select display labels, attachment filters, starting finishes and visibility from the reviewed collection sheets. The loose hinge pin starts hidden because its recorded length protrudes from the housing. The component eye restores the full pin. Carat labels are nominal. The viewer applies no scale correction to match a drawing.
- Type 2 curves, type 5 contours and type 99 references are counted and skipped. Both collection files contain 35 type 5 and 484 type 99 records each. These include Diamond labels whose native display geometry has not been recovered. Each collection has 1,936 auxiliary grids in repeated groups. The viewer preserves them at stored positions in the source view.
- Material labels remain attached to exported meshes. Studio colours, metal and gemstone finishes, optical properties, layer meanings and the Body/Stones split are inferred. Some CAD labels may indicate construction purpose instead of physical material.
- For a stone made from one periodic grid with a closed table and tip, the viewer estimates 73 optical planes from its outline and depth. The shader traces up to eight internal reflections. The fast preview limits the reflections buffer to 320 pixels on its long edge and the canvas to one device pixel per CSS pixel. Auto returns to one ray per full-resolution pixel at rest. High uses four rays per pixel at rest and in PNG exports. This visual approximation does not measure a real cut or change CAD geometry. Incompatible grids use standard shading. GLB exports keep the source mesh with a portable material and omit the studio shader.
- The previous onyx viewer used a Python converter with fixed counts and offsets. This implementation decodes the same record grammar for every file. Only a SHA-256 match to the original sample selects its known part names, onyx interpretation and four-surface starting view. No reference geometry is bundled. Band boundary normals are blended for display without moving vertices.

## Validation

| Local file | Grids | Controls | Triangles across all grids | X positions |
| --- | ---: | ---: | ---: | ---: |
| onyx.jcd | 13 | 1,440 | 126,464 | 2 |
| ring.jcd | 2,388 | 106,226 | 3,056,202 | 6 |
| earring.jcd | 2,388 | 105,434 | 2,982,870 | 6 |

Compared every position and triangle index with the earlier ring.glb. All triangle indices matched and the maximum absolute coordinate difference was 0.000001833 mm. This establishes parity with the previous conversion. Independent native CAD comparison remains open. The [vendor's sample pack](http://jewelcadpro.com/techsup.html) yielded JCV files only. Searches for additional accessible native JCD fixtures were unsuccessful. Synthetic binary fixtures exercise other layouts, open and periodic directions, layers, duplicates and malformed data. They do not establish compatibility with additional JewelCAD versions.

- `npm test` runs the decoder, solid geometry, targeting and gemstone tests. The file-backed cases use the three names above in fixtures/ or JCD_DIR and skip missing files. Set REFERENCE_GLB to the prior ring.glb path for full mesh comparison. The collection checks cover 30 evaluated groups per file, six bezel envelopes and rays through an open window and an adjacent support.
- With the development server running, use `npm run test:browser` and `npm run test:materials`. Install the matching Chromium with `npx playwright install chromium` if needed. Browser tests require all three local files. Screenshots are saved to a temporary directory.
- Set APP_URL to the HTTPS deployment URL to run against production. The browser tests then allow only static GETs for the viewer. Tests cover file input, drag and drop, invalid replacement, layout switching, independent surface finishes in the GLB, PNG output, desktop and narrow screens, and actual viewport pixel changes. The materials regression opens the ring collection, then the earrings, then the smaller onyx file. It compares all exported finishes before and after Emerald and checks direct picking from above.
