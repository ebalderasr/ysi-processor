/* YSI-specific illustration, mounted before the shared HostCell signature.
 * Keep the shared banner, citation and kit intact; opt this host out of the
 * default culture animation. Values below are illustrative, never uploaded data.
 */
(() => {
    "use strict";

    const host = document.querySelector("[data-sig-plots]");
    if (!host) return;
    host.removeAttribute("data-sig-plots");
    host.dataset.ysiPlate = "";
    host.setAttribute("aria-label", "Illustration: a YSI R24 rack with three filled wells, one gray, one cyan and one violet, and twenty-one empty wells. The view zooms into the three wells to show three measurements inside each, then each triplicate combines into a mean bar.");

    const GROUPS = [
        {color: "#a3b3b8", values: [1.8, 2.0, 2.2]},
        {color: "#5cd6e9", values: [3.6, 3.9, 4.2]},
        {color: "#b68cf5", values: [2.7, 3.0, 3.3]},
    ];
    const BASE = 101, SCALE = 68 / 4.5, BAR_WIDTH = 38;
    const TO_ZOOM = [3.5, 4.9], TO_VALUES = [4.9, 5.5], TO_BARS = [7.5, 8.9], CLEAR = [11.6, 12.2];
    const ZOOM_SCALE = 4, FOCUS_Y = 66, READING_GAP = 16;
    const CYCLE = 12.5, STILL = 2.5, STAGGER = .12;
    const ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    const progress = (t, [from, to]) => ease(Math.min(1, Math.max(0, (t - from) / (to - from))));
    const mix = (a, b, t) => a + (b - a) * t;
    const attr = (node, name, value) => node.setAttribute(name, value.toFixed(3));

    const wells = Array.from({length: 24}, (_, i) => {
        const row = Math.floor(i / 8), column = i % 8;
        return {x: 132 + column * 31, y: 48 + row * 22, row, column};
    });
    const groups = GROUPS.map((group, i) => {
        const mean = group.values.reduce((total, value) => total + value, 0) / 3;
        return {...group, well: wells[10 + i], focusX: 240 + (i - 1) * 31 * ZOOM_SCALE,
            x: 160 + i * 80, top: BASE - mean * SCALE, mean};
    });
    host.innerHTML = `<svg class="ysi-rack-animation" viewBox="0 0 480 120" aria-hidden="true">
      <defs><clipPath id="ysi-rack-viewport"><rect x="90" y="23" width="300" height="84"/></clipPath></defs>
      <g class="ysi-stage-labels">
        <text x="240" y="13">YSI R24</text>
        <text x="240" y="13" opacity="0">Replicate readings</text>
        <text x="240" y="13" opacity="0">Mean concentration</text>
      </g>
      <g clip-path="url(#ysi-rack-viewport)"><g class="ysi-rack">
        <rect class="ysi-rack-outline" x="102" y="23" width="276" height="83" rx="7"/>
        ${Array.from({length: 8}, (_, i) => `<text class="ysi-position-label" x="${132 + i * 31}" y="34">${i + 1}</text>`).join("")}
        ${["A", "B", "C"].map((label, i) => `<text class="ysi-position-label" x="116" y="${51 + i * 22}">${label}</text>`).join("")}
        ${wells.map(well => `<circle class="ysi-well" cx="${well.x}" cy="${well.y}" r="8" fill="none" stroke="${groups.find(group => group.well === well)?.color || "#7f939b"}"/>`).join("")}
      </g></g>
      <g class="ysi-mean-chart" opacity="0">
        <path class="ysi-chart-axis" d="M126 28V101H354"/>
        ${groups.map(group => `<rect class="ysi-mean-bar" x="${group.x - BAR_WIDTH / 2}" y="${BASE}" width="${BAR_WIDTH}" height="0" fill="${group.color}"/>`).join("")}
        ${groups.map((group, i) => `<text class="ysi-group-label" x="${group.x}" y="116" fill="${group.color}">${["A", "B", "C"][i]}</text>`).join("")}
        ${groups.map(group => `<text class="ysi-mean-value" x="${group.x}" y="${group.top - 5}" fill="${group.color}" opacity="0">${group.mean.toFixed(1)}</text>`).join("")}
      </g>
      ${groups.map(group => `<g class="ysi-sample" fill="${group.color}" transform="translate(${group.well.x} ${group.well.y})">
        <circle class="ysi-focus-ring" r="8" fill="none" stroke="${group.color}" opacity="0"/>
        <circle class="ysi-filled-well" r="6.3"/>
        ${group.values.map((value, k) => `<text class="ysi-reading" y="${(k - 1) * READING_GAP}" dy=".35em" opacity="0">${value.toFixed(1)}</text>`).join("")}
      </g>`).join("")}
    </svg>`;
    const rack = host.querySelector(".ysi-rack");
    const chart = host.querySelector(".ysi-mean-chart");
    const labels = [...host.querySelectorAll(".ysi-stage-labels text")];
    const bars = [...host.querySelectorAll(".ysi-mean-bar")];
    const means = [...host.querySelectorAll(".ysi-mean-value")];
    const samples = [...host.querySelectorAll(".ysi-sample")].map(node => ({
        node, ring: node.querySelector(".ysi-focus-ring"), circle: node.querySelector(".ysi-filled-well"),
        readings: [...node.querySelectorAll(".ysi-reading")],
    }));

    function render(time) {
        const clear = progress(time, CLEAR);
        const zoom = progress(time, TO_ZOOM), combined = progress(time, TO_BARS);
        const zoomScale = mix(1, ZOOM_SCALE, zoom);
        const centerX = mix(225, 240, zoom), centerY = mix(70, FOCUS_Y, zoom);
        const appear = progress(time, [0, .8]);
        rack.setAttribute("transform", `translate(${centerX.toFixed(3)} ${centerY.toFixed(3)}) scale(${zoomScale.toFixed(3)}) translate(-225 -70)`);
        attr(rack, "opacity", appear * (1 - progress(zoom, [0, .7])));
        attr(chart, "opacity", combined * (1 - clear));
        attr(labels[0], "opacity", appear * (1 - progress(time, [3.5, 4.2])));
        attr(labels[1], "opacity", progress(time, [4.2, 4.9]) * (1 - progress(time, [7.5, 8.2])));
        attr(labels[2], "opacity", progress(time, [8.2, 8.9]) * (1 - clear));

        groups.forEach((group, i) => {
            const t = Math.max(0, time - i * STAGGER);
            const combine = progress(t, TO_BARS);
            const grow = progress(combine, [.45, 1]);
            const height = (BASE - group.top) * grow * (1 - clear);
            attr(bars[i], "height", height);
            attr(bars[i], "y", BASE - height);
            attr(means[i], "opacity", progress(combine, [.85, 1]) * (1 - clear));

            const sample = samples[i], gathered = progress(combine, [0, .7]);
            const x = mix(mix(group.well.x, group.focusX, zoom), group.x, gathered);
            const y = mix(mix(group.well.y, FOCUS_Y, zoom), group.top, gathered);
            sample.node.setAttribute("transform", `translate(${x.toFixed(3)} ${y.toFixed(3)})`);
            attr(sample.ring, "r", 8 * zoomScale * (1 - gathered));
            attr(sample.ring, "opacity", progress(zoom, [0, .2]) * (1 - progress(combine, [0, .55])) * (1 - clear));
            attr(sample.circle, "r", 6.3 * zoomScale * (1 - gathered));
            attr(sample.circle, "opacity", appear * (1 - .86 * zoom) * (1 - progress(combine, [0, .55])) * (1 - clear));

            sample.readings.forEach((readingNode, k) => {
                const reading = progress(t - k * .04, TO_VALUES);
                attr(readingNode, "y", (k - 1) * READING_GAP * (1 - gathered));
                attr(readingNode, "opacity", progress(reading, [.25, .9]) * (1 - progress(combine, [.4, .8])) * (1 - clear));
            });
        });
    }

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const button = host.parentElement.querySelector("[data-sig-toggle]");
    let time = 0, last = null, frame = 0, visible = false, paused = false;
    function tick(now) {
        if (reduced.matches || !visible || document.hidden || paused) {
            update();
            return;
        }
        if (last !== null) time = (time + Math.min(.1, (now - last) / 1000)) % CYCLE;
        last = now;
        render(time);
        frame = requestAnimationFrame(tick);
    }
    function update() {
        cancelAnimationFrame(frame);
        last = null;
        button.hidden = reduced.matches;
        button.setAttribute("aria-label", paused ? "Play animation" : "Pause animation");
        button.classList.toggle("is-paused", paused);
        if (reduced.matches) render(STILL);
        else if (visible && !document.hidden && !paused) frame = requestAnimationFrame(tick);
    }
    button.addEventListener("click", () => { paused = !paused; update(); });
    reduced.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(host);
    render(reduced.matches ? STILL : 0);
    update();
})();
