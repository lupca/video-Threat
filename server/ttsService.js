/**
 * ttsService.js — Text-to-Speech service using msedge-tts
 *
 * Generates MP3 audio files for video scene narration.
 * Returns audio file path and exact duration in seconds.
 */

import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// mp3-duration is a CommonJS module
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const mp3Duration = require('mp3-duration');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TTS_VOICE = 'en-US-AriaNeural';
const TTS_FORMAT = 'AUDIO_24KHZ_48KBITRATE_MONO_MP3';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

/**
 * Get MP3 duration in seconds (Promise wrapper)
 */
function getMP3Duration(filePath) {
    return new Promise((resolve, reject) => {
        mp3Duration(filePath, (err, duration) => {
            if (err) reject(err);
            else resolve(duration);
        });
    });
}

/**
 * Generate TTS audio for a single scene
 * @param {string} text - Text to convert to speech
 * @param {string} outputPath - Absolute path to save the MP3 file
 * @returns {Promise<{filePath: string, durationSec: number, durationInFrames: number}>}
 */
export async function generateSceneAudio(text, outputPath) {
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
        return null;
    }

    const tts = new MsEdgeTTS();
    const format = OUTPUT_FORMAT[TTS_FORMAT];

    if (!format) {
        throw new Error(`TTS format not found: ${TTS_FORMAT}`);
    }

    await tts.setMetadata(TTS_VOICE, format);

    // Ensure output directory exists
    const outputDir = path.dirname(outputPath);
    fs.mkdirSync(outputDir, { recursive: true });

    // msedge-tts toFile writes to a directory, creating audio.mp3
    const tempDir = outputPath + '_tmp';
    fs.mkdirSync(tempDir, { recursive: true });

    try {
        await tts.toFile(tempDir, text);

        const generatedFile = path.join(tempDir, 'audio.mp3');
        if (!fs.existsSync(generatedFile)) {
            throw new Error(`TTS did not produce output file at ${generatedFile}`);
        }

        // Move to final location
        fs.renameSync(generatedFile, outputPath);

        // Read exact MP3 duration
        const durationSec = await getMP3Duration(outputPath);
        const fps = 60;
        // Add a small buffer (0.5s) to prevent audio clipping at the end
        const durationInFrames = Math.ceil((durationSec + 0.5) * fps);

        const stat = fs.statSync(outputPath);
        console.log(`[TTS] Generated: ${path.basename(outputPath)} (${(stat.size / 1024).toFixed(1)} KB, ${durationSec.toFixed(2)}s → ${durationInFrames} frames)`);

        return {
            filePath: outputPath,
            durationSec,
            durationInFrames,
        };
    } finally {
        // Clean up temp dir
        if (fs.existsSync(tempDir)) {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    }
}

/**
 * Get the public-relative path for an audio file
 */
export function getPublicAudioPath(videoId, sceneId) {
    return `audio/${videoId}_${sceneId}.mp3`;
}

/**
 * Get the absolute path for an audio file
 */
export function getAbsoluteAudioPath(videoId, sceneId) {
    return path.join(PUBLIC_DIR, 'audio', `${videoId}_${sceneId}.mp3`);
}
