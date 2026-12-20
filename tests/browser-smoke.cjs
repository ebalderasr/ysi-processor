/* Run with Playwright installed: node tests/browser-smoke.cjs [--capture | --capture-footer].
 * Uses a local server and synthetic inputs; no external service or analysis mock.
 */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const capture = process.argv.includes("--capture");
const captureFooter = capture || process.argv.includes("--capture-footer");
const shots = path.join(root, "docs/screenshots");
const header = "PlateSequenceName,BatchName,WellId,ChemistryId,Concentration,Units,CompletionState";
const csv = (rows) => [header, ...rows].join("\n");
const file = (name, text) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const first = file("BioSample-one.csv", csv([
  "Plate1,Batch-A,A01,Glucose,1.00,g/L,Complete",
  "Plate1,Batch-A,A01,Glucose,1.01,g/L,Complete",
  "Plate1,Batch-A,A01,Glucose,0.99,g/L,Complete",
  "Plate1,Batch-A,A01,Glucose,1.45,g/L,Complete",
  "Plate1,Batch-A,A01,Lactate,2.00,g/L,Complete",
  "Plate1,Batch-A,A01,Lactate,2.01,g/L,Complete",
  "Plate1,Batch-A,A01,Lactate,1.99,g/L,Complete",
]));
const second = file("BioSample-two.csv", csv([
  "Plate2,Batch-A,A02,Glucose,5.00,g/L,Complete",
  "Plate2,Batch-A,A02,Glucose,5.01,g/L,Complete",
  "Plate2,Batch-A,A02,Glucose,4.99,g/L,Complete",
]));

