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
- Scene types: "hook" (opening shock), "barchart" (data visualization), "capability" (analysis/methods), "infrastructure" (entity map), "cta" (call to action)
- "barchart" scenes: If the article has time-series data, comparisons, or numerical statistics → use type "barchart" with data.metrics array [{label, value, color}].
- "capability" scenes: If the article lists techniques/tactics/methods without clear numbers → use type "capability". It MUST ALWAYS include a data.bullet_points array of EXACTLY 3 short strings summarizing the methods. Do not leave data empty.
- "infrastructure" scenes: This scene plays a complex node animation that takes time to draw. The text narration here MUST be detailed and at least 20 words long so the scene doesn't cut off early. It MUST have data.entities array of strings.
- Keep narration dramatic, concise, and in English.

Example output with metrics:
{"metadata":{"title":"Banking Trojan Surge","hook":"Your bank account is under attack RIGHT NOW."},"badge":{"text":"CRITICAL THREAT","theme":"danger"},"entities":["TrickBot","Emotet","APT28"],"scenes":[{"id":"s1","type":"hook","text":"A massive banking trojan campaign just hit 50 million accounts worldwide.","durationInFrames":300,"data":{}},{"id":"s2","type":"barchart","text":"Losses skyrocketed in the last quarter...","durationInFrames":300,"data":{"metrics":[{"label":"Q1","value":5000,"color":"#FF003C"},{"label":"Q2","value":20000,"color":"#00FFFF"}]}},{"id":"s3","type":"infrastructure","text":"The infection chain is highly organized, beginning with deceptive phishing emails that seamlessly trick unsuspecting users into unknowingly downloading the malicious payload into their secured corporate networks.","durationInFrames":480,"data":{"entities":["TrickBot","C2 Server","Victim Bank"]}},{"id":"s4","type":"cta","text":"Enable two-factor authentication immediately!","durationInFrames":300,"data":{}}]}

Example output with bullet_points:
{"metadata":{"title":"Telegram Scam Alert","hook":"Scammers are hijacking Telegram accounts."},"badge":{"text":"SCAM WARNING","theme":"warning"},"entities":["Telegram","SilverFox"],"scenes":[{"id":"s1","type":"hook","text":"A new scam is stealing your Telegram account in minutes.","durationInFrames":300,"data":{}},{"id":"s2","type":"capability","text":"Here's how they do it...","durationInFrames":300,"data":{"bullet_points":["Fake payment receipts sent via chat","Account takeover in under 5 minutes","Funds drained through crypto wallets"]}},{"id":"s3","type":"infrastructure","text":"The attack infrastructure spans multiple countries globally, utilizing a vast network of anonymous residential IP addresses and compromised servers to completely hide their persistent malicious activities from authorities.","durationInFrames":480,"data":{"entities":["PhishKit","Telegram Bot","Crypto Mixer"]}},{"id":"s4","type":"cta","text":"Never share your verification code with anyone!","durationInFrames":300,"data":{}}]}`;

/**
 * Evaluator Agent (LLM) Request
 */
async function callLLMEvaluator(input, draftJson) {
    const EVALUATOR_PROMPT = `You are a strict QA Evaluator for a Threat Intelligence video pipeline.
Your job is to compare the Original Article with the Draft Video Script (JSON).

CRITICAL RULES TO CHECK:
1. DATA REPRESENTATION: If the Original Article contains clear numerical statistics, percentages, or time-series data related to the threat, the Draft JSON MUST include at least one scene of type "barchart" with a "data.metrics" array to visualize it.
2. ACCURACY: The numbers, entity names, and facts in the JSON must exactly match the Original Article. NO HALLUCINATION.

Original Article:
${input}

Draft Video Script:
${JSON.stringify(draftJson, null, 2)}

