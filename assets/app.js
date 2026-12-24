const REQUIRED_COLUMN_ALIASES = {
  plate: ["PlateSequenceName", "PlateName", "PlateSequence", "PlateID"],
  batch: ["BatchName", "Batch", "BatchID", "BatchId"],
  well: ["WellId", "WellID", "Well", "Position"],
  chemistry: ["ChemistryId", "ChemistryID", "Chemistry", "Analyte"],
  concentration: ["Concentration", "Result", "Value"],
};

const OPTIONAL_COLUMN_ALIASES = {
  state: ["CompletionState", "Status", "ResultState"],
  sample: ["SampleSequenceName", "SampleName", "SampleId", "SampleID"],
  timestamp: ["LocalCompletionTime", "DateTime", "Timestamp", "Date"],
  error: ["Errors", "Error", "ErrorMessage", "SensorStatus", "InstrumentStatus"],
  units: ["Units", "Unit", "MeasurementUnits", "Measurement Units"],
};

// Preferred display order for chemistry analytes
const CHEMISTRY_ORDER = ["Glucose", "Lactate", "Glutamine", "Glutamate"];

const METADATA_COLUMNS = [
  "SourceFile",
  "BatchName",
  "PlateSequenceName",
  "SampleSequenceName",
  "LocalCompletionTime",
  "DateTime",
  "InstrumentName",
  "InstrumentId",
  "AnalyzerName",
  "Operator",
  "Lot",
  "SensorStatus",
  "CompletionState",
  "Errors",
  "Error",
  "ErrorMessage",
];

const state = {
  files: [],
  outputs: null,
  revision: 0,
  processing: false,
};

const dom = {
  fileInput: document.getElementById("file-input"),
  processButton: document.getElementById("process-button"),
  setupForm: document.getElementById("setup-form"),
  setupSection: document.getElementById("setup-section"),
  resultsSection: document.getElementById("results-section"),
  stepSetup: document.getElementById("step-setup"),
  stepResults: document.getElementById("step-results"),
  formatToggle: document.getElementById("format-toggle"),
  csvSpec: document.getElementById("csv-spec"),
  fileList: document.getElementById("file-list"),
  statusBox: document.getElementById("status-box"),
  manifestPreview: document.getElementById("manifest-preview"),
  dropzone: document.getElementById("dropzone"),
  cvThreshold: document.getElementById("cv-threshold"),
  modzThreshold: document.getElementById("modz-threshold"),
  iqrMultiplier: document.getElementById("iqr-multiplier"),
  consensusFlags: document.getElementById("consensus-flags"),
  runSummary: document.getElementById("run-summary"),
  chartPanel: document.getElementById("chart-panel"),
  cvChart: document.getElementById("cv-chart"),
  flagsPanel: document.getElementById("flags-panel"),
  measurementsDetails: document.getElementById("measurements-details"),
  outliersTable: document.getElementById("outliers-table"),
  measurementsTable: document.getElementById("measurements-table"),
  downloadSummary: document.getElementById("download-summary"),
  downloadMeasurements: document.getElementById("download-measurements"),
  downloadOutliers: document.getElementById("download-outliers"),
  downloadManifest: document.getElementById("download-manifest"),
  downloadCorrected: document.getElementById("download-corrected"),
  correctionEnabled: document.getElementById("correction-enabled"),
  correctionWell: document.getElementById("correction-well"),
  correctionDetail: document.getElementById("correction-detail"),
  quickResultsPanel: document.getElementById("quick-results-panel"),
  quickResultsTable: document.getElementById("quick-results-table"),
  copyResultsBtn: document.getElementById("copy-results-btn"),
};

function initializeApp() {
  dom.fileInput.addEventListener("change", (event) => setFiles(Array.from(event.target.files || [])));
  dom.setupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    processFiles();
  });
  dom.setupForm.addEventListener("invalid", (event) => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }, true);
  [dom.cvThreshold, dom.modzThreshold, dom.iqrMultiplier, dom.consensusFlags].forEach((input) => {
    input.addEventListener("input", () => {
      invalidateOutputs();
      updateStatus(state.files.length ? "Settings changed. Analyze files to update results." : "Choose your BioSample files to begin.");
    });
  });
  dom.stepSetup.addEventListener("click", () => showStep("setup"));
  dom.stepResults.addEventListener("click", () => showStep("results"));
  document.getElementById("edit-setup").addEventListener("click", () => showStep("setup"));
  dom.formatToggle.addEventListener("click", () => setFormatOpen(dom.csvSpec.hidden));
  document.getElementById("download-template").addEventListener("click", () => {
    const columns = ["PlateSequenceName", "BatchName", "WellId", "ChemistryId", "Concentration", "Units", "CompletionState"];
    downloadCsv(columns.join(",") + "\n", "BioSample-template.csv");
  });
  document.getElementById("measurements-link").addEventListener("click", () => {
    dom.measurementsDetails.open = true;
  });
  document.querySelectorAll('input[name="analysis-mode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      syncModeVisibility();
      invalidateOutputs();
      updateStatus(state.files.length ? "Analysis mode changed. Analyze files to update results." : "Choose your BioSample files to begin.");
    });
  });
  [dom.correctionEnabled, dom.correctionWell, ...document.querySelectorAll(".corr-type-select, .corr-expected")].forEach((input) => {
    input.addEventListener("input", () => {
      syncCorrectionFields();
      invalidateOutputs();
      updateStatus(state.files.length ? "Correction settings changed. Analyze files to update results." : "Choose your BioSample files to begin.");
    });
  });
  dom.downloadSummary.addEventListener("click", () => downloadOutput("summary", "ysi_summary.csv"));
  dom.downloadMeasurements.addEventListener("click", () => downloadOutput("measurements", "ysi_measurements_annotated.csv"));
  dom.downloadOutliers.addEventListener("click", () => downloadOutput("outliers", "ysi_outliers.csv"));
  dom.downloadManifest.addEventListener("click", () => downloadOutput("manifest", "ysi_file_manifest.csv"));
  dom.downloadCorrected.addEventListener("click", () => downloadOutput("corrected", "ysi_corrected.csv"));
  dom.copyResultsBtn.addEventListener("click", copyResultsTable);

  ["dragenter", "dragover"].forEach((eventName) => {
    dom.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dom.dropzone.classList.add("drag-over");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dom.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dom.dropzone.classList.remove("drag-over");
    });
  });
  dom.dropzone.addEventListener("drop", (event) => {
    const files = Array.from(event.dataTransfer?.files || []);
    setFiles(files);
  });
  syncModeVisibility();
  syncCorrectionFields();
}

