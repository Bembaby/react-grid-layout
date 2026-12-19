// From the react-grid-layout project root after yarn install --immutable,
// yarn build:ts and yarn playwright install chromium --only-shell:
// node react-grid-layout-repro.cjs drop.png
const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");
const esbuild = require("esbuild");

const app = `
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import GridLayout, { GridTransferProvider } from "./dist/index.js";
import { noCompactor, createScaledStrategy } from "./dist/core.js";

const scale = window.testScale;
const common = {
  width: 400,
  autoSize: false,
  gridConfig: {
    cols: 4, rowHeight: 50, margin: [0, 0], containerPadding: [0, 0],
    direction: window.testDirection
  },
  style: { width: 400, height: 200 },
  dragConfig: { threshold: 0 },
  resizeConfig: { enabled: false },
  positionStrategy: createScaledStrategy(scale),
  compactor: noCompactor
};

function tile(item) {
  return <div key={item.i} className="tile">Tile</div>;
}
function events(kind, item) {
  if (!item) throw new Error("Missing item from " + kind);
  window.results[kind] = { x: item.x, y: item.y };
}
function panel(title, source, contents, kind) {
  const point = window.release[kind];
  const cell = window.results[kind];
  return <section>
    <h2>{title}</h2>
    <div className="source">{source}</div>
    <div className={"grid " + kind}>
      {contents}
      {point && <div className="point" style={{left:point.x,top:point.y}}/>}
    </div>
    <p>{kind === "peer" ? "onTransfer" : "onDrop"}{cell && <b>x = {cell.x}, y = {cell.y}</b>}</p>
  </section>;
}
function App() {
  const [external,setExternal] = useState([]);
  const [src,setSrc] = useState([{ i: "sample", x: window.testDirection === "rtl" ? 3 : 0, y: 0, w: 1, h: 1 }]);
  const [dst,setDst] = useState([]);
  return <>
    <h1>Drop onto the second column, third row</h1>
    <div className="legend"><i/>Pointer release at (194, 144) inside the border. Each cell is 100 by 50 pixels.</div>
    <main>
      {panel("External drop",
        <div id="external-source" draggable onDragStart={e => e.dataTransfer.setData("text/plain","tile")}>
          {external.length === 0 ? "Drag in" : "Dropped"}
        </div>,
        <GridLayout
          {...common}
          layout={external} dropConfig={{enabled:true,defaultItem:{w:1,h:1}}}
          onDrop={(_,item) => {
            events("external",item);
            setExternal([{ ...item, i:"external" }]);
          }}
        >{external.map(tile)}</GridLayout>, "external")}
      <GridTransferProvider onTransfer={ev => {
        events("peer", ev.item);
        setSrc(ev.sourceLayout);
        setDst(ev.targetLayout);
      }}>
        {panel("Grid transfer",
          <GridLayout {...common} style={{ width:400, height:50 }} layout={src}
            transferConfig={{gridId:"source"}}>{src.map(tile)}</GridLayout>,
          <GridLayout {...common} layout={dst}
            transferConfig={{gridId:"target"}}>{dst.map(tile)}</GridLayout>, "peer")}
      </GridTransferProvider>
    </main>
  </>;
}
window.results = {};
window.release = {};
createRoot(document.querySelector("#app")).render(<App/>);
`;
const styles = `
html { background:white; color:#16243b; font:16px Arial, sans-serif }
body { margin:0; }
#app { width:862px; padding:26px 28px; transform-origin:top left; }
h1 { margin:0 0 12px; font-size:25px; }
.legend { color:#394967; font-size:15px; }
main { display:flex; gap:30px }
h2 { font-size:18px; margin:20px 0 10px; }
.grid { position:relative; }
.grid > .react-grid-layout {
  border:solid #aebdd0; border-width:10px 8px;
  background-color:#f5f8fc;
  background-image:linear-gradient(to right, #c5d1e0 1px,transparent 1px),linear-gradient(to bottom,#c5d1e0 1px, transparent 1px);
  background-size:100px 50px;
}
.source { margin:0 0 14px; height:50px; background:#efefef; }
.source > .react-grid-layout { margin:0 8px; }
body.done .source { display:none; }
.tile, #external-source { display:grid; place-items:center; background:#225499; color:white; height:50px; width:100px; border-radius:4px; font-weight:bold; }
.point, i { display:inline-block; width:9px; height:9px; background:#df3c0c; border-radius:50%; outline:2px solid #fff; }
.point { position:absolute; z-index:10; transform:translate(-50%,-50%); pointer-events:none; }
i { margin:0 10px 1px 0; }
p { margin:12px 0 0; font:15px monospace; }
b { margin-left:12px; }
`;

async function measure(browser, source, scale, direction) {
  const page = await browser.newPage({viewport:{width:1480,height:1024}});
  try {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent('<div id="app"></div>');
    await page.addStyleTag({path:"css/styles.css"});
    await page.addStyleTag({content:styles});
    await page.evaluate(([s,d]) => {
      window.testScale = s;
      window.testDirection = d;
      document.querySelector("#app").style.transform = "scale(" + s + ")";
    },[scale,direction]);
    await page.addScriptTag({content:source});
    await page.waitForSelector(".source .tile",{timeout:4000});
    const previews = {};
    for (const kind of ["external","peer"]) {
      const target = page.locator("." + kind + " > .react-grid-layout");
      const rect = await target.boundingBox();
      const x = rect.x + (8+194)*scale, y = rect.y + (10+144)*scale;
      const tile = page.locator(kind === "external" ? "#external-source" : ".source .tile");
      const start = await tile.boundingBox();
      await page.mouse.move(start.x + start.width/2, start.y + start.height/2);
      await page.mouse.down();
      await page.mouse.move(x,y,{steps:12});
      await page.mouse.move(x,y);
      await page.waitForTimeout(280);
      const positions = await target.locator(".react-grid-placeholder").evaluateAll(nodes =>
        nodes.map(el => [el.style.transform, el.style.left, el.style.top]));
      previews[kind] = positions;
      await page.evaluate(([kind,x,y,s]) => {
        const box = document.querySelector("." + kind).getBoundingClientRect();
        window.release[kind] = { x:(x-box.left)/s, y:(y-box.top)/s };
      },[kind,x,y,scale]);
      await page.mouse.up();
      await page.waitForTimeout(280);
    }
    const received = await page.evaluate(() => window.results);
    console.log({scale,direction,received,previews:JSON.stringify(previews),errors});
    if (scale===1 && direction==="ltr") {
      await page.evaluate(() => document.body.classList.add("done"));
      await page.locator("#app").screenshot({path:process.argv[2] || "drop.png"});
    }
    assert.deepEqual(errors,[]);
    return { received, expected:{ x:direction==="rtl" ? 2 : 1, y:2 } };
  } finally {
    await page.close();
  }
}

(async () => {
  const built = await esbuild.build({
    stdin:{contents:app,loader:"jsx",resolveDir:process.cwd()},
    write:false,bundle:true,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser = await chromium.launch();
  try {
    console.log("Chromium",browser.version(),"react-grid-layout",require("./package.json").version);
    const cases = [];
    for (const direction of ["ltr","rtl"])
      for (const scale of [1,0.5,1.5])
        cases.push(await measure(browser,built.outputFiles[0].text,scale,direction));
    for (const {received,expected} of cases) {
      assert.deepEqual(received.external,expected);
      assert.deepEqual(received.peer,expected);
    }
  } finally {
    await browser.close();
  }
})();
