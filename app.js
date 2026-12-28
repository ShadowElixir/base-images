const ISO_CONFIG = {
    github: {
        owner: "ShadowElixir",
        repo: "base-images",
        workflowFile: "build-iso.yml"
    },
    sourceforge: {
        project: "base-images"
    }
};

const runtimeState = {
    de: null,
    gpu: null,
    arch: null,
    channel: null,
    liveData: {
        suiteId: null,
        artifacts: {}
    }
};

document.addEventListener("DOMContentLoaded", () => {
    initializeUIEventListeners();
    fetchLatestArtifacts();
});

function initializeUIEventListeners() {
    document.querySelectorAll(".selector-grid button").forEach(button => {
        button.addEventListener("click", e => {
            const currentButton = e.currentTarget;
            const parentGrid = currentButton.parentElement;
            const step = parentGrid.getAttribute("data-step");
            const value = currentButton.getAttribute("data-value");

            parentGrid.querySelectorAll("button").forEach(btn => btn.classList.remove("active"));
            currentButton.classList.add("active");
            runtimeState[step] = value;

            evaluatePipeline();
        });
    });
}

async function fetchLatestArtifacts() {
    const { owner, repo, workflowFile } = ISO_CONFIG.github;

    const runUrl =
        `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflowFile}/runs?status=success&per_page=1`;

    try {
        const runResponse = await fetch(runUrl);
        if (!runResponse.ok) {
            throw new Error(`Workflow API responded with status: ${runResponse.status}`);
        }

        const runData = await runResponse.json();
        if (!runData.workflow_runs || runData.workflow_runs.length === 0) {
            throw new Error("No successful runs discovered in history.");
        }

        const latestRun = runData.workflow_runs[0];
        const runId = latestRun.id.toString();
        runtimeState.liveData.suiteId = latestRun.check_suite_id.toString();

        const artifactsUrl =
            `https://api.github.com/repos/${owner}/${repo}/actions/runs/${runId}/artifacts?per_page=100`;

        const artifactResponse = await fetch(artifactsUrl);
        if (!artifactResponse.ok) {
            throw new Error(`Artifacts API responded with status: ${artifactResponse.status}`);
        }

        const artifactData = await artifactResponse.json();
        if (!artifactData.artifacts || artifactData.artifacts.length === 0) {
            throw new Error("Run contains no artifacts.");
        }

        runtimeState.liveData.artifacts = {};

        artifactData.artifacts.forEach(item => {
            // e.g. bluebuild-kde-nvidia-f45-x86_64-20261121-abc1234.zip (latest)
            //      bluebuild-kde-nvidia-gts-f44-x86_64-20261121-abc1234.zip
            const match = item.name.match(
                /^(bluebuild-[a-z-]+?)-f\d+-(x86_64|arm64)-/
            );
            if (match) {
                const [, prefix, fileArch] = match;
                const meta = item.name.match(
                    /-f\d+-(?:x86_64|arm64)-(\d{8})-([0-9a-f]+)\.zip$/
                );
                runtimeState.liveData.artifacts[`${prefix}-${fileArch}`] = {
                    name: item.name,
                    id: item.id.toString(),
                    expired: item.expired === true,
                    size: item.size_in_bytes || 0,
                    date: meta ? `${meta[1]}-${meta[2]}` : null,
                    isoName: item.name.replace(/\.zip$/, ".iso")
                };
            }
        });

        if (Object.keys(runtimeState.liveData.artifacts).length === 0) {
            throw new Error("No BlueBuild artifacts in the latest run.");
        }

        console.log("Available variants:", Object.keys(runtimeState.liveData.artifacts));
        evaluatePipeline();
    } catch (error) {
        console.error("Failed to sync remote artifact tree:", error);
    }
}

function setVisible(el, show) {
    if (el) {
        el.classList.toggle("visible", show);
    }
}