function syncModeVisibility() {
  const isQc = getMode() === "qc";
  const settings = document.getElementById("qc-settings-group");
  settings.hidden = !isQc;
  settings.querySelectorAll("input").forEach((input) => { input.disabled = !isQc; });
  document.querySelectorAll(".mode-card").forEach((card) => {
    card.classList.toggle("selected", card.querySelector("input").checked);
  });
}

function syncCorrectionFields() {
  const enabled = dom.correctionEnabled.checked;
  dom.correctionDetail.hidden = !enabled;
  dom.correctionWell.disabled = !enabled;
  document.querySelectorAll(".corr-row").forEach((row) => {
    const select = row.querySelector(".corr-type-select");
    const expected = row.querySelector(".corr-expected");
    select.disabled = !enabled;
    expected.disabled = !enabled || select.value !== "multiplicative";
    row.querySelector(".corr-unit").textContent = select.value === "multiplicative" ? row.dataset.unit : "";
  });
}

function setFiles(files) {
  invalidateOutputs();
  clearColumnIssues();
  dom.dropzone.classList.remove("dz-invalid", "dz-ready");
  if (files.some((file) => !file.name.toLowerCase().endsWith(".csv"))) {
    state.files = [];
    dom.fileInput.value = "";
    dom.fileList.replaceChildren();
    dom.processButton.disabled = true;
    dom.dropzone.classList.add("dz-invalid");
    updateStatus("Choose CSV files exported from YSI BioSample.", true);
    return;
  }
  state.files = files;
  dom.processButton.disabled = !files.length || state.processing;
  dom.fileList.innerHTML = "";
  if (!files.length) {
    dom.fileList.textContent = "";
    updateStatus("Choose your BioSample files to begin.");
    return;
  }

  files.forEach((file) => {
    const chip = document.createElement("li");
    chip.className = "file-chip";
    const name = document.createElement("span");
    name.textContent = file.name;
    const size = document.createElement("span");
    size.className = "file-size";
    size.textContent = `${formatNumber(file.size / 1024, 1)} KB`;
    chip.append(name, size);
    dom.fileList.appendChild(chip);
  });
  dom.dropzone.classList.add("dz-ready");
  updateStatus("Ready to analyze.");
}

function invalidateOutputs() {
  state.revision += 1;
  state.outputs = null;
  dom.stepResults.disabled = true;
}

function showStep(step) {
  const results = step === "results";
  if (results && !state.outputs) return;
  dom.setupSection.hidden = results;
  dom.resultsSection.hidden = !results;
  [dom.stepSetup, dom.stepResults].forEach((button) => button.removeAttribute("aria-current"));
  (results ? dom.stepResults : dom.stepSetup).setAttribute("aria-current", "step");
  window.scrollTo(0, 0);
  (results ? document.getElementById("results-heading") : dom.fileInput).focus({ preventScroll: true });
}

function setFormatOpen(open) {
  dom.csvSpec.hidden = !open;
  dom.formatToggle.setAttribute("aria-expanded", String(open));
}

function clearColumnIssues() {
  document.querySelectorAll("[data-column]").forEach((row) => row.classList.remove("is-missing"));
}

function markColumnIssues(rows) {
  const headers = Object.keys(rows[0] || {});
  let missing = false;
  document.querySelectorAll("[data-column]").forEach((row) => {
    const absent = !REQUIRED_COLUMN_ALIASES[row.dataset.column].some((alias) => headers.includes(alias));
    row.classList.toggle("is-missing", absent);
    missing ||= absent;
  });
  if (missing) setFormatOpen(true);
}

async function processFiles() {
  if (state.processing || !dom.setupForm.reportValidity()) return;
  if (!state.files.length) {
    updateStatus("Choose at least one BioSample CSV file first.", true);
    return;
  }

  const revision = state.revision;
  const files = [...state.files];
  state.processing = true;
  dom.processButton.disabled = true;
  dom.setupForm.setAttribute("aria-busy", "true");
  updateStatus("Reading files and computing replicate QC...");
  try {
    const mode = getMode();
    const config = mode === "qc" ? getConfig() : null;
    const correction = getCorrectionConfig();
    const rawRows = [];
    for (const file of files) {
      const text = await file.text();
      const rows = parseCsv(text).map((row) => ({ ...row, SourceFile: file.name }));
      rawRows.push(...rows);
    }
    if (revision !== state.revision) return;

    if (!rawRows.length) {
      throw new Error("The selected files do not contain any data rows.");
    }

    markColumnIssues(rawRows);
    const columns = resolveColumns(rawRows);
    const measurements = prepareMeasurements(rawRows, columns);
    if (!measurements.length) {
      throw new Error("No valid measurements found. Check concentrations and completion states in your CSV files.");
    }
    const annotated = mode === "qc" ? annotateReplicates(measurements, config) : measurements;
    const summary = mode === "qc" ? buildSummary(annotated, config) : buildSimpleSummary(measurements);
    const outliers = mode === "qc" ? buildOutlierTable(annotated) : [];
    const manifest = buildManifest(rawRows);

    state.outputs = { measurements: annotated, summary, outliers, manifest, config, mode };
    const controlFound = correction.enabled && summary.some((row) => row.WellId === correction.controlWell);
    if (controlFound) {
      state.outputs.corrected = buildCorrectedRows(summary, correction, mode);
    }
    dom.downloadCorrected.hidden = !controlFound;
    const correctionStatus = document.getElementById("correction-status");
    correctionStatus.hidden = !correction.enabled;
    correctionStatus.className = controlFound ? "field-note" : "callout callout-warning";
    correctionStatus.textContent = !correction.enabled ? "" : controlFound
      ? `Control correction applied using ${correction.controlWell}. Download the Corrected CSV for adjusted means and SD.`
      : `Control well "${correction.controlWell}" was not found. Check its ID in Setup to generate corrected results.`;
    renderOutputs();
    updateStatus(`Processed ${annotated.length} measurements across ${summary.length} replicate groups.`);
    dom.stepResults.disabled = false;
    showStep("results");
  } catch (error) {
    if (revision !== state.revision) return;
    dom.dropzone.classList.remove("dz-ready");
    dom.dropzone.classList.add("dz-invalid");
    updateStatus(error.message || "Processing failed.", true);
  } finally {
    state.processing = false;
    dom.setupForm.removeAttribute("aria-busy");
    dom.processButton.disabled = !state.files.length;
  }
}

