/**
 * server.js — Zero-Touch Content Factory API Server
 *
 * Express server providing:
 * - CRUD for videos
 * - AI script generation (Ollama LLM)
 * - TTS audio generation with duration sync
 * - Async video rendering with SSE progress
 */

import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import db from './db.js';
import { generateScript } from './llmService.js';
import { generateSceneAudio, getPublicAudioPath, getAbsoluteAudioPath } from './ttsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const app = express();
const PORT = process.env.PORT || 4000;

// ── Middleware ──
app.use(cors());
app.use(express.json());
app.use('/public', express.static(PUBLIC_DIR));

// Serve dashboard
const DASHBOARD_DIR = path.join(ROOT_DIR, 'dashboard');
app.use('/dashboard', express.static(DASHBOARD_DIR));
app.get('/', (req, res) => res.redirect('/dashboard'));

// ── SSE Client Registry ──
// Map<videoId, Set<Response>>
const sseClients = new Map();

function sendSSE(videoId, event, data) {
    const clients = sseClients.get(videoId);
    if (!clients) return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) {
        try {
            res.write(payload);
        } catch (e) {
            // Client disconnected
        }
    }
}

// ═══════════════════════════════════════════════
// SSE Endpoint: GET /api/videos/:id/events
// ═══════════════════════════════════════════════
app.get('/api/videos/:id/events', (req, res) => {
    const { id } = req.params;

    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
    });

    // Send initial connection event
    res.write(`event: connected\ndata: ${JSON.stringify({ videoId: id })}\n\n`);

    // Register client
    if (!sseClients.has(id)) {
        sseClients.set(id, new Set());
    }
    sseClients.get(id).add(res);

    // Cleanup on disconnect
    req.on('close', () => {
        const clients = sseClients.get(id);
        if (clients) {
            clients.delete(res);
            if (clients.size === 0) sseClients.delete(id);
        }
    });
});