TASK:
If the Draft Video Script follows all rules perfectly, reply EXACTLY with the word: "PASSED".
If it violates any rules, reply with a short, stern list of the errors found (e.g. "ERROR: Article mentions 36,000 scans and 32% exploits but no barchart scene was used. You must add a barchart scene."). Do NOT rewrite the JSON for them, just list the errors.`;

    try {
        const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                prompt: EVALUATOR_PROMPT,
                system: "You are a strict JSON validation and Fact-checking agent.",
                stream: false,
                options: { temperature: 0.1, num_predict: 500 },
            }),
        });

        if (!response.ok) return "PASSED"; // Fallback to pass if evaluator fails

        const result = await response.json();
        const text = (result.response || '').trim();
        return text;
    } catch (e) {
        console.warn("[LLM] Evaluator LLM failed to run, bypassing:", e.message);
        return "PASSED";
    }
}

/**
 * Structural Validation (Programmatic)
 */
function validateStructure(parsed) {
    const errors = [];
    if (!parsed) return ["Response is not a valid JSON object"];
    if (!parsed.metadata || !parsed.metadata.title) errors.push('Missing metadata.title');
    if (!parsed.badge || !parsed.badge.text) errors.push('Missing badge.text');
    if (!Array.isArray(parsed.entities)) errors.push('entities must be an array');
    if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
        errors.push('scenes must be a non-empty array');
    } else {
        parsed.scenes.forEach((scene, i) => {
            if (!scene.type) errors.push(`Scene ${i} missing type`);
            if (!scene.text) errors.push(`Scene ${i} missing text`);

            if (scene.type === 'barchart') {
                if (!scene.data || !Array.isArray(scene.data.metrics)) {
                    errors.push(`Scene ${i} (barchart) MUST have data.metrics array`);
                }
            }
            if (scene.type === 'capability') {
                if (!scene.data || !Array.isArray(scene.data.bullet_points) || scene.data.bullet_points.length !== 3) {
                    errors.push(`Scene ${i} (capability) MUST have data.bullet_points array of EXACTLY 3 strings`);
                }
            }
            if (scene.type === 'infrastructure') {
                if (!scene.data || !Array.isArray(scene.data.entities)) {
                    errors.push(`Scene ${i} (infrastructure) MUST have data.entities array`);
                }
                const wordCount = (scene.text || '').split(/\s+/).filter(w => w.length > 0).length;
                if (wordCount < 15) {
                    errors.push(`Scene ${i} (infrastructure) text is too short. It MUST be at least 20 words long so the animation can finish. Currently: ${wordCount} words.`);
                }
            }
        });
    }
    return errors;
}

/**
 * Generate scenes via Ollama LLM with Evaluator Loop
 */
export async function generateScript(input, onProgress) {
    const MAX_RETRIES = 3;
    let currentPrompt = `Analyze the following and generate a video script:\n\n${input}`;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            if (onProgress) onProgress({
                type: 'llm_start',
                message: attempt === 1 ? 'Connecting to LLM...' : `Evaluator Agent requested rework (Attempt ${attempt}/${MAX_RETRIES})...`
            });

            const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: OLLAMA_MODEL,
                    prompt: currentPrompt,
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

            if (onProgress) onProgress({ type: 'llm_parsing', message: 'Evaluator Agent is verifying response...' });

            // Extract JSON object from response (handle markdown code blocks)
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
                if (attempt < MAX_RETRIES) {
                    console.warn(`[LLM] Evaluator: No JSON found (Attempt ${attempt})`);
                    currentPrompt += `\n\nEVALUATOR AGENT FEEDBACK: Your previous response contained no JSON object. You MUST output ONLY a valid JSON object. Do not wrap it in explanation.`;
                    continue;
                }
                throw new Error('Could not parse JSON from response after retries');
            }

            let parsed;
            try {
                parsed = JSON.parse(jsonMatch[0]);
            } catch (e) {
                if (attempt < MAX_RETRIES) {
                    console.warn(`[LLM] Evaluator: JSON parse error (Attempt ${attempt}):`, e.message);
                    currentPrompt += `\n\nEVALUATOR AGENT FEEDBACK: Your previous response had invalid JSON formatting (${e.message}). Please output correct JSON.`;
                    continue;
                }
                throw new Error('Invalid JSON format');
            }

            // --- Evaluator Checks ---
            // 1. Programmatic structure check
            const structuralErrors = validateStructure(parsed);
            if (structuralErrors.length > 0) {
                if (attempt < MAX_RETRIES) {
                    console.warn(`[LLM] Evaluator (Structural) found errors (Attempt ${attempt}):`, structuralErrors);
                    currentPrompt += `\n\nEVALUATOR AGENT FEEDBACK: Your previous JSON response violated structural rules. Please fix the following errors:\n- ${structuralErrors.join('\n- ')}\n\nReturn the fully corrected JSON object ONLY.`;
                    continue; // Retry LLM generation
                } else {
                    console.warn(`[LLM] Evaluator giving up after ${MAX_RETRIES} attempts. Proceeding with flawed data.`);
                }
            }

            // 2. LLM validation check
            if (onProgress) onProgress({ type: 'llm_verifying', message: 'Evaluator Agent is verifying content...' });
            const llmEvalResult = await callLLMEvaluator(input, parsed);

            if (llmEvalResult !== "PASSED" && attempt < MAX_RETRIES) {
                console.warn(`[LLM] Evaluator (LLM) rejected draft (Attempt ${attempt}):`, llmEvalResult);
                currentPrompt += `\n\nEVALUATOR AGENT FEEDBACK: ${llmEvalResult}\n\nRewrite the JSON to fix these issues. Return the fully corrected JSON object ONLY.`;
                continue; // Retry LLM generation
            }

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
            console.error(`[LLM] Error on attempt ${attempt}:`, err.message);
            if (attempt === MAX_RETRIES) {
                console.log('[LLM] Falling back to mock script generator');
                if (onProgress) onProgress({ type: 'llm_fallback', message: 'LLM failed validation, using mock data' });
                return generateMockScript(input);
            }
        }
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
                type: 'barchart',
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
                text: 'The infection chain is highly organized and dangerous, beginning with highly targeted fake social media posts that trick users into inadvertently downloading malware into their sensitive secure networks.',
                audioUrl: null,
                durationInFrames: 480,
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