function getConfig() {
  return {
    cvThreshold: Number(dom.cvThreshold.value || 5),
    modifiedZThreshold: Number(dom.modzThreshold.value || 3.5),
    iqrMultiplier: Number(dom.iqrMultiplier.value || 1.5),
    consensusMinFlags: Math.max(1, Number(dom.consensusFlags.value || 1)),
  };
}

function updateStatus(message, isError = false) {
  dom.statusBox.textContent = message;
  dom.statusBox.classList.toggle("is-error", isError);
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast-msg";
  toast.textContent = message;
  document.getElementById("toast-region").replaceChildren(toast);
  setTimeout(() => toast.remove(), 4000);
}

function resolveColumns(rows) {
  const sampleRow = rows[0] || {};
  const headers = Object.keys(sampleRow);
  const resolved = {};

  Object.entries(REQUIRED_COLUMN_ALIASES).forEach(([logicalName, aliases]) => {
    const match = aliases.find((alias) => headers.includes(alias));
    if (!match) {
      throw new Error(`Missing required column for "${logicalName}". Expected one of: ${aliases.join(", ")}`);
    }
    resolved[logicalName] = match;
  });

  Object.entries(OPTIONAL_COLUMN_ALIASES).forEach(([logicalName, aliases]) => {
    const match = aliases.find((alias) => headers.includes(alias));
    if (match) {
      resolved[logicalName] = match;
    }
  });

  return resolved;
}

function prepareMeasurements(rows, columns) {
  const concentrationKey = columns.concentration;
  const stateKey = columns.state;
  let filtered = rows
    .map((row) => ({ ...row, [concentrationKey]: Number(row[concentrationKey]) }))
    .filter((row) => Number.isFinite(row[concentrationKey]) && row[concentrationKey] >= 0);

  if (stateKey) {
    const anyComplete = filtered.some((row) => String(row[stateKey] || "").trim().toLowerCase() === "complete");
    if (anyComplete) {
      filtered = filtered.filter((row) => String(row[stateKey] || "").trim().toLowerCase() === "complete");
    }
  }

  const groupCounters = new Map();
  return filtered.map((row) => {
    const normalized = {
      PlateSequenceName: String(row[columns.plate] || "").trim(),
      BatchName: String(row[columns.batch] || "").trim(),
      WellId: String(row[columns.well] || "").trim(),
      ChemistryId: String(row[columns.chemistry] || "").trim(),
      Concentration: Number(row[concentrationKey]),
      SourceFile: row.SourceFile || "",
    };
    if (columns.sample) {
      normalized.SampleSequenceName = row[columns.sample] || "";
    }
    if (columns.timestamp) {
      normalized.Timestamp = row[columns.timestamp] || "";
    }
    if (stateKey) {
      normalized.CompletionState = row[stateKey] || "";
    }
    if (columns.error) {
      normalized.ErrorInfo = row[columns.error] || "";
    }
    if (columns.units) {
      normalized.Unit = String(row[columns.units] || "").trim();
    }

    const counterKey = groupKey(normalized);
    const nextIndex = (groupCounters.get(counterKey) || 0) + 1;
    groupCounters.set(counterKey, nextIndex);
    normalized.ReplicateIndex = nextIndex;
    return normalized;
  });
}

function annotateReplicates(measurements, config) {
  const groups = groupBy(measurements, (row) => groupKey(row));
  const annotated = [];
  Array.from(groups.values())
    .sort(sortGroups)
    .forEach((group) => {
      annotated.push(...annotateGroup(group, config));
    });
  return annotated;
}