async function main() {
  const server = http.createServer(async (req, res) => {
    const name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const target = path.resolve(root, "." + (name === "/" ? "/index.html" : name));
    if (!target.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const data = await fs.readFile(target);
      const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
      res.setHeader("Content-Type", types[path.extname(target)] || "text/plain");
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({
      headless: true, args: ["--no-sandbox"],
      ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}),
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    const requests = [];
    page.on("request", request => requests.push(request.url()));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const visible = (selector) => page.locator(selector).isVisible();
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    async function analyze() {
      await page.locator("#process-button").click();
      await page.waitForFunction(() => !state.processing);
    }
    async function screenshot(name) {
      if (capture) {
        await page.locator("#toast-region").evaluate(el => el.replaceChildren());
        await fs.mkdir(shots, { recursive: true });
        await page.screenshot({ path: path.join(shots, name), fullPage: true, animations: "disabled" });
      }
    }
    assert(await page.locator("#process-button").isDisabled());
    assert(await page.locator("#step-results").isDisabled());
    assert.equal(await visible("#results-section"), false);
    assert(await page.locator("#mode-simple").isChecked());
    assert.equal(await visible("#qc-settings-group"), false);
    assert.equal(await page.locator(".hc-logo img").evaluate(img => img.complete && img.naturalWidth > 0), true);
    for (const width of [1440, 900, 610, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await overflow(), false, `Setup overflows at ${width}px`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await screenshot("01-setup.png");

    // Native dialogs: transition between them, close button, Escape and backdrop.
    await page.locator(".hc-header [data-hc-dialog='hc-about']").click();
    assert(await visible("#hc-about"));
    await page.locator("#hc-about [data-hc-dialog='hc-how']").click();
    assert.equal(await visible("#hc-about"), false);
    assert(await visible("#hc-how"));
    await page.keyboard.press("Escape");
    assert.equal(await visible("#hc-how"), false);
    await page.locator(".hc-header [data-hc-dialog='hc-about']").click();
    await page.locator("#hc-about [data-hc-close]").last().click();
    await page.locator(".hc-header [data-hc-dialog='hc-how']").click();
    await page.mouse.click(2, 2);
    assert.equal(await visible("#hc-how"), false);

    // Template download is a real header-only CSV.
    let pending = page.waitForEvent("download");
    await page.locator("#download-template").click();
    const template = await pending;
    assert.equal(template.suggestedFilename(), "BioSample-template.csv");
    assert.equal(await fs.readFile(await template.path(), "utf8"), header + "\n");

    await page.locator("#file-input").setInputFiles([first, second]);
    assert.equal(await page.locator(".file-chip").count(), 2);
    await page.locator("#mode-qc").check();
    await analyze();
    assert(await visible("#results-section"));
    assert.equal(await page.locator("#step-results").getAttribute("aria-current"), "step");
    const output = await page.evaluate(() => state.outputs);
    assert.equal(output.summary.length, 3);
    assert.equal(output.measurements.length, 10);
    assert.equal(output.summary[0].CleanMean, 1);
    assert.equal(output.summary[0].DiscardedReplicateCount, 1);
    assert.equal(await page.locator("#quick-results-table tbody tr").count(), 2);
    assert.equal(await page.locator("#quick-results-table .status-cleaned").count(), 1);
    assert.equal(await page.locator("#quick-results-table .no-data").count(), 1);
    assert.equal((await page.locator("#cv-chart").textContent()).includes("undefined"), false);
    await screenshot("02-results.png");

    await page.locator("#copy-results-btn").click();
    await page.waitForFunction(() => document.getElementById("toast-region").textContent.includes("Results copied"));
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    assert(clipboard.includes("Glucose (g/L) Mean"));
    assert(clipboard.includes("CLEANED"));
    for (const [id, name, kind] of [
      ["download-summary", "ysi_summary.csv", "summary"],
      ["download-measurements", "ysi_measurements_annotated.csv", "measurements"],
      ["download-outliers", "ysi_outliers.csv", "outliers"],
      ["download-manifest", "ysi_file_manifest.csv", "manifest"],
    ]) {
      pending = page.waitForEvent("download");
      await page.locator("#" + id).click();
      const download = await pending;
      assert.equal(download.suggestedFilename(), name);
      const contents = await fs.readFile(await download.path(), "utf8");
      assert.equal(contents, await page.evaluate(key => toCsv(state.outputs[key]), kind));
    }
    await page.locator("#measurements-link").click();
    assert(await page.locator("#measurements-details").evaluate(el => el.open));
    for (const width of [1440, 900, 610, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await overflow(), false, `Results overflow at ${width}px`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await screenshot("03-mobile-results.png");
    await page.locator("#edit-setup").click();
    await page.locator("#toast-region").evaluate(el => el.replaceChildren());
    await screenshot("04-mobile-setup.png");
    assert.equal(await page.locator(".file-chip").count(), 2);
    assert.equal(await page.locator("#step-results").isDisabled(), false);
    await page.locator("#step-results").click();
    assert.deepEqual(await page.evaluate(() => state.outputs), output);
    await page.locator("#step-setup").click();
    await page.locator("#cv-threshold").fill("10");
    assert(await page.locator("#step-results").isDisabled());
    assert.equal(await page.evaluate(() => state.outputs), null);
    await analyze();
    assert((await page.locator("#results-config").textContent()).includes("CV ≤ 10%"));
    await page.locator("#edit-setup").click();

    // Invalid input cannot expose results from a previous run.
    await page.locator("#file-input").setInputFiles(file("bad.csv", "WellId,Concentration\nA01,1"));
    await analyze();
    assert(await visible("#csv-spec"));
    assert.equal(await page.locator(".is-missing").count(), 3);
    assert(await page.locator("#step-results").isDisabled());
    assert((await page.locator("#status-box").textContent()).includes("Missing required column"));
    await page.locator("#file-input").setInputFiles(file("empty.csv", header));
    await analyze();
    assert((await page.locator("#status-box").textContent()).includes("do not contain any data rows"));
    await page.locator("#file-input").setInputFiles(file("negative.csv", csv(["P,B,A01,Glucose,-1,g/L,Complete"])));
    await analyze();
    assert((await page.locator("#status-box").textContent()).includes("No valid measurements"));
    await page.locator("#file-input").setInputFiles(file("readme.txt", "text"));
    assert(await page.locator("#process-button").isDisabled());

    // Drop path and the no-flags empty state.
    await page.locator("#dropzone").evaluate((el, text) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([text], "BioSample-drop.csv", { type: "text/csv" }));
      el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, csv(["P,B,A01,Glucose,1,g/L,Complete", "P,B,A01,Glucose,1,g/L,Complete", "P,B,A01,Glucose,1,g/L,Complete"]));
    await analyze();
    assert((await page.locator("#outliers-table").textContent()).includes("No flagged replicates"));
    await page.locator("#edit-setup").click();
    await page.locator("#cv-threshold").fill("0");
    await analyze();
    assert.equal((await page.locator("#cv-chart").innerHTML()).includes("NaN"), false);
    await page.locator("#edit-setup").click();
    await page.locator("#file-input").setInputFiles(file("single.csv", csv(["P,B,A01,Glucose,1,g/L,Complete"])));
    await analyze();
    const cells = await page.locator("#quick-results-table tbody td").allTextContents();
    assert.deepEqual(cells.slice(3, 6), ["1.0000", "—", "—"]);
    await page.locator("#copy-results-btn").click();
    await page.waitForFunction(async () => (await navigator.clipboard.readText()).includes("1.0000\t\t\tPASS"));

    // Simple grouping and plate/source separation retain the remote behavior.
    await page.locator("#edit-setup").click();
    await page.locator("#mode-simple").check();
    await page.locator("#file-input").setInputFiles([first, second]);
    await analyze();
    assert.equal(await visible("#chart-panel"), false);
    assert.equal(await visible("#flags-panel"), false);
    assert.equal(await visible("#download-outliers"), false);
    assert.equal(await visible("#measurements-details"), false);
    assert.equal(await page.evaluate(() => state.outputs.summary[0].Mean), 1.1125);
    assert.equal(await page.evaluate(() => state.outputs.summary[0].N), 4);
    await page.locator("#copy-results-btn").click();
    await page.waitForFunction(async () => (await navigator.clipboard.readText()).includes("1.1125"));
    await page.locator("#edit-setup").click();
    const plates = csv(["P1,B,A01,Glucose,1,g/L,Complete", "P2,B,A01,Glucose,2,g/L,Complete"]);
    await page.locator("#file-input").setInputFiles([file("plates-1.csv", plates), file("plates-2.csv", plates)]);
    for (const mode of ["simple", "qc"]) {
      await page.locator("#mode-" + mode).check();
      await analyze();
      assert.equal(await page.evaluate(() => state.outputs.summary.length), 4);
      assert.equal(await page.locator("#quick-results-table tbody tr").count(), 4);
      await page.locator("#edit-setup").click();
    }

    // The same control correction works on raw simple means and cleaned QC means.
    const correctedInput = csv([
      "P,B,CTRL,Glucose,2,g/L,Complete", "P,B,CTRL,Glucose,2,g/L,Complete", "P,B,CTRL,Glucose,2,g/L,Complete",
      "P,B,CTRL,Lactate,0.2,g/L,Complete", "P,B,CTRL,Lactate,0.2,g/L,Complete", "P,B,CTRL,Lactate,0.2,g/L,Complete",
      "P,B,SAMPLE,Glucose,4,g/L,Complete", "P,B,SAMPLE,Glucose,4.04,g/L,Complete",
      "P,B,SAMPLE,Glucose,3.96,g/L,Complete", "P,B,SAMPLE,Glucose,8,g/L,Complete",
      "P,B,SAMPLE,Lactate,1.2,g/L,Complete", "P,B,SAMPLE,Lactate,1.21,g/L,Complete", "P,B,SAMPLE,Lactate,1.19,g/L,Complete",
    ]);
    await page.locator("#file-input").setInputFiles(file("control.csv", correctedInput));
    await page.locator(".correction-settings > summary").click();
    await page.locator("#correction-enabled").check();
    await page.locator("#correction-well").fill("CTRL");
    await page.locator("#cv-threshold").fill("5");
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const [mode, expectedMean] of [["simple", "15.0000"], ["qc", "12.0000"]]) {
      await page.locator("#mode-" + mode).check();
      if (mode === "qc") await screenshot("05-control-correction.png");
      await analyze();
      const sample = await page.evaluate(() => state.outputs.corrected.find(row => row.Well === "SAMPLE"));
      assert.equal(sample["Glucose (g/L) Corr. Mean"], expectedMean);
      assert.equal(sample["Lactate (g/L) Corr. Mean"], "1.0000");
      assert(await visible("#download-corrected"));
      assert((await page.locator("#correction-status").textContent()).includes("Control correction applied"));
      pending = page.waitForEvent("download");
      await page.locator("#download-corrected").click();
      const corrected = await pending;
      assert.equal(corrected.suggestedFilename(), "ysi_corrected.csv");
      assert.equal(await fs.readFile(await corrected.path(), "utf8"), await page.evaluate(() => toCsv(state.outputs.corrected)));
      await page.locator("#edit-setup").click();
    }
    await page.locator("#correction-well").fill("MISSING");
    await analyze();
    assert.equal(await visible("#download-corrected"), false);
    assert((await page.locator("#correction-status").textContent()).includes("was not found"));
    await page.locator("#edit-setup").click();
    await page.locator("#correction-enabled").uncheck();
    assert(await page.locator("#step-results").isDisabled());
    await analyze();
    assert.equal(await visible("#correction-status"), false);

    // Footer citation, pause and reduced motion.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator("[data-sig-cite]").click();
    assert(await visible("#sig-citation"));
    await page.locator("[data-sig-copy]").click();
    assert((await page.evaluate(() => navigator.clipboard.readText())).includes("YSI Processor"));
    assert.equal(await page.locator("[data-sig-toggle]").isVisible(), false);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator("[data-sig-toggle]").click();
    assert.equal(await page.locator("[data-sig-toggle]").getAttribute("aria-label"), "Play animation");
    await page.locator("[data-sig-toggle]").click();
    assert.equal(await page.locator("[data-sig-toggle]").getAttribute("aria-label"), "Pause animation");
    assert.equal(await page.locator(".ysi-well").count(), 24);
    assert.equal(await page.locator(".ysi-filled-well").count(), 3);
    assert.equal(await page.locator(".ysi-reading").count(), 9);
    assert.equal(await page.locator(".ysi-mean-bar").count(), 3);

    // Run the footer clock through three wells → zoom with triplicates → means.
    const motionPage = await context.newPage();
    motionPage.on("pageerror", error => errors.push(error.message));
    await motionPage.clock.install();
    await motionPage.emulateMedia({ reducedMotion: "no-preference" });
    await motionPage.goto(`http://127.0.0.1:${server.address().port}/`);
    await motionPage.locator("[data-ysi-plate]").scrollIntoViewIfNeeded();
    await motionPage.clock.runFor(2000);
    const animation = motionPage.locator("[data-ysi-plate]");
    const rack = motionPage.locator(".ysi-rack");
    const readings = motionPage.locator(".ysi-reading");
    const meanBars = motionPage.locator(".ysi-mean-bar");
    const rings = motionPage.locator(".ysi-focus-ring");
    const opacities = (locator) => locator.evaluateAll(nodes => nodes.map(node => Number(node.getAttribute("opacity"))));
    async function footerCapture(name) {
      if (captureFooter) {
        await fs.mkdir(shots, { recursive: true });
        await motionPage.locator(".sig").screenshot({ path: path.join(shots, name), animations: "disabled" });
      }
    }
    assert(Number(await rack.getAttribute("opacity")) > .99);
    assert((await opacities(motionPage.locator(".ysi-filled-well"))).every(value => value > .99));
    assert((await opacities(readings)).every(value => value === 0));
    const colors = await motionPage.locator(".ysi-sample").evaluateAll(nodes => nodes.map(node => node.getAttribute("fill")));
    assert.deepEqual(colors, ["#a3b3b8", "#5cd6e9", "#b68cf5"]);
    assert.equal(await motionPage.locator(".ysi-well[stroke='#7f939b']").count(), 21);
    assert.deepEqual(await motionPage.locator(".ysi-sample").evaluateAll(nodes => nodes.map(node => node.querySelectorAll(".ysi-reading").length)), [3, 3, 3]);
    await footerCapture("06-footer-r24.png");
    await motionPage.clock.runFor(2200);
    assert((await rings.evaluateAll(nodes => nodes.map(node => Number(node.getAttribute("r"))))).every(radius => radius > 8 && radius < 32));
    assert((await opacities(readings)).every(value => value === 0), "Readings appear after the zoom");
    await motionPage.clock.runFor(1800);
    assert.equal(Number(await rack.getAttribute("opacity")), 0);
    assert((await opacities(readings)).every(value => value > .99));
    assert.deepEqual(await readings.allTextContents(), ["1.8", "2.0", "2.2", "3.6", "3.9", "4.2", "2.7", "3.0", "3.3"]);
    assert((await rings.evaluateAll(nodes => nodes.map(node => Number(node.getAttribute("r"))))).every(radius => Math.abs(radius - 32) < .001));
    async function assertReadingsInsideWells() {
      const bounds = await motionPage.locator(".ysi-sample").evaluateAll(nodes => nodes.map(node => {
        const radius = Number(node.querySelector(".ysi-focus-ring").getAttribute("r"));
        return { radius, corners: [...node.querySelectorAll(".ysi-reading")].flatMap(reading => {
          const box = reading.getBBox();
          return [box.x, box.x + box.width].flatMap(x => [box.y, box.y + box.height].map(y => Math.hypot(x, y)));
        }) };
      }));
      assert(bounds.every(({radius, corners}) => corners.every(distance => distance < radius)), `Each well contains all three readings: ${JSON.stringify(bounds)}`);
    }
    await assertReadingsInsideWells();
    await footerCapture("07-footer-readings.png");
    await motionPage.setViewportSize({ width: 390, height: 1000 });
    await animation.scrollIntoViewIfNeeded();
    await assertReadingsInsideWells();
    assert.equal(await motionPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await footerCapture("09-footer-readings-mobile.png");
    await motionPage.setViewportSize({ width: 1440, height: 1000 });
    await animation.scrollIntoViewIfNeeded();
    await motionPage.clock.runFor(4000);
    assert((await opacities(readings)).every(value => value === 0));
    assert((await opacities(rings)).every(value => value === 0));
    assert((await opacities(motionPage.locator(".ysi-filled-well"))).every(value => value === 0));
    const heights = await meanBars.evaluateAll(nodes => nodes.map(node => Number(node.getAttribute("height"))));
    [2.0, 3.9, 3.0].forEach((mean, i) => assert(Math.abs(heights[i] - mean * 68 / 4.5) < .01));
    assert.deepEqual(await meanBars.evaluateAll(nodes => nodes.map(node => node.getAttribute("fill"))), ["#a3b3b8", "#5cd6e9", "#b68cf5"]);
    assert.deepEqual(await motionPage.locator(".ysi-mean-value").allTextContents(), ["2.0", "3.9", "3.0"]);
    await footerCapture("08-footer-means.png");
    await motionPage.locator("[data-sig-toggle]").click();
    const paused = await animation.innerHTML();
    await motionPage.clock.runFor(2000);
    assert.equal(await animation.innerHTML(), paused);
    await motionPage.locator("[data-sig-toggle]").click();
    await motionPage.clock.runFor(3000);
    assert(Number(await rack.getAttribute("opacity")) > .99, "Animation restarts at the R24 rack");
    await motionPage.emulateMedia({ reducedMotion: "reduce" });
    await motionPage.locator("[data-sig-toggle]").waitFor({ state: "hidden" });
    const still = await animation.innerHTML();
    await motionPage.clock.runFor(4000);
    assert.equal(await animation.innerHTML(), still);
    assert(Number(await rack.getAttribute("opacity")) > .99);
    assert.equal(await motionPage.locator("[data-sig-toggle]").isVisible(), false);
    await motionPage.emulateMedia({ reducedMotion: "no-preference" });
    await motionPage.locator("[data-sig-toggle]").waitFor({ state: "visible" });
    await motionPage.setViewportSize({ width: 1440, height: 400 });
    await motionPage.evaluate(() => window.scrollTo(0, 0));
    assert(await animation.evaluate(node => node.getBoundingClientRect().top >= innerHeight));
    await motionPage.clock.runFor(200);
    const offscreen = await animation.innerHTML();
    await motionPage.clock.runFor(6000);
    assert.equal(await animation.innerHTML(), offscreen, "Off-screen animation stays paused");
    for (const width of [1440, 900, 610, 390]) {
      await motionPage.setViewportSize({ width, height: 1000 });
      assert.equal(await motionPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    await motionPage.close();
    assert.equal(requests.some(url => !url.startsWith("http://127.0.0.1:")), false);
    assert.deepEqual(errors, []);

    if (capture) {
      const iconPage = await context.newPage();
      await iconPage.setViewportSize({ width: 180, height: 180 });
      const svg = await fs.readFile(path.join(root, "assets/brand/ysi-mark.svg"), "utf8");
      await iconPage.setContent('<body style="margin:0;background:white">' + svg + '</body>');
      await iconPage.screenshot({ path: path.join(root, "assets/brand/ysi-icon-180.png") });
    }
    console.log("PASS: upload/drop, dialogs, steps, stale results, simple/QC modes, plate/source isolation, control correction in both modes, five CSV exports, clipboard, error states, zero CV, footer and responsive layouts.");
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
