<!-- credits:start -->
> **Credits & license.** Port and maintenance by [JackStar6677-1](https://github.com/JackStar6677-1) and [DrakesCraft Labs](https://github.com/SlimefunNewHorizons). Original authors: [noreply](https://github.com/noreply). Upstream license: **no LICENSE file detected, see the org policy** (see [LICENSE](LICENSE)). Details: [docs/UPSTREAM_ATTRIBUTION.md](docs/UPSTREAM_ATTRIBUTION.md) · Policy: [Rights & Attribution](https://github.com/SlimefunNewHorizons/.github/blob/main/RIGHTS_AND_ATTRIBUTION.md). Independent community project, not affiliated with or endorsed by the original authors or the official Slimefun team.
>
> **Créditos y licencia.** Port y mantenimiento por [JackStar6677-1](https://github.com/JackStar6677-1) y [DrakesCraft Labs](https://github.com/SlimefunNewHorizons). Autores originales: [noreply](https://github.com/noreply). Licencia original: **sin archivo LICENSE detectado, ver la política de la organización**. Detalle en [docs/UPSTREAM_ATTRIBUTION.md](docs/UPSTREAM_ATTRIBUTION.md).
<!-- credits:end -->

# Slimefun 6 addons

Catalog of every addon DrakesCraft Labs maintains and runs on Minecraft 26.2 together with [Slimefun 6](https://github.com/SlimefunNewHorizons/Slimefun6).

- **Website (guide and catalog):** https://slimefunnewhorizons.github.io/addons/
- **Mirror with ABI gate and history:** https://pack.drakescraft.cl/builds/
- **Maven dependencies:** https://maven.drakescraft.cl
- **Upload API (per-user tokens):** [docs/API.md](docs/API.md)

`addons.json` is the single source of truth. Each entry points to the addon's own repository, which stays independent
(history, issues and original authorship are kept). Builds are published to a Blob Builds project, one project per addon,
channel `Release`, Minecraft 26.2.

## Website

`scripts/build_page.py` writes the pages in `docs/` from `site/*.html`, `addons.json` and the files in `data/`:

- `mirror.json` and `licenses.json`: run `scripts/refresh_data.py` to update them.
- `activity.json`: commits and branches for the Updates page. Run `scripts/refresh_activity.py` to update it.
- `extra.json`: the core and server plugins listed besides the addons.
- `drakescraft.json`: game modes, pages and repositories on the DrakesCraft page.
- `site.json`: the public address, used by canonical links, `sitemap.xml`, `robots.txt`, `llms.txt`, `catalog.json` and the structured data. Change it when the site moves.
- `starter.json`: the small set recommended in the server guide. The build fails if one of them did not pass the clean start test.
- `clean-boot.json`: result of starting each addon alone on a clean Purpur server with Slimefun 6 and its declared dependencies.

The islands map draws one scene per addon from `docs/static/world-scenes.js`; `docs/static/world.js` is the engine. When an addon is added, add its scene there (the build prints the names that are missing) and run `scripts/build_islands.py`, which needs Pillow, to refresh the item icons in `docs/static/islands.webp` and `data/islands.json`.

The home page island (`docs/static/scene.js`) uses a vendored copy of three.js r170 (MIT). Sounds are generated in the browser.
The pages themselves are generated and not committed. The workflow refreshes the data and rebuilds the site every three hours.

Preview with `python3 -m http.server -d docs`.

### Items, recipes and textures

`docs/wiki/` holds the item list, recipes and icon sheets. It is generated and committed, so the daily site build does not download the packs.

```bash
pip install pillow numpy
python scripts/build_items.py [cache-folder]   # a few minutes
python scripts/build_page.py
```

- `data/wiki-sources.json` says where the data comes from: the item export of the DrakesCraft website and the two resource packs. Change the pack URLs there after a pack release and run the script again.
- Icons are matched by Slimefun ID, first in Slimefun-Texture-Drake and then in the server pack. Vanilla materials and items without a picture use original icons from `scripts/stand_ins.py`. Do not add Mojang textures.
- `data/multiblocks.json` has the shapes on the "How to play" page. They match the Slimefun 6 source.
- `data/textures.json` has the coverage figures for the textures page. It is generated too.

## Publishing from an addon repository

Add this workflow to the addon repository (replace `project`):

```yaml
name: Publish
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  publish:
    uses: SlimefunNewHorizons/.github/.github/workflows/publish-blob.yml@main
    with:
      project: MyAddon-Drake
      file: target/MyAddon.jar
    secrets: inherit
```

The reusable workflow uploads the jar to Blob Builds with the commit message as release notes. The organization needs
the `BLOB_BUILDS_API_TOKEN` secret.

## Adding an addon

1. Create its Blob Builds project (or reuse an existing one you own).
2. Add an entry to `addons.json`.
3. Push to `main`; the page is rebuilt automatically.

Entries marked `pending` are built for Minecraft 26.2 but not published yet.

## Credits

Several addons are community projects maintained here as forks. The `author` field in `addons.json` keeps the original
credit, and each repository keeps its original license.