function annotateGroup(group, config) {
  const values = group.map((row) => row.Concentration);
  const rawMean = mean(values);
  const rawStd = sampleStd(values);
  const rawCV = safeCv(rawMean, rawStd);
  const med = median(values);
  const mad = median(values.map((value) => Math.abs(value - med)));
  const modifiedZScores = mad > 0
    ? values.map((value) => 0.6745 * (value - med) / mad)
    : values.map(() => 0);

  const q1 = quantile(values, 0.25);
  const q3 = quantile(values, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - config.iqrMultiplier * iqr;
  const upperFence = q3 + config.iqrMultiplier * iqr;
  const isModz = values.map((_, index) => values.length >= 3 && Math.abs(modifiedZScores[index]) > config.modifiedZThreshold);
  const isIqr = values.map((value) => values.length >= 3 && iqr > 0 && (value < lowerFence || value > upperFence));
  const leaveOneOutCV = values.map((_, index) => {
    if (values.length <= 2) {
      return Number.NaN;
    }
    const subset = values.filter((__, innerIndex) => innerIndex !== index);
    return safeCv(mean(subset), sampleStd(subset));
  });
  const improvements = leaveOneOutCV.map((value) => rawCV - value);
  const bestImprovement = improvements.reduce((best, value) => Number.isFinite(value) && value > best ? value : best, Number.NEGATIVE_INFINITY);
  const reviewSignal = Boolean(
    (Number.isFinite(rawCV) && rawCV > config.cvThreshold)
    || isModz.some(Boolean)
    || isIqr.some(Boolean)
  );

  const leaveOneOutCandidate = values.map((_, index) => (
    reviewSignal
    && Number.isFinite(bestImprovement)
    && improvements[index] === bestImprovement
    && improvements[index] > 0
    && leaveOneOutCV[index] <= config.cvThreshold
  ));

  let recommended = values.map((_, index) => reviewSignal && (
    Number(isModz[index]) + Number(isIqr[index]) + Number(leaveOneOutCandidate[index])
  ) >= Math.max(1, config.consensusMinFlags));

  if (recommended.filter(Boolean).length > 1) {
    const ranked = recommended
      .map((flag, index) => ({
        index,
        flag,
        score: Number(isModz[index]) + Number(isIqr[index]) + Number(leaveOneOutCandidate[index]),
        improvement: improvements[index],
        deviation: Math.abs(values[index] - med),
      }))
      .filter((entry) => entry.flag)
      .sort((left, right) => (
        right.score - left.score
        || numberOrNegInf(right.improvement) - numberOrNegInf(left.improvement)
        || right.deviation - left.deviation
      ));
    recommended = values.map(() => false);
    recommended[ranked[0].index] = true;
  }

  const cleanedValues = values.filter((_, index) => !recommended[index]);
  const cleanMean = cleanedValues.length ? mean(cleanedValues) : Number.NaN;
  const cleanStd = cleanedValues.length > 1 ? sampleStd(cleanedValues) : Number.NaN;
  const cleanCV = safeCv(cleanMean, cleanStd);

  return group.map((row, index) => ({
    ...row,
    RawMean: rawMean,
    RawStd: rawStd,
    RawCVPercent: rawCV,
    Median: med,
    MAD: mad,
    ModifiedZScore: modifiedZScores[index],
    IQRLowerFence: lowerFence,
    IQRUpperFence: upperFence,
    IsOutlierModifiedZ: isModz[index],
    IsOutlierIQR: isIqr[index],
    LeaveOneOutCVPercent: leaveOneOutCV[index],
    LeaveOneOutCVImprovement: improvements[index],
    IsLeaveOneOutCandidate: leaveOneOutCandidate[index],
    OutlierFlagScore: Number(isModz[index]) + Number(isIqr[index]) + Number(leaveOneOutCandidate[index]),
    RecommendedDiscard: recommended[index],
    CleanMean: cleanMean,
    CleanStd: cleanStd,
    CleanCVPercent: cleanCV,
    ReviewRequired: reviewSignal || recommended[index],
    ReplicateStatus: recommended[index] ? "discard" : "keep",
  }));
}

function buildSummary(annotated, config) {
  const groups = groupBy(annotated, (row) => groupKey(row));
  return Array.from(groups.values())
    .sort(sortGroups)
    .map((group) => {
      const first = group[0];
      const kept = group.filter((row) => !row.RecommendedDiscard);
      const discarded = group.filter((row) => row.RecommendedDiscard);
      const cleanValues = kept.map((row) => row.Concentration);
      const cleanMean = cleanValues.length ? mean(cleanValues) : Number.NaN;
      const cleanStd = cleanValues.length > 1 ? sampleStd(cleanValues) : Number.NaN;
      const cleanCV = safeCv(cleanMean, cleanStd);
      return {
        BatchName: first.BatchName,
        WellId: first.WellId,
        ChemistryId: first.ChemistryId,
        PlateSequenceNames: joinUnique(group.map((row) => row.PlateSequenceName).filter(Boolean)),
        ReplicateCount: group.length,
        DiscardedReplicateCount: discarded.length,
        RecommendedDiscardReplicates: discarded.map((row) => row.ReplicateIndex).join(", "),
        RawMean: roundOrBlank(first.RawMean, 4),
        RawStd: roundOrBlank(first.RawStd, 4),
        RawCVPercent: roundOrBlank(first.RawCVPercent, 2),
        CleanMean: roundOrBlank(cleanMean, 4),
        CleanStd: roundOrBlank(cleanStd, 4),
        CleanCVPercent: roundOrBlank(cleanCV, 2),
        ReviewRequired: Boolean(first.ReviewRequired),
        OutlierDetected: discarded.length > 0,
        PassesCVThresholdAfterCleaning: Number.isFinite(cleanCV) && cleanCV <= config.cvThreshold,
        Unit: joinUnique(group.map((row) => row.Unit).filter(Boolean)),
        SampleSequenceNames: joinUnique(group.map((row) => row.SampleSequenceName).filter(Boolean)),
        Timestamps: joinUnique(group.map((row) => row.Timestamp).filter(Boolean)),
        SourceFiles: joinUnique(group.map((row) => row.SourceFile).filter(Boolean)),
      };
    });
}

function buildOutlierTable(annotated) {
  return annotated
    .filter((row) => row.RecommendedDiscard || row.ReviewRequired)
    .map((row) => ({
      PlateSequenceName: row.PlateSequenceName,
      BatchName: row.BatchName,
      WellId: row.WellId,
      ChemistryId: row.ChemistryId,
      ReplicateIndex: row.ReplicateIndex,
      Reason: formatReason(row),
      Concentration: roundOrBlank(row.Concentration, 4),
      ModifiedZScore: roundOrBlank(row.ModifiedZScore, 3),
      LeaveOneOutCVPercent: roundOrBlank(row.LeaveOneOutCVPercent, 2),
      LeaveOneOutCVImprovement: roundOrBlank(row.LeaveOneOutCVImprovement, 2),
      IsOutlierModifiedZ: row.IsOutlierModifiedZ,
      IsOutlierIQR: row.IsOutlierIQR,
      IsLeaveOneOutCandidate: row.IsLeaveOneOutCandidate,
      OutlierFlagScore: row.OutlierFlagScore,
      RecommendedDiscard: row.RecommendedDiscard,
      ReviewRequired: row.ReviewRequired,
      SourceFile: row.SourceFile,
    }));
}

function buildManifest(rawRows) {
  const groups = groupBy(rawRows, (row) => row.SourceFile || "");
  return Array.from(groups.entries()).map(([sourceFile, rows]) => {
    const manifestRow = { SourceFile: sourceFile, RowCount: rows.length };
    METADATA_COLUMNS.forEach((column) => {
      if (column !== "SourceFile") {
        const values = joinUnique(rows.map((row) => row[column]).filter((value) => value !== undefined && String(value).trim()));
        if (values) {
          manifestRow[column] = values;
        }
      }
    });
    return manifestRow;
  });
}

function renderOutputs() {
  const { summary, outliers, measurements, manifest, config, mode } = state.outputs;
  const isQc = mode === "qc";
  [dom.chartPanel, dom.flagsPanel, dom.measurementsDetails, dom.downloadOutliers,
    document.getElementById("measurements-link"),
    document.querySelector('.result-nav a[href="#chart-panel"]'),
    document.querySelector('.result-nav a[href="#flags-panel"]')].forEach((element) => {
    element.hidden = !isQc;
  });
  document.querySelector("#quick-results-panel .field-note").textContent = isQc
    ? "Cleaned mean, sample SD and CV per well and analyte."
    : "Mean, sample SD and CV for all replicates, without outlier removal.";

  const flaggedGroups = summary.filter((row) => row.ReviewRequired).length;
  const discardCount = summary.reduce((total, row) => total + Number(row.DiscardedReplicateCount || 0), 0);
  const kpis = isQc ? [
    ["Replicate groups", summary.length],
    ["Flagged groups", flaggedGroups],
    ["Discard recommendations", discardCount],
    ["Measurements", measurements.length],
  ] : [
    ["Replicate groups", summary.length],
    ["Analytes", new Set(summary.map((row) => row.ChemistryId)).size],
    ["Measurements", measurements.length],
  ];
  dom.runSummary.innerHTML = kpis.map(([label, value]) =>
    `<span><strong>${value}</strong> ${label.toLowerCase()}</span>`
  ).join("");
  document.getElementById("results-filename").textContent = manifest.map((file) => file.SourceFile).join(", ");
  document.getElementById("results-config").textContent = isQc
    ? `Quality control · CV ≤ ${config.cvThreshold}% · Modified Z > ${config.modifiedZThreshold} · IQR × ${config.iqrMultiplier} · Consensus ≥ ${config.consensusMinFlags}`
    : "Simple grouping · All replicates retained";
  dom.dropzone.classList.remove("dz-invalid");
  dom.dropzone.classList.add("dz-ready");

  renderManifestPreview(manifest);
  if (!isQc) {
    renderSimplePivot(summary);
    return;
  }
  renderQuickResults(summary, config);
  renderCvChart(summary, config);
  renderTable(dom.outliersTable, outliers.map((row) => ({
    Well: row.WellId,
    Batch: row.BatchName,
    Analyte: row.ChemistryId,
    Replicate: row.ReplicateIndex,
    Concentration: row.Concentration,
    Signals: row.Reason.replace(" → Discard", ""),
    Recommendation: row.RecommendedDiscard ? "Discard" : "Review",
    "Source file": row.SourceFile,
  })), { limit: 150, emptyMessage: "No flagged replicates." });
  renderTable(dom.measurementsTable, measurements.map(formatMeasurementRow), { limit: 300 });
}

function renderManifestPreview(manifest) {
  if (!manifest.length) {
    dom.manifestPreview.textContent = "No metadata manifest available.";
    return;
  }
  dom.manifestPreview.innerHTML = manifest.map((file) => `
    <div class="manifest-file">
      <p><strong>${escapeHtml(file.SourceFile)}</strong> <span class="field-note">· ${file.RowCount} rows</span></p>
      <p class="field-note">Batch: ${escapeHtml(file.BatchName || "n/a")} · Plates: ${escapeHtml(file.PlateSequenceName || "n/a")}</p>
    </div>
  `).join("");
}

function renderCvChart(summary, config) {
  const topRows = [...summary]
    .sort((left, right) => numberOrNegInf(right.RawCVPercent) - numberOrNegInf(left.RawCVPercent))
    .slice(0, 20);
  const threshold = config?.cvThreshold ?? 5;
  const maxValue = Math.max(threshold * 1.1, ...topRows.flatMap((row) => [Number(row.RawCVPercent) || 0, Number(row.CleanCVPercent) || 0])) || 1;
  const thresholdPct = (threshold / maxValue * 100).toFixed(2);

  dom.cvChart.innerHTML = "";
  topRows.forEach((row) => {
    const chartRow = document.createElement("div");
    chartRow.className = "chart-bar-row";
    const label = `${row.WellId} · ${row.ChemistryId} · ${row.BatchName}`;
    const rawPct = Math.max(0, Number(row.RawCVPercent) || 0) / maxValue * 100;
    const cleanPct = Math.max(0, Number(row.CleanCVPercent) || 0) / maxValue * 100;
    chartRow.innerHTML = `
      <div class="chart-label" title="${escapeHtml(row.PlateSequenceNames)}">${escapeHtml(label)}</div>
      <div class="bar-line"><div class="bar-track">
        <div class="bar-fill raw" style="width:${rawPct}%"></div>
        <div class="bar-track-threshold" style="left:${thresholdPct}%"></div>
      </div><span class="bar-value" aria-label="Raw CV">${Number.isFinite(row.RawCVPercent) ? row.RawCVPercent.toFixed(2) + "%" : "N/A"}</span></div>
      <div class="bar-line"><div class="bar-track">
        <div class="bar-fill clean" style="width:${cleanPct}%"></div>
        <div class="bar-track-threshold" style="left:${thresholdPct}%"></div>
      </div><span class="bar-value" aria-label="Cleaned CV">${Number.isFinite(row.CleanCVPercent) ? row.CleanCVPercent.toFixed(2) + "%" : "N/A"}</span></div>
    `;
    dom.cvChart.appendChild(chartRow);
  });
}

function formatMeasurementRow(row) {
  return {
    PlateSequenceName: row.PlateSequenceName,
    BatchName: row.BatchName,
    WellId: row.WellId,
    ChemistryId: row.ChemistryId,
    ReplicateIndex: row.ReplicateIndex,
    Concentration: roundOrBlank(row.Concentration, 4),
    RawMean: roundOrBlank(row.RawMean, 4),
    RawStd: roundOrBlank(row.RawStd, 4),
    RawCVPercent: roundOrBlank(row.RawCVPercent, 2),
    CleanMean: roundOrBlank(row.CleanMean, 4),
    CleanStd: roundOrBlank(row.CleanStd, 4),
    CleanCVPercent: roundOrBlank(row.CleanCVPercent, 2),
    ModifiedZScore: roundOrBlank(row.ModifiedZScore, 3),
    IsOutlierModifiedZ: row.IsOutlierModifiedZ,
    IsOutlierIQR: row.IsOutlierIQR,
    IsLeaveOneOutCandidate: row.IsLeaveOneOutCandidate,
    RecommendedDiscard: row.RecommendedDiscard,
    ReviewRequired: row.ReviewRequired,
    SourceFile: row.SourceFile,
  };
}

function renderTable(table, rows, options = {}) {
  const { rawHtml = false, limit = 200, emptyMessage = "No data available." } = options;
  if (!rows.length) {
    table.innerHTML = `<thead><tr><th>Review</th></tr></thead><tbody><tr><td>${escapeHtml(emptyMessage)}</td></tr></tbody>`;
    return;
  }
  const truncated = rows.length > limit;
  const visibleRows = rows.slice(0, limit);
  const columns = Object.keys(visibleRows[0]);
  const thead = `<thead><tr>${columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>`;
  const tbodyRows = visibleRows.map((row) => {
    const cells = columns.map((column) => {
      const value = row[column];
      if (rawHtml) {
        return `<td>${value === undefined || value === null || value === "" ? "" : value}</td>`;
      }
      return `<td>${escapeHtml(formatCell(value))}</td>`;
    }).join("");
    return `<tr>${cells}</tr>`;
  }).join("");
  const truncationNote = truncated
    ? `<tfoot><tr><td colspan="${columns.length}" class="table-note">Showing ${limit} of ${rows.length} rows. Download the CSV for the full dataset.</td></tr></tfoot>`
    : "";
  table.innerHTML = `${thead}<tbody>${tbodyRows}</tbody>${truncationNote}`;
}

function downloadOutput(kind, fileName) {
  if (!state.outputs) {
    return;
  }
  const rows = state.outputs[kind];
  downloadCsv(toCsv(rows), fileName);
}

function downloadCsv(csv, fileName) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toCsv(rows) {
  if (!rows.length) {
    return "";
  }
  const columns = Object.keys(rows[0]);
  const header = columns.join(",");
  const body = rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(",")).join("\n");
  return `${header}\n${body}`;
}

