#!/usr/bin/env node

/**
 * render-auto.js — Pre-Render Orchestrator
 *
 * Pipeline:
 *   1. Read threatData.json
 *   2. Generate TTS voiceover MP3s via msedge-tts (vi-VN-HoaiMyNeural)
 *   3. Invoke Remotion CLI render with inputProps containing audio paths
 *
 * Usage:
 *   node scripts/render-auto.js [--data path/to/data.json] [--output out/video.mp4]
 *   npm run render
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { MsEdgeTTS } = require("msedge-tts");

// ──────────────────────────────────────────────
// Configuration
// ──────────────────────────────────────────────
const ROOT_DIR = path.resolve(__dirname, "..");
const DEFAULT_DATA_PATH = path.join(ROOT_DIR, "src/data/threatData.json");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const DEFAULT_OUTPUT = path.join(ROOT_DIR, "out/threat-report.mp4");

const TTS_VOICE = "vi-VN-HoaiMyNeural"; // Vietnamese female voice

// Phase keys matching the voiceovers object in JSON
const PHASE_KEYS = ["hook", "capability", "infrastructure", "cta"];

// ──────────────────────────────────────────────
// Parse CLI args
// ──────────────────────────────────────────────
function parseArgs() {
    const args = process.argv.slice(2);
    let dataPath = DEFAULT_DATA_PATH;
    let outputPath = DEFAULT_OUTPUT;

    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--data" && args[i + 1]) {
            dataPath = path.resolve(args[++i]);
        } else if (args[i] === "--output" && args[i + 1]) {
            outputPath = path.resolve(args[++i]);
        }
    }

    return { dataPath, outputPath };
}

// ──────────────────────────────────────────────
// Step 1: Read data
// ──────────────────────────────────────────────
function loadThreatData(dataPath) {
    console.log(`\n📂 Loading threat data from: ${dataPath}`);

    if (!fs.existsSync(dataPath)) {
        throw new Error(`Data file not found: ${dataPath}`);
    }

    const raw = fs.readFileSync(dataPath, "utf-8");
    const data = JSON.parse(raw);

    if (!data.voiceovers) {
        throw new Error(
            'Missing "voiceovers" object in data file. Expected keys: ' +
            PHASE_KEYS.join(", ")
        );
    }

    for (const key of PHASE_KEYS) {
        if (!data.voiceovers[key]) {
            throw new Error(`Missing voiceover text for phase: "${key}"`);
        }
    }

    console.log("✅ Data loaded successfully");
    console.log(`   Severity: ${data.severity}`);
    console.log(`   Entities: ${data.entities.join(", ")}`);
    console.log(
        `   Voiceover phases: ${Object.keys(data.voiceovers).join(", ")}`
    );

    return data;
}

// ──────────────────────────────────────────────
// Step 2: Generate TTS audio files
// ──────────────────────────────────────────────
async function generateVoiceovers(voiceovers, dataId) {
    console.log(`\n🎙️  Generating voiceovers with voice: ${TTS_VOICE}`);

    const audioBaseDir = path.join(PUBLIC_DIR, "audio", dataId);
    fs.mkdirSync(audioBaseDir, { recursive: true });

    const tts = new MsEdgeTTS();
    await tts.setMetadata(TTS_VOICE, "audio-24khz-96kbitrate-mono-mp3");

    const audioPaths = {};

    // Generate phases sequentially (TTS API may throttle parallel calls)
    for (const phase of PHASE_KEYS) {
        const text = voiceovers[phase];

        console.log(`   🔊 [${phase}] "${text.substring(0, 60)}..."`);

        // msedge-tts toFile(dirPath, text) creates <dirPath>/audio.mp3
        // We use a temp subdirectory per phase, then rename the output
        const tempDir = path.join(audioBaseDir, `_tmp_${phase}`);
        fs.mkdirSync(tempDir, { recursive: true });

        try {
            await tts.toFile(tempDir, text);

            // toFile creates audio.mp3 inside the temp dir
            const generatedFile = path.join(tempDir, "audio.mp3");
            const targetFile = path.join(audioBaseDir, `${phase}.mp3`);

            if (!fs.existsSync(generatedFile)) {
                throw new Error(`TTS did not produce output file at ${generatedFile}`);
            }

            // Move to final location
            fs.renameSync(generatedFile, targetFile);

            // Clean up temp dir
            fs.rmdirSync(tempDir, { recursive: true });

            const stat = fs.statSync(targetFile);
            const relativePath = `audio/${dataId}/${phase}.mp3`;

            console.log(
                `   ✅ [${phase}] Saved: ${relativePath} (${(stat.size / 1024).toFixed(1)} KB)`
            );

            audioPaths[phase] = relativePath;
        } catch (err) {
            // Clean up temp dir on error
            if (fs.existsSync(tempDir)) {
                fs.rmSync(tempDir, { recursive: true, force: true });
            }
            console.error(`   ❌ [${phase}] Failed:`, err.message);
            throw err;
        }
    }

    console.log("\n✅ All voiceover files generated successfully");
    return audioPaths;
}

// ──────────────────────────────────────────────
// Step 3: Invoke Remotion render
// ──────────────────────────────────────────────
function renderVideo(data, audioPaths, outputPath) {
    console.log(`\n🎬 Starting Remotion render...`);
    console.log(`   Output: ${outputPath}`);

    // Ensure output directory exists
    const outDir = path.dirname(outputPath);
    fs.mkdirSync(outDir, { recursive: true });

    // Build inputProps — original data + audio paths
    const inputProps = {
        ...data,
        audioPaths,
    };

    // Write props to temp file (avoids shell escaping issues)
    const propsFile = path.join(ROOT_DIR, ".tmp-render-props.json");
    fs.writeFileSync(propsFile, JSON.stringify(inputProps, null, 2), "utf-8");

    const renderCmd = [
        "npx",
        "remotion",
        "render",
        "ThreatReport",
        outputPath,
        `--props=${propsFile}`,
        "--codec=h264",
        "--image-format=jpeg",
        "--log=verbose",
    ].join(" ");

    console.log(`   Command: ${renderCmd}\n`);

    try {
        execSync(renderCmd, {
            cwd: ROOT_DIR,
            stdio: "inherit",
            env: {
                ...process.env,
                NODE_OPTIONS: "--max-old-space-size=8192",
            },
        });

        console.log(`\n🎉 Render complete! Video saved to: ${outputPath}`);
    } finally {
        // Clean up temp props file
        if (fs.existsSync(propsFile)) {
            fs.unlinkSync(propsFile);
        }
    }
}

// ──────────────────────────────────────────────
// Main pipeline
// ──────────────────────────────────────────────
async function main() {
    console.log("╔══════════════════════════════════════════╗");
    console.log("║   THREAT REPORT — Auto Render Pipeline   ║");
    console.log("╚══════════════════════════════════════════╝");

    const { dataPath, outputPath } = parseArgs();

    try {
        // Step 1: Read data
        const data = loadThreatData(dataPath);

        // Generate a unique data ID from the file name
        const dataId = path
            .basename(dataPath, ".json")
            .replace(/[^a-zA-Z0-9_-]/g, "_");

        // Step 2: Generate TTS voiceovers
        const audioPaths = await generateVoiceovers(data.voiceovers, dataId);

        // Step 3: Render video
        renderVideo(data, audioPaths, outputPath);
    } catch (err) {
        console.error(`\n💀 Pipeline failed: ${err.message}`);
        process.exit(1);
    }
}

main();