// ═══════════════════════════════════════════════
// API: GET /api/videos — List all videos
// ═══════════════════════════════════════════════
app.get('/api/videos', (req, res) => {
    try {
        const videos = db.prepare('SELECT * FROM videos ORDER BY created_at DESC').all();
        const parsed = videos.map((v) => ({
            ...v,
            scenes: JSON.parse(v.scenes),
            entities: JSON.parse(v.entities || '[]'),
            badge: { text: v.badge_text, theme: v.badge_theme },
        }));
        res.json(parsed);
    } catch (err) {
        console.error('[GET /api/videos] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════
// API: GET /api/videos/:id — Get single video
// ═══════════════════════════════════════════════
app.get('/api/videos/:id', (req, res) => {
    try {
        const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id);
        if (!video) return res.status(404).json({ error: 'Video not found' });
        video.scenes = JSON.parse(video.scenes);
        video.entities = JSON.parse(video.entities || '[]');
        video.badge = { text: video.badge_text, theme: video.badge_theme };
        res.json(video);
    } catch (err) {
        console.error('[GET /api/videos/:id] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════
// API: PUT /api/videos/:id — Update video
// ═══════════════════════════════════════════════
app.put('/api/videos/:id', (req, res) => {
    try {
        const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id);
        if (!video) return res.status(404).json({ error: 'Video not found' });

        const { title, scenes, template_type, badge, entities } = req.body;
        const updates = {};

        if (title !== undefined) updates.title = title;
        if (template_type !== undefined) updates.template_type = template_type;
        if (scenes !== undefined) updates.scenes = JSON.stringify(scenes);
        if (badge?.text !== undefined) updates.badge_text = badge.text;
        if (badge?.theme !== undefined) updates.badge_theme = badge.theme;
        if (entities !== undefined) updates.entities = JSON.stringify(entities);

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
        }

        const setClauses = Object.keys(updates).map((k) => `${k} = ?`);
        const values = Object.values(updates);
        values.push(req.params.id);

        db.prepare(`UPDATE videos SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);

        const updated = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id);
        updated.scenes = JSON.parse(updated.scenes);
        updated.entities = JSON.parse(updated.entities || '[]');
        updated.badge = { text: updated.badge_text, theme: updated.badge_theme };
        res.json(updated);
    } catch (err) {
        console.error('[PUT /api/videos/:id] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════
// API: DELETE /api/videos/:id — Delete video
// ═══════════════════════════════════════════════
app.delete('/api/videos/:id', (req, res) => {
    try {
        const result = db.prepare('DELETE FROM videos WHERE id = ?').run(req.params.id);
        if (result.changes === 0) return res.status(404).json({ error: 'Video not found' });
        res.json({ success: true });
    } catch (err) {
        console.error('[DELETE /api/videos/:id] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════
// API 1: POST /api/videos/generate-script
// ═══════════════════════════════════════════════
app.post('/api/videos/generate-script', async (req, res) => {
    try {
        const { input, title } = req.body;

        if (!input || typeof input !== 'string') {
            return res.status(400).json({ error: 'Missing "input" field (article URL or text)' });
        }

        const id = uuidv4();

        // Generate video data via LLM (returns {metadata, badge, entities, scenes})
        const videoData = await generateScript(input);

        // Save to DB
        db.prepare(
            'INSERT INTO videos (id, title, template_type, badge_text, badge_theme, entities, scenes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
            id,
            title || videoData.metadata?.title || `Video ${new Date().toLocaleDateString('en-US')}`,
            'ThreatReport',
            videoData.badge?.text || 'ALERT',
            videoData.badge?.theme || 'info',
            JSON.stringify(videoData.entities || []),
            JSON.stringify(videoData.scenes || []),
            'Draft'
        );

        const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(id);
        video.scenes = JSON.parse(video.scenes);
        video.entities = JSON.parse(video.entities || '[]');
        video.badge = { text: video.badge_text, theme: video.badge_theme };

        console.log(`[API] Script generated: ${id} (${videoData.scenes.length} scenes)`);
        res.status(201).json(video);
    } catch (err) {
        console.error('[POST /generate-script] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════
// API 2: POST /api/videos/:id/generate-audio
// ═══════════════════════════════════════════════
app.post('/api/videos/:id/generate-audio', async (req, res) => {
    const { id } = req.params;

    try {
        const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(id);
        if (!video) return res.status(404).json({ error: 'Video not found' });

        const scenes = JSON.parse(video.scenes);
        if (!scenes.length) return res.status(400).json({ error: 'No scenes to generate audio for' });

        // Return 202 immediately, process in background
        res.status(202).json({ status: 'Generating', message: 'Audio generation started. Listen to SSE for progress.' });

        // Background processing
        (async () => {
            try {
                sendSSE(id, 'audio_start', { total: scenes.length });

                for (let i = 0; i < scenes.length; i++) {
                    const scene = scenes[i];
                    sendSSE(id, 'audio_progress', {
                        sceneId: scene.id,
                        index: i + 1,
                        total: scenes.length,
                        message: `Generating audio for scene ${i + 1}/${scenes.length}...`,
                    });

                    if (!scene.text || scene.text.trim().length === 0) {
                        console.log(`[TTS] Skipping scene ${scene.id}: no text`);
                        continue;
                    }

                    const absPath = getAbsoluteAudioPath(id, scene.id);
                    const result = await generateSceneAudio(scene.text, absPath);

                    if (result) {
                        scene.audioUrl = `/public/${getPublicAudioPath(id, scene.id)}`;
                        scene.durationInFrames = result.durationInFrames;
                    }
                }

                // Update DB with all scene changes (audioUrl + durationInFrames)
                db.prepare('UPDATE videos SET scenes = ?, status = ? WHERE id = ?').run(
                    JSON.stringify(scenes),
                    'Audio_Ready',
                    id
                );

                sendSSE(id, 'audio_complete', {
                    message: 'All audio files generated successfully',
                    scenes: scenes.map((s) => ({
                        id: s.id,
                        audioUrl: s.audioUrl,
                        durationInFrames: s.durationInFrames,
                    })),
                });

                console.log(`[API] Audio generated for video ${id}: ${scenes.length} scenes`);
            } catch (err) {
                console.error(`[TTS Background] Error:`, err.message);
                sendSSE(id, 'audio_error', { error: err.message });
            }
        })();
    } catch (err) {
        console.error('[POST /generate-audio] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════
// API 3: POST /api/videos/:id/render
// ═══════════════════════════════════════════════
app.post('/api/videos/:id/render', async (req, res) => {
    const { id } = req.params;

    try {
        const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(id);
        if (!video) return res.status(404).json({ error: 'Video not found' });
        if (video.status !== 'Audio_Ready') {
            return res.status(400).json({ error: `Cannot render: status is "${video.status}", expected "Audio_Ready"` });
        }

        // Mark as Rendering
        db.prepare('UPDATE videos SET status = ? WHERE id = ?').run('Rendering', id);

        // Return 202 immediately
        res.status(202).json({ status: 'Rendering', message: 'Render started. Listen to SSE for progress.' });

        // Background rendering
        (async () => {
            try {
                sendSSE(id, 'render_start', { message: 'Bundling Remotion project...' });

                // Dynamic import to avoid loading heavy Remotion modules at startup
                const { bundle } = await import('@remotion/bundler');
                const { renderMedia, selectComposition } = await import('@remotion/renderer');
                const { enableTailwind } = await import('@remotion/tailwind-v4');

                const scenes = JSON.parse(video.scenes);
                const totalDuration = scenes.reduce((acc, s) => acc + (s.durationInFrames || 300), 0);

                // Bundle the Remotion project
                const entryPoint = path.join(ROOT_DIR, 'src', 'index.ts');
                sendSSE(id, 'render_progress', { phase: 'bundling', progress: 10 });

                const bundleResult = await bundle({
                    entryPoint,
                    webpackOverride: enableTailwind,
                });

                sendSSE(id, 'render_progress', { phase: 'composing', progress: 30 });

                const inputProps = {
                    template_type: video.template_type,
                    badge: { text: video.badge_text, theme: video.badge_theme },
                    entities: JSON.parse(video.entities || '[]'),
                    scenes,
                };

                const composition = await selectComposition({
                    serveUrl: bundleResult,
                    id: 'DynamicVideo',
                    inputProps,
                });

                // Ensure output dir exists
                const outputDir = path.join(PUBLIC_DIR, 'output');
                fs.mkdirSync(outputDir, { recursive: true });
                const outputPath = path.join(outputDir, `${id}.mp4`);

                sendSSE(id, 'render_progress', { phase: 'rendering', progress: 40 });

                await renderMedia({
                    composition,
                    serveUrl: bundleResult,
                    codec: 'h264',
                    outputLocation: outputPath,
                    inputProps,
                    onProgress: ({ progress }) => {
                        const pct = Math.round(40 + progress * 55);
                        sendSSE(id, 'render_progress', { phase: 'rendering', progress: pct });
                    },
                });

                const videoUrl = `/public/output/${id}.mp4`;
                db.prepare('UPDATE videos SET status = ?, video_url = ? WHERE id = ?').run('Rendered', videoUrl, id);

                sendSSE(id, 'render_complete', {
                    progress: 100,
                    videoUrl,
                    message: 'Video rendered successfully!',
                });

                console.log(`[API] Video rendered: ${outputPath}`);
            } catch (err) {
                console.error(`[Render Background] Error:`, err.message);
                db.prepare('UPDATE videos SET status = ? WHERE id = ?').run('Render_Error', id);
                sendSSE(id, 'render_error', { error: err.message });
            }
        })();
    } catch (err) {
        console.error('[POST /render] Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ── Start Server ──
app.listen(PORT, () => {
    console.log(`\n╔══════════════════════════════════════════════╗`);
    console.log(`║  Zero-Touch Content Factory API Server       ║`);
    console.log(`║  http://localhost:${PORT}                        ║`);
    console.log(`╚══════════════════════════════════════════════╝\n`);
    console.log(`  Endpoints:`);
    console.log(`    GET    /api/videos`);
    console.log(`    GET    /api/videos/:id`);
    console.log(`    PUT    /api/videos/:id`);
    console.log(`    DELETE /api/videos/:id`);
    console.log(`    POST   /api/videos/generate-script`);
    console.log(`    POST   /api/videos/:id/generate-audio`);
    console.log(`    POST   /api/videos/:id/render`);
    console.log(`    GET    /api/videos/:id/events (SSE)\n`);
});
