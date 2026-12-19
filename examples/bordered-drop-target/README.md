# Dropping a tile into a bordered grid

I released the tile at (194, 144) inside the grid. With 100 by 50 px cells, that point is in the second column of the third row. The dot marks the same release point for an external drop and a transfer between grids.

## Before

![Both tiles land one cell down and to the right of the pointer](react-grid-layout-drop-before.png)

## After

![Both tiles land in the cell under the pointer](react-grid-layout-drop-after.png)

## Reproduce

Copy [the script](react-grid-layout-repro.cjs) into the root of a React Grid Layout checkout. I used Node 20 and Yarn 4. Run these commands on 3.1.0 and then on [the fix](https://github.com/Bembaby/react-grid-layout/commit/dda047b8d5c2c97b72a91eab03040bc723daa3f0).

```sh
yarn install --immutable
yarn build:ts
yarn playwright install chromium --only-shell
node react-grid-layout-repro.cjs drop.png
```

The script tries both directions at scales 1, 0.5 and 1.5. It saves the left-to-right example at scale 1 to `drop.png` before checking the results. On 3.1.0 the first assertion fails with (2, 3) instead of (1, 2). With the fix, both callbacks report (1, 2) in left-to-right grids and (2, 2) in right-to-left grids.
