import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const source = await readFile(new URL("../index.html", import.meta.url), "utf8");
const pages = {
  "404.html": "Moosify",
  "products/index.html": "Products | Moosify",
  "shop/index.html": "Shops | Moosify",
  "features/index.html": "Features | Moosify",
  "login/index.html": "Login | Moosify",
  "chat/index.html": "Moosy Chat | Moosify",
  "cart/index.html": "Cart | Moosify",
  "checkout/index.html": "Demo Checkout | Moosify",
  "mobile-lab/index.html": "OPhone Lab | Moosify",
  "shop/phones/index.html": "OPhones | Moosify",
  "shop/donuts/index.html": "Ishaan's Donuts | Moosify",
  "shop/airlines/index.html": "Airlines | Moosify",
  "shop/cell-plans/index.html": "Cell Plans | Moosify"
};

// Moosy's Playroom: the same shell, plus the section in scripts/playroom/ and that game's script.
const playroom = {
  hub: ["playroom/index.html", "Moosy's Playroom | Moosify"],
  excuses: ["playroom/excuses/index.html", "Department of Excuses | Moosify"],
  courtroom: ["playroom/courtroom/index.html", "Tiny Courtroom | Moosify"],
  "pet-rock": ["playroom/pet-rock/index.html", "Pet Rock | Moosify"],
  button: ["playroom/button/index.html", "Button of Regret | Moosify"]
};
const PLAYROOM_VERSION = 2; // raise after changing anything in assets/playroom/

for (const [name, [relativePath, title]] of Object.entries(playroom)) {
  const section = await readFile(new URL(`playroom/${name}.html`, import.meta.url), "utf8");
  const file = (path) => `/assets/playroom/${path}?v=${PLAYROOM_VERSION}`;
  const scripts = name === "hub" ? "" : `<script src="${file("common.js")}"></script>
  <script src="${file(`${name}.js`)}"></script>
  `;
  const page = source
    .replace("<title>Moosify</title>", () => `<title>${title}</title>`)
    .replace("</head>", () => `  <link rel="stylesheet" href="${file("playroom.css")}">\n</head>`)
    .replace("  </main>", () => `${section}\n  </main>`)
    .replace("  </body>", () => `  ${scripts}</body>`);
  const output = new URL(`../${relativePath}`, import.meta.url);
  await mkdir(dirname(output.pathname), { recursive: true });
  await writeFile(output, page);
}

for (const [relativePath, title] of Object.entries(pages)) {
  const output = new URL(`../${relativePath}`, import.meta.url);
  await mkdir(dirname(output.pathname), { recursive: true });
  const page = source.replace("<title>Moosify</title>", `<title>${title}</title>`);
  await writeFile(output, page);
}