function parseCsv(text) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    const nextCharacter = normalized[index + 1];
    if (character === "\"") {
      if (inQuotes && nextCharacter === "\"") {
        current += "\"";
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (character === "," && !inQuotes) {
      row.push(current);
      current = "";
    } else if (character === "\n" && !inQuotes) {
      row.push(current);
      rows.push(row);
      row = [];
      current = "";
    } else {
      current += character;
    }
  }

  if (current.length || row.length) {
    row.push(current);
    rows.push(row);
  }

  const [header, ...dataRows] = rows.filter((entry) => entry.some((cell) => String(cell).trim() !== ""));
  if (!header) {
    return [];
  }

  const cleanHeader = header.map((column, index) => index === 0 ? String(column || "").replace(/^\uFEFF/, "") : column);

  return dataRows.map((cells) => {
    const item = {};
    cleanHeader.forEach((column, index) => {
      item[column] = cells[index] ?? "";
    });
    return item;
  });
}

function groupBy(items, keyFn) {
  const groups = new Map();
  items.forEach((item) => {
    const key = keyFn(item);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(item);
  });
  return groups;
}

function groupKey(row) {
  return [row.SourceFile || "", row.PlateSequenceName, row.BatchName, row.WellId, row.ChemistryId].join("||");
}

function sortGroups(left, right) {
  const a = left[0];
  const b = right[0];
  return (
    (a.SourceFile || "").localeCompare(b.SourceFile || "")
    || a.PlateSequenceName.localeCompare(b.PlateSequenceName)
    || a.BatchName.localeCompare(b.BatchName)
    || a.WellId.localeCompare(b.WellId)
    || a.ChemistryId.localeCompare(b.ChemistryId)
  );
}

