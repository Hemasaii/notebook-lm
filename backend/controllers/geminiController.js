// File: controllers/geminiController.js
"use strict";

const path = require("path");

// We try to require the SDK (CommonJS). If it fails (ESM-only), we dynamically import.
async function importGenAiSDK() {
  try {
    // attempt normal require
    const sdk = require("@google/generative-ai");
    return sdk;
  } catch (errRequire) {
    // fallback to dynamic import (for ESM-only SDK builds)
    try {
      const mod = await import("@google/generative-ai");
      return mod;
    } catch (errImport) {
      console.error("Failed to load @google/generative-ai SDK:", errRequire, errImport);
      return null;
    }
  }
}

// Create a client based on environment and SDK shape
async function createGenAIClient() {
  const SDK = await importGenAiSDK();
  if (!SDK) return null;

  const GoogleGenerativeAI = SDK.GoogleGenerativeAI || SDK.default?.GoogleGenerativeAI || SDK.default;

  if (!GoogleGenerativeAI) {
    console.warn("GoogleGenerativeAI class/function not found on SDK exports. SDK object keys:", Object.keys(SDK));
    return null;
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.warn("GEMINI_API_KEY not set in environment.");
    return null;
  }

  // Try common accepted constructors:
  try {
    // new GoogleGenerativeAI({ apiKey: key }) OR new GoogleGenerativeAI(key)
    return new GoogleGenerativeAI({ apiKey: key });
  } catch (err1) {
    try {
      return new GoogleGenerativeAI(key);
    } catch (err2) {
      console.error("Failed to construct GoogleGenerativeAI with common patterns:", err1, err2);
      return null;
    }
  }
}

// Robust JSON parse helpers
function safeJSONParse(text) {
  if (typeof text !== "string") return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractJsonFromText(text) {
  if (!text || typeof text !== "string") return null;

  // strip common fences
  const cleaned = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();

  // Try direct parse
  let p = safeJSONParse(cleaned);
  if (p) return p;

  // find balanced braces
  const start = cleaned.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1);
        const q = safeJSONParse(candidate);
        if (q) return q;
        break;
      }
    }
  }

  // regex fallback
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    p = safeJSONParse(match[0]);
    if (p) return p;
  }

  return null;
}

function withTimeout(promise, ms) {
  const t = new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini response timed out")), ms));
  return Promise.race([promise, t]);
}

function enrichNode(node) {
  if (!node || typeof node !== "object") return node;
  if (!node.attributes) node.attributes = { content: "" };
  if (!node.attributes.details) node.attributes.details = node.attributes.content || "No details available";
  if (Array.isArray(node.children)) {
    node.children = node.children.map(enrichNode);
  } else {
    node.children = node.children ? [enrichNode(node.children)] : [];
  }
  return node;
}

const generateText = async (req, res) => {
  const inputText = req.body.prompt?.trim();
  if (!inputText || typeof inputText !== "string") {
    return res.status(400).json({ error: "Invalid input text" });
  }

  const genAI = await createGenAIClient();
  if (!genAI) {
    return res.status(500).json({
      error: "Gemini client not configured. Ensure GEMINI_API_KEY is set and @google/generative-ai is installed.",
    });
  }

  try {
    console.log("generateText: input length", inputText.length);

    const strictPrompt = `
You are an API that converts text into a hierarchical JSON tree for react-d3-tree.

Rules:
- Output ONLY valid JSON. No markdown, no text.
- JSON format: { "name": string, "attributes": { "content": string }, "children": [] }
- Each heading or subheading becomes a node.
- Paragraphs or bullet points attach as leaf children.
- Nest recursively (heading -> subheading -> points).
- Include the full text for each node in attributes.content.

Document:
${inputText}
`.trim();

    // Defensive: try to get the generative model (modern API)
    let model;
    try {
      model = genAI.getGenerativeModel
        ? genAI.getGenerativeModel({ model: "gemini-2.5-flash" })
        : genAI; // in case the instance itself is the client
    } catch (err) {
      console.warn("getGenerativeModel failed, falling back to genAI instance:", err);
      model = genAI;
    }

    // Build call promise depending on SDK method names
    const callModel = async () => {
      // Preferred: model.generateContent({ contents: [...] })
      if (typeof model.generateContent === "function") {
        const r = await model.generateContent({
          contents: [{ parts: [{ text: strictPrompt }] }],
        });
        // r may contain .response which might be a Response-like object or have .text()
        if (r?.response?.text && typeof r.response.text === "function") {
          return await r.response.text();
        }
        if (typeof r?.text === "function") {
          return await r.text();
        }
        if (typeof r?.text === "string") return r.text;
        return JSON.stringify(r);
      }

      // Older/alternate: model.generate({ prompt: ... })
      if (typeof model.generate === "function") {
        const r = await model.generate({ prompt: strictPrompt });
        if (r?.text) return r.text;
        return JSON.stringify(r);
      }

      // Alternate: model.call or genAI.generateContent on the top-level
      if (typeof model.call === "function") {
        const r = await model.call(strictPrompt);
        if (r?.text) return r.text;
        return JSON.stringify(r);
      }

      // Last resort: try top-level genAI.generateContent
      if (typeof genAI.generateContent === "function") {
        const r = await genAI.generateContent({
          contents: [{ parts: [{ text: strictPrompt }] }],
        });
        if (r?.response?.text && typeof r.response.text === "function") {
          return await r.response.text();
        }
        return JSON.stringify(r);
      }

      throw new Error("No supported generate method found on model/genAI instance");
    };

    let rawText;
    try {
      rawText = await withTimeout(callModel(), 30_000);
    } catch (err) {
      console.error("Model call failed:", err);
      return res.status(502).json({ error: "Failed to call Gemini model", detail: err.message });
    }

    const structureText = (typeof rawText === "string" ? rawText : JSON.stringify(rawText)).trim();
    console.log("Gemini raw output (truncated):", structureText.slice(0, 800));

    const parsed = extractJsonFromText(structureText);
    if (!parsed) {
      console.error("Failed to parse JSON from Gemini output.");
      return res.status(500).json({
        error: "Gemini returned invalid JSON",
        raw: structureText,
        structure: {
          name: "Document",
          attributes: { content: "Failed to parse content" },
          children: [],
        },
      });
    }

    const enriched = enrichNode(parsed);
    return res.json({ structure: enriched });
  } catch (err) {
    console.error("generateText error:", err);
    return res.status(500).json({ error: "Failed to generate roadmap", detail: err.message });
  }
};

module.exports = { generateText };