function evaluatePipeline() {
    const { de, gpu, arch, channel } = runtimeState;
    const isBase = de === "base";

    setVisible(document.getElementById("step-gpu"), de !== null);
    setVisible(document.getElementById("step-arch"), de !== null && gpu !== null);
    setVisible(document.getElementById("step-channel"), de !== null && gpu !== null && arch !== null);

    const finalDownload = document.getElementById("final-download");
    const downloadBtn = document.querySelector(".dynamic-download-trigger");
    const nvidiaNote = document.getElementById("nvidia-note");
    const baseNote = document.getElementById("base-note");

    if (de === null || gpu === null || arch === null || channel === null) {
        setVisible(finalDownload, false);
        return;
    }

    if (nvidiaNote) {
        nvidiaNote.style.display = gpu !== "" ? "block" : "none";
    }
    if (baseNote) {
        baseNote.style.display = isBase ? "block" : "none";
    }

    // All image families, have standard and NVIDIA variants.
    const variantTarget = `bluebuild-${de}${gpu}${channel}-${arch}`;
    const { owner, repo } = ISO_CONFIG.github;

    const fallbackBtn = document.getElementById("fallback-download");
    const splitNote = document.getElementById("split-note");

    const disable = opacity => {
        if (downloadBtn) {
            downloadBtn.removeAttribute("href");
            downloadBtn.style.pointerEvents = "none";
            downloadBtn.style.opacity = opacity;
        }
        if (fallbackBtn) {
            fallbackBtn.removeAttribute("href");
            setVisible(fallbackBtn, false);
        }
        if (splitNote) {
            splitNote.textContent = "";
            setVisible(splitNote, false);
        }
    };

    if (!runtimeState.liveData.suiteId || Object.keys(runtimeState.liveData.artifacts).length === 0) {
        // Until the GitHub API answers (or if it fails, e.g. 403), file names are
        // unknown, so link the SourceForge file list.
        disable("0.4");
        if (downloadBtn) {
            downloadBtn.href =
                `https://sourceforge.net/projects/` +
                `${ISO_CONFIG.sourceforge.project}/files/`;
            downloadBtn.style.pointerEvents = "auto";
            downloadBtn.style.opacity = "1";
        }
        setVisible(finalDownload, true);
        return;
    }

    const matched = runtimeState.liveData.artifacts[variantTarget];

    if (matched && matched.date) {
        // Folder layout used by build-iso.yml on SourceForge:
        // <date>-<commit>/<desktop>/<gpu>/<latest|gts>/<arch>/<iso>
        const gpuDir = gpu === "" ? "amd-intel" : gpu.slice(1);
        const channelDir = channel === "-gts" ? "gts" : "latest";
        const folders = [de, gpuDir, channelDir, arch];

        const sfPath = [matched.date, ...folders, matched.isoName]
            .map(encodeURIComponent)
            .join("/");
        const folderPath = [matched.date, ...folders]
            .map(encodeURIComponent)
            .join("/");

        // ISOs of 10 GB or more are uploaded to SourceForge as stored 7z volumes
        // (<iso>.7z.001, .002, ...), so open the folder page listing all parts.
        const SPLIT_MIN_BYTES = 10000000000;
        const isSplit = matched.size >= SPLIT_MIN_BYTES;
        const sfBase =
            `https://sourceforge.net/projects/` +
            `${ISO_CONFIG.sourceforge.project}/files/`;
        const sfUrl = isSplit
            ? `${sfBase}${folderPath}/`
            : `${sfBase}${sfPath}/download`;

        if (splitNote) {
            splitNote.textContent = isSplit
                ? "This ISO is split into multiple parts. Download all .7z.### parts into one folder, " +
                  "then extract the .001 file to get the ISO."
                : "";
            setVisible(splitNote, isSplit);
        }

        const nightlyUrl =
            `https://nightly.link/${owner}/${repo}` +
            `/suites/${runtimeState.liveData.suiteId}` +
            `/artifacts/${matched.id}`;

        if (downloadBtn) {
            downloadBtn.href = sfUrl;
            downloadBtn.style.pointerEvents = "auto";
            downloadBtn.style.opacity = "1";
        }
        if (fallbackBtn && !matched.expired) {
            fallbackBtn.href = nightlyUrl;
            setVisible(fallbackBtn, true);
        } else if (fallbackBtn) {
            fallbackBtn.removeAttribute("href");
            setVisible(fallbackBtn, false);
        }
    } else {
        disable("0.15");
        console.warn(`No artifact found for variant: ${variantTarget}`);
    }

    setVisible(finalDownload, true);
}