function mean(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function sampleStd(values) {
  if (values.length <= 1) {
    return Number.NaN;
  }
  const avg = mean(values);
  const variance = values.reduce((total, value) => total + ((value - avg) ** 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function median(values) {
  if (!values.length) {
    return Number.NaN;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function quantile(values, q) {
  if (!values.length) {
    return Number.NaN;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function safeCv(avg, std) {
  if (!Number.isFinite(avg) || !Number.isFinite(std) || Math.abs(avg) < 1e-12) {
    return Number.NaN;
  }
  return Math.abs(std / avg) * 100;
}

function roundOrBlank(value, digits) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : "";
}

function joinUnique(values) {
  return [...new Set(values.filter((value) => String(value).trim() !== ""))].join(" | ");
}

function escapeCsv(value) {
  const stringValue = String(value ?? "");
  if (/[",\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, "\"\"")}"`;
  }
  return stringValue;
}

function formatCell(value) {
  return value === undefined || value === null ? "" : String(value);
}

function formatNumber(value, digits = 2) {
  return Number(value).toFixed(digits);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function numberOrNegInf(value) {
  return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
}

// ─── Quick Results table ─────────────────────────────────────────────────────

function statusOrder(row) {
  if (!row.ReviewRequired) return 3;
  if (!row.PassesCVThresholdAfterCleaning) return 0;
  if (row.OutlierDetected) return 1;
  return 2;
}

function statusLabel(row) {
  if (!row.ReviewRequired) return "PASS";
  if (!row.PassesCVThresholdAfterCleaning) return "FAIL";
  if (row.OutlierDetected) return "CLEANED";
  return "REVIEW";
}

function statusBadgeHtml(row) {
  const label = statusLabel(row);
  const cls = { PASS: "status-pass", FAIL: "status-fail", CLEANED: "status-cleaned", REVIEW: "status-review" }[label];
  const display = label[0] + label.slice(1).toLowerCase();
  return `<span class="status-badge ${cls}">${display}</span>`;
}

function rowStatusClass(row) {
  return { PASS: "row-pass", FAIL: "row-fail", CLEANED: "row-cleaned", REVIEW: "row-review" }[statusLabel(row)];
}

function formatReason(row) {
  const flags = [];
  if (row.IsOutlierModifiedZ) flags.push("ModZ");
  if (row.IsOutlierIQR) flags.push("IQR");
  if (row.IsLeaveOneOutCandidate) flags.push("LOO");
  const base = flags.length ? flags.join(" + ") : "High CV";
  return row.RecommendedDiscard ? `${base} → Discard` : base;
}

function buildWellPivot(summary) {
  // Determine sorted chemistry list (preferred order first, then alphabetical)
  const rawChemistries = [...new Set(summary.map((r) => r.ChemistryId))];
  const sortedChemistries = [
    ...CHEMISTRY_ORDER.filter((c) => rawChemistries.some((rc) => rc.toLowerCase() === c.toLowerCase())),
    ...rawChemistries.filter((c) => !CHEMISTRY_ORDER.some((oc) => oc.toLowerCase() === c.toLowerCase())).sort(),
  ];

  // Unit per chemistry (first non-empty value found)
  const chemUnit = {};
  sortedChemistries.forEach((chem) => {
    const match = summary.find((r) => r.ChemistryId === chem && r.Unit);
    chemUnit[chem] = match ? match.Unit : "";
  });

  // Pivot: (SourceFile||PlateSequence||Batch||Well) → { meta, data: {ChemistryId → summaryRow} }
  const wellMap = new Map();
  summary.forEach((row) => {
    const key = [row.SourceFiles || "", row.PlateSequenceNames || "", row.BatchName, row.WellId].join("||");
    if (!wellMap.has(key)) wellMap.set(key, { meta: row, data: {} });
    wellMap.get(key).data[row.ChemistryId] = row;
  });

  // Sort wells by file → plate → batch → well
  const sortedKeys = [...wellMap.keys()].sort((a, b) => {
    const [fa, pa, ba, wa] = a.split("||");
    const [fb, pb, bb, wb] = b.split("||");
    return fa.localeCompare(fb) || pa.localeCompare(pb) || ba.localeCompare(bb) || wa.localeCompare(wb);
  });

  return { sortedChemistries, chemUnit, wellMap, sortedKeys };
}

function renderQuickResults(summary, config) {
  const threshold = config?.cvThreshold ?? 5;

  if (!summary.length) {
    dom.quickResultsTable.innerHTML = "<thead><tr><th>No data</th></tr></thead><tbody><tr><td>No results available.</td></tr></tbody>";
    return;
  }

  const { sortedChemistries, chemUnit, wellMap, sortedKeys } = buildWellPivot(summary);

  // Two-row header: meta cols (rowspan=2) + chemistry group headers (colspan=4) / sub-headers
  const metaHeadersHtml = ["Well", "Batch", "Plates"]
    .map((h) => `<th rowspan="2">${escapeHtml(h)}</th>`)
    .join("");

  const chemGroupHeadersHtml = sortedChemistries.map((chem, ci) => {
    const unit = chemUnit[chem] ? ` (${escapeHtml(chemUnit[chem])})` : "";
    const borderCls = ci > 0 ? " chem-group-header" : "chem-group-header";
    return `<th colspan="4" class="${borderCls}">${escapeHtml(chem)}${unit}</th>`;
  }).join("");

  const subHeadersHtml = sortedChemistries.map(() =>
    `<th class="chem-sub-header">Mean</th><th class="chem-sub-header">SD</th><th class="chem-sub-header">CV%</th><th class="chem-sub-header">Status</th>`
  ).join("");

  const thead = `<thead>
    <tr>${metaHeadersHtml}${chemGroupHeadersHtml}</tr>
    <tr>${subHeadersHtml}</tr>
  </thead>`;

  // Body rows
  const tbodyRows = sortedKeys.map((key) => {
    const { meta, data } = wellMap.get(key);

    // Worst status across all chemistries determines row highlight
    const statusOrders = sortedChemistries.map((c) => data[c] ? statusOrder(data[c]) : 3);
    const worstOrder = Math.min(...statusOrders);
    const rowCls = ["row-fail", "row-cleaned", "row-review", "row-pass"][worstOrder] ?? "row-pass";

    const metaCells = [
      `<td class="well-id-cell"><strong>${escapeHtml(meta.WellId)}</strong></td>`,
      `<td>${escapeHtml(meta.BatchName)}</td>`,
      `<td class="plates-cell" title="${escapeHtml(meta.PlateSequenceNames || "")}">${escapeHtml(meta.PlateSequenceNames || "")}</td>`,
    ].join("");

    const chemCells = sortedChemistries.map((chem, ci) => {
      const row = data[chem];
      const borderAttr = ci > 0 ? ` class="chem-col-first"` : "";
      if (!row) {
        return `<td class="no-data${ci > 0 ? " chem-col-first" : ""}" colspan="4">: </td>`;
      }
      const cleanMean = row.CleanMean;
      const cleanStd = row.CleanStd;
      const cleanCV = row.CleanCVPercent;
      const meanCell = Number.isFinite(cleanMean) ? cleanMean.toFixed(4) : "N/A";
      const sdCell = Number.isFinite(cleanStd) ? cleanStd.toFixed(4) : "N/A";
      const cvCell = Number.isFinite(cleanCV)
        ? `<span class="${cleanCV > threshold ? "cv-high" : "cv-ok"}">${cleanCV.toFixed(2)}</span>`
        : "N/A";
      return `<td${borderAttr}>${meanCell}</td><td>${sdCell}</td><td>${cvCell}</td><td>${statusBadgeHtml(row)}</td>`;
    }).join("");

    return `<tr class="${rowCls}">${metaCells}${chemCells}</tr>`;
  }).join("");

  dom.quickResultsTable.innerHTML = `${thead}<tbody>${tbodyRows}</tbody>`;
}

function copyResultsTable() {
  if (!state.outputs) return;
  if (state.outputs.mode === "simple") {
    copySimpleTable();
    return;
  }
  const { summary, config } = state.outputs;
  const { sortedChemistries, chemUnit, wellMap, sortedKeys } = buildWellPivot(summary);

  // Header row: Well, Batch, Plates, then per-chemistry columns
  const headerCols = ["Well", "Batch", "Plates"];
  sortedChemistries.forEach((chem) => {
    const unit = chemUnit[chem] ? ` (${chemUnit[chem]})` : "";
    headerCols.push(
      `${chem}${unit} Mean`,
      `${chem}${unit} SD`,
      `${chem} CV%`,
      `${chem} Status`,
    );
  });

  const rows = sortedKeys.map((key) => {
    const { meta, data } = wellMap.get(key);
    const cols = [meta.WellId, meta.BatchName, meta.PlateSequenceNames || ""];
    sortedChemistries.forEach((chem) => {
      const row = data[chem];
      if (!row) {
        cols.push("", "", "", "");
      } else {
        cols.push(
          Number.isFinite(row.CleanMean) ? row.CleanMean.toFixed(4) : "",
          Number.isFinite(row.CleanStd) ? row.CleanStd.toFixed(4) : "",
          Number.isFinite(row.CleanCVPercent) ? row.CleanCVPercent.toFixed(2) : "",
          statusLabel(row),
        );
      }
    });
    return cols.join("\t");
  });

  const text = [headerCols.join("\t"), ...rows].join("\n");
  copyText(text);
}

function copyText(text) {
  if (!navigator.clipboard) {
    showToast("Clipboard is unavailable. Download the summary CSV instead.");
    return;
  }
  navigator.clipboard.writeText(text).then(() => {
    showToast("Results copied for Excel.");
  }).catch(() => {
    showToast("Could not copy. Download the summary CSV instead.");
  });
}

function getMode() {
  const checked = document.querySelector('input[name="analysis-mode"]:checked');
  return checked ? checked.value : "qc";
}


function getCorrectionConfig() {
  if (!dom.correctionEnabled.checked) return { enabled: false };
  const controlWell = (dom.correctionWell.value || "R24_A01").trim();
  const analytes = {};
  document.querySelectorAll(".corr-row").forEach((row) => {
    const analyte = row.dataset.analyte;
    const type = row.querySelector(".corr-type-select").value;
    const expectedInput = row.querySelector(".corr-expected");
    analytes[analyte] = { type, expected: expectedInput ? Number(expectedInput.value) : 0 };
  });
  return { enabled: true, controlWell, analytes };
}


function buildCorrectedRows(summary, corrConfig, mode = "qc") {
  const { controlWell, analytes } = corrConfig;
  const valueKey = mode === "simple" ? "Mean" : "CleanMean";
  const sdKey = mode === "simple" ? "SD" : "CleanStd";
  const cvKey = mode === "simple" ? "CVPercent" : "CleanCVPercent";

  const controlValues = {};
  summary.filter((r) => r.WellId === controlWell).forEach((r) => {
    const v = Number(r[valueKey]);
    if (Number.isFinite(v)) controlValues[r.ChemistryId] = v;
  });

  const { sortedChemistries, chemUnit, wellMap, sortedKeys } = buildWellPivot(summary);

  const correctedChems = sortedChemistries.filter((c) => {
    const cfg = analytes[c] || { type: "none" };
    return cfg.type !== "none" && c in controlValues;
  });

  return sortedKeys.map((key) => {
    const { meta, data } = wellMap.get(key);
    const row = { Well: meta.WellId, Batch: meta.BatchName, Plates: meta.PlateSequenceNames || "" };

    sortedChemistries.forEach((chem) => {
      const r = data[chem];
      const u = chemUnit[chem] ? ` (${chemUnit[chem]})` : "";
      row[`${chem}${u} Mean`] = r && Number.isFinite(Number(r[valueKey])) ? Number(r[valueKey]).toFixed(4) : "";
      row[`${chem}${u} SD`] = r && Number.isFinite(Number(r[sdKey])) ? Number(r[sdKey]).toFixed(4) : "";
      row[`${chem} CV%`] = r && Number.isFinite(Number(r[cvKey])) ? Number(r[cvKey]).toFixed(2) : "";
      if (mode === "qc") {
        row[`${chem} Status`] = r ? statusLabel(r) : "";
      }
    });

    correctedChems.forEach((chem) => {
      const r = data[chem];
      const cfg = analytes[chem] || { type: "none" };
      const cv = controlValues[chem];
      const u = chemUnit[chem] ? ` (${chemUnit[chem]})` : "";
      if (!r || !Number.isFinite(Number(r[valueKey]))) {
        row[`${chem}${u} Corr. Mean`] = "";
        row[`${chem}${u} Corr. SD`] = "";
        return;
      }
      const m = Number(r[valueKey]);
      const s = Number(r[sdKey]);
      if (cfg.type === "multiplicative" && cv > 0) {
        const f = cfg.expected / cv;
        row[`${chem}${u} Corr. Mean`] = (m * f).toFixed(4);
        row[`${chem}${u} Corr. SD`] = Number.isFinite(s) ? (s * f).toFixed(4) : "";
      } else if (cfg.type === "additive") {
        row[`${chem}${u} Corr. Mean`] = (m - cv).toFixed(4);
        row[`${chem}${u} Corr. SD`] = Number.isFinite(s) ? s.toFixed(4) : "";
      }
    });

    return row;
  });
}


function buildSimpleSummary(measurements) {
  const groups = groupBy(measurements, (row) => groupKey(row));
  return Array.from(groups.values())
    .sort(sortGroups)
    .map((group) => {
      const first = group[0];
      const values = group.map((r) => r.Concentration);
      const m = mean(values);
      const s = values.length > 1 ? sampleStd(values) : Number.NaN;
      const cv = safeCv(m, s);
      return {
        BatchName: first.BatchName,
        WellId: first.WellId,
        ChemistryId: first.ChemistryId,
        PlateSequenceNames: joinUnique(group.map((r) => r.PlateSequenceName).filter(Boolean)),
        SourceFiles: joinUnique(group.map((r) => r.SourceFile).filter(Boolean)),
        N: group.length,
        Mean: roundOrBlank(m, 4),
        SD: roundOrBlank(s, 4),
        CVPercent: roundOrBlank(cv, 2),
        Unit: first.Unit || "",
      };
    });
}


function renderSimplePivot(summary) {
  const sortedChems = [...new Set(summary.map((r) => r.ChemistryId))].sort((a, b) => {
    const ia = CHEMISTRY_ORDER.indexOf(a);
    const ib = CHEMISTRY_ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });

  const wellMap = new Map();
  summary.forEach((row) => {
    const key = `${row.SourceFiles || ""}|${row.PlateSequenceNames || ""}|${row.BatchName}|${row.WellId}`;
    if (!wellMap.has(key)) wellMap.set(key, { meta: row, data: {} });
    wellMap.get(key).data[row.ChemistryId] = row;
  });

  const thead = `<thead>
    <tr>
      <th rowspan="2">Well</th>
      <th rowspan="2">Batch</th>
      <th rowspan="2">Plates</th>
      ${sortedChems.map((c) => `<th colspan="4" class="chem-group-header">${escapeHtml(c)}</th>`).join("")}
    </tr>
    <tr>
      ${sortedChems.map(() => `
        <th class="chem-sub-header">N</th>
        <th class="chem-sub-header">Mean</th>
        <th class="chem-sub-header">SD</th>
        <th class="chem-sub-header">CV%</th>
      `).join("")}
    </tr>
  </thead>`;

  const tbodyRows = [...wellMap.entries()].map(([, { meta, data }]) => {
    const chemCells = sortedChems.map((chem) => {
      const row = data[chem];
      if (!row) return `<td class="no-data chem-col-first">: </td><td class="no-data">: </td><td class="no-data">: </td><td class="no-data">: </td>`;
      const unit = row.Unit ? ` ${row.Unit}` : "";
      return `<td class="chem-col-first" style="text-align:center">${row.N}</td>
              <td style="text-align:center">${row.Mean}${escapeHtml(unit)}</td>
              <td style="text-align:center">${row.SD !== "" ? row.SD : "N/A"}</td>
              <td style="text-align:center">${row.CVPercent !== "" ? row.CVPercent : "N/A"}</td>`;
    }).join("");
    return `<tr>
      <td class="well-id-cell">${escapeHtml(meta.WellId)}</td>
      <td>${escapeHtml(meta.BatchName)}</td>
      <td class="plates-cell">${escapeHtml(meta.PlateSequenceNames || "")}</td>
      ${chemCells}
    </tr>`;
  }).join("");

  dom.quickResultsTable.innerHTML = `${thead}<tbody>${tbodyRows}</tbody>`;
}


function copySimpleTable() {
  const { summary } = state.outputs;
  const sortedChems = [...new Set(summary.map((r) => r.ChemistryId))].sort((a, b) => {
    const ia = CHEMISTRY_ORDER.indexOf(a);
    const ib = CHEMISTRY_ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });

  const wellMap = new Map();
  summary.forEach((row) => {
    const key = `${row.SourceFiles || ""}|${row.PlateSequenceNames || ""}|${row.BatchName}|${row.WellId}`;
    if (!wellMap.has(key)) wellMap.set(key, { meta: row, data: {} });
    wellMap.get(key).data[row.ChemistryId] = row;
  });

  const headerCols = ["Well", "Batch", "Plates"];
  sortedChems.forEach((c) => { headerCols.push(`${c} N`, `${c} Media`, `${c} SD`, `${c} CV%`); });

  const rows = [...wellMap.entries()].map(([, { meta, data }]) => {
    const cols = [meta.WellId, meta.BatchName, meta.PlateSequenceNames || ""];
    sortedChems.forEach((chem) => {
      const row = data[chem];
      cols.push(row ? row.N : "", row ? row.Mean : "", row ? row.SD : "", row ? row.CVPercent : "");
    });
    return cols.join("\t");
  });

  const text = [headerCols.join("\t"), ...rows].join("\n");
  copyText(text);
}

initializeApp();
