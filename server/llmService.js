/**
 * llmService.js — Ollama LLM integration for script generation
 *
 * Connects to Ollama API to generate structured video scenes from article text.
 * Falls back to mock data if LLM is unreachable.
 */

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://192.168.1.6:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3:4b-instruct-2507-q4_K_M';

const SYSTEM_PROMPT = `You are a Threat Intelligence video script writer for short-form vertical videos.
Given an article URL or raw text about cybersecurity threats or tech news, extract key entities and write a SHORT dramatic video script in English.

RULES:
- Total script must NOT exceed 150 words across all scenes.
- Output MUST be valid JSON object only, no markdown, no explanation, no thinking tags.
- The JSON object has these top-level fields:
  - "metadata": { "title": string, "hook": string (attention-grabbing opening line) }
  - "badge": { "text": string (max 4-5 words, uppercase), "theme": "danger"|"warning"|"info"|"success" }
  - "entities": string[] (key actors, malware names, organizations involved)
  - "scenes": array of scene objects

BADGE RULES:
- If article describes critical vulnerability (CVSS score), use theme "danger" with text like "SEVERITY: 9.8/10"
- If article describes an attack campaign, use theme "warning" with text like "ATTACK CAMPAIGN"
- If article is general tech/security news, use theme "info" with text like "TECH ALERT"
- If article describes a fix/patch/mitigation, use theme "success" with text like "PATCH RELEASED"

SCENE RULES:
- Each scene has: id, type, text (English narration), durationInFrames (default 300), data (object)
- Scene types: "hook" (opening shock), "capability" (analysis/data), "infrastructure" (entity map), "cta" (call to action)
- "capability" scenes: If the article has time-series data or numerical statistics → use data.metrics array [{label, value, color}]. If the article lists techniques/tactics/methods without clear numbers → use data.bullet_points array of 3 short strings.
- "infrastructure" scenes MUST have data.entities array of strings.
- Keep narration dramatic, concise, and in English.

Example output with metrics:
{"metadata":{"title":"Banking Trojan Surge","hook":"Your bank account is under attack RIGHT NOW."},"badge":{"text":"CRITICAL THREAT","theme":"danger"},"entities":["TrickBot","Emotet","APT28"],"scenes":[{"id":"s1","type":"hook","text":"A massive banking trojan campaign just hit 50 million accounts worldwide.","durationInFrames":300,"data":{}},{"id":"s2","type":"capability","text":"Losses skyrocketed in the last quarter...","durationInFrames":300,"data":{"metrics":[{"label":"Q1","value":5000,"color":"#FF003C"},{"label":"Q2","value":20000,"color":"#00FFFF"}]}},{"id":"s3","type":"infrastructure","text":"The infection chain starts with phishing emails...","durationInFrames":300,"data":{"entities":["TrickBot","C2 Server","Victim Bank"]}},{"id":"s4","type":"cta","text":"Enable two-factor authentication immediately!","durationInFrames":300,"data":{}}]}

Example output with bullet_points:
{"metadata":{"title":"Telegram Scam Alert","hook":"Scammers are hijacking Telegram accounts."},"badge":{"text":"SCAM WARNING","theme":"warning"},"entities":["Telegram","SilverFox"],"scenes":[{"id":"s1","type":"hook","text":"A new scam is stealing your Telegram account in minutes.","durationInFrames":300,"data":{}},{"id":"s2","type":"capability","text":"Here's how they do it...","durationInFrames":300,"data":{"bullet_points":["Fake payment receipts sent via chat","Account takeover in under 5 minutes","Funds drained through crypto wallets"]}},{"id":"s3","type":"infrastructure","text":"The attack infrastructure spans multiple countries...","durationInFrames":300,"data":{"entities":["PhishKit","Telegram Bot","Crypto Mixer"]}},{"id":"s4","type":"cta","text":"Never share your verification code with anyone!","durationInFrames":300,"data":{}}]}`;

/**
 * Generate scenes via Ollama LLM
 */
export async function generateScript(input, onProgress) {
    try {
        if (onProgress) onProgress({ type: 'llm_start', message: 'Connecting to LLM...' });

        const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                prompt: `Analyze the following and generate a video script:\n\n${input}`,
                system: SYSTEM_PROMPT,
                stream: false,
                options: { temperature: 0.7, num_predict: 2048 },
            }),
        });

        if (!response.ok) {
            throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
        }

        const result = await response.json();
        const text = result.response || '';

        if (onProgress) onProgress({ type: 'llm_parsing', message: 'Parsing LLM response...' });

        // Extract JSON object from response (handle markdown code blocks)
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.warn('[LLM] Could not parse JSON from response, falling back to mock');
            console.warn('[LLM] Raw response:', text.substring(0, 500));
            return generateMockScript(input);
        }

        const parsed = JSON.parse(jsonMatch[0]);

        // Normalize the result
        const videoData = {
            metadata: parsed.metadata || { title: 'Untitled', hook: '' },
            badge: parsed.badge || { text: 'ALERT', theme: 'info' },
            entities: parsed.entities || [],
            scenes: (parsed.scenes || []).map((scene, i) => ({
                id: scene.id || `s${i + 1}`,
                type: scene.type || 'hook',
                text: scene.text || '',
                audioUrl: null,
                durationInFrames: scene.durationInFrames || 300,
                data: scene.data || {},
            })),
        };

        return videoData;
    } catch (err) {
        console.error('[LLM] Error:', err.message);
        console.log('[LLM] Falling back to mock script generator');
        if (onProgress) onProgress({ type: 'llm_fallback', message: 'LLM unreachable, using mock data' });
        return generateMockScript(input);
    }
}

/**
 * Mock script generator (fallback when LLM is unavailable)
 */
function generateMockScript(input) {
    const snippet = typeof input === 'string' ? input.substring(0, 60) : 'cybersecurity news';

    return {
        metadata: {
            title: 'Threat Intelligence Report',
            hook: `BREAKING: ${snippet}...`,
        },
        badge: { text: 'CRITICAL THREAT', theme: 'danger' },
        entities: ['ThreatActor', 'MalwareX', 'C2_Server', 'Victim_Corp'],
        scenes: [
            {
                id: 's1',
                type: 'hook',
                text: `WARNING: ${snippet}... This is a critical threat that demands your immediate attention.`,
                audioUrl: null,
                durationInFrames: 300,
                data: {},
            },
            {
                id: 's2',
                type: 'capability',
                text: 'Recorded losses have surged dramatically in just a short period of time.',
                audioUrl: null,
                durationInFrames: 300,
                data: {
                    metrics: [
                        { label: 'Q1 2024', value: 5000, color: '#FF003C' },
                        { label: 'Q2 2024', value: 15000, color: '#FF6B35' },
                        { label: 'Q3 2024', value: 42000, color: '#FFAA00' },
                        { label: 'Q4 2024', value: 85000, color: '#00FFFF' },
                    ],
                },
            },
            {
                id: 's3',
                type: 'infrastructure',
                text: 'The infection chain begins with fake social media posts spreading malware.',
                audioUrl: null,
                durationInFrames: 300,
                data: {
                    entities: ['PhishBot', 'MalwareX', 'C2_Server', 'Victim_Network'],
                },
            },
            {
                id: 's4',
                type: 'cta',
                text: 'Update your security software and enable two-factor authentication immediately!',
                audioUrl: null,
                durationInFrames: 300,
                data: {},
            },
        ],
    };
}
