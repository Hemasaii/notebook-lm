// File: controllers/pdfController.js
"use strict";

const express = require("express");
const multer = require("multer");
const PDFExtract = require("pdf.js-extract").PDFExtract;
const axios = require("axios");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB limit (increase if needed)
});

// Configure where to POST extracted text for Gemini-based parsing (default local backend)
const BACKEND_API_URL = process.env.BACKEND_API_URL || `http://localhost:${process.env.PORT || 5000}`;
const USE_GEMINI_FOR_PDF = (process.env.USE_GEMINI_FOR_PDF || "false").toLowerCase() === "true";
const GEMINI_PROMPT_MAX_CHARS = Number(process.env.GEMINI_PROMPT_MAX_CHARS || 120000); // safety cap

router.post("/process-pdf", upload.single("pdf"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No PDF uploaded" });
  }

  const pdfExtract = new PDFExtract();
  const options = {};

  try {
    const data = await new Promise((resolve, reject) => {
      pdfExtract.extractBuffer(req.file.buffer, options, (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      });
    });

    // Defensive text extraction
    const fullText = (data.pages || [])
      .map((page) =>
        (page.content || []).map((item) => (typeof item.str === "string" ? item.str : "")).join(" ")
      )
      .filter(Boolean)
      .join("\n\n")
      .trim();

    if (!fullText) {
      console.warn("PDF processed but no text extracted (image-only PDF?).");
      // Return a minimal valid tree so frontend won't crash
      return res.json({
        structure: {
          name: "Document (no text found)",
          attributes: { content: "" },
          children: [],
        },
      });
    }

    // If configured, send text to the local generate-text endpoint which uses Gemini
    if (USE_GEMINI_FOR_PDF) {
      try {
        // Truncate to safe size to avoid sending an enormous payload to the LLM
        const promptText = fullText.length > GEMINI_PROMPT_MAX_CHARS
          ? `${fullText.slice(0, GEMINI_PROMPT_MAX_CHARS)}\n\n[TRUNCATED: original text omitted due to size]`
          : fullText;

        const resp = await axios.post(
          `${BACKEND_API_URL}/generate-text`,
          { prompt: promptText },
          { timeout: 120_000 } // 2 minutes
        );

        const structure = resp?.data?.structure;
        if (structure && structure.name) {
          // ensure attributes exist in returned structure for frontend compatibility
          const normalized = normalizeTreeAttributes(structure);
          return res.json({ structure: normalized });
        } else {
          console.warn("Gemini endpoint returned no valid structure, falling back to local parser.", resp?.data);
        }
      } catch (err) {
        console.error("Error calling local /generate-text:", err?.message || err);
        // fall through to local parser
      }
    }

    // Fallback/local parser (fast, offline)
    const tree = generateTreeFromText(fullText);
    return res.json({ structure: normalizeTreeAttributes(tree) });
  } catch (error) {
    console.error("[PDF Processing Error]", error);
    return res.status(500).json({ error: "Failed to process PDF", detail: error?.message || String(error) });
  }
});

/**
 * Ensure every node has attributes.content and children array for react-d3-tree compatibility
 */
function normalizeTreeAttributes(node) {
  if (!node || typeof node !== "object") return node;
  const normalized = {
    name: node.name || "Untitled",
    attributes: Object.assign({}, node.attributes || {}, { content: (node.attributes && node.attributes.content) || node.content || "" }),
    children: Array.isArray(node.children) ? node.children.map(normalizeTreeAttributes) : [],
  };
  return normalized;
}

/**
 * Very lightweight local parser that attempts to detect chapters and sections using heuristics.
 * It's not perfect, but useful offline and will always return a valid tree shape.
 */
function generateTreeFromText(text) {
  if (!text || typeof text !== "string") {
    return { name: "Document", attributes: { content: "" }, children: [] };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Heuristic: find "Chapter <n>" headings
  const chapters = [];
  let currentChapter = { title: "Untitled", contentLines: [] };

  const chapterRegex = /^(Chapter\s+\d+[:\.\-\s]*.*)|(^CHAPTER\s+\d+[:\.\-\s]*.*)/i;
  const sectionRegex = /^(Section\s+\d+(\.\d+)*[:\.\-\s]*.*)|(^\d+\.\s+[A-Z][\w\s,-]{3,})/i;

  for (const line of lines) {
    if (chapterRegex.test(line)) {
      // push previous
      if (currentChapter) {
        chapters.push(currentChapter);
      }
      currentChapter = { title: line, contentLines: [] };
    } else {
      currentChapter.contentLines.push(line);
    }
  }
  if (currentChapter) chapters.push(currentChapter);

  // If we didn't detect any chapter-like headings, fallback to chunking the document into 4 parts
  if (chapters.length === 0) {
    const approxChunkSize = Math.max(1, Math.floor(lines.length / 4));
    const children = [];
    for (let i = 0; i < 4; i++) {
      const start = i * approxChunkSize;
      const chunkLines = lines.slice(start, start + approxChunkSize);
      if (chunkLines.length === 0) continue;
      children.push({
        name: `Part ${i + 1}`,
        attributes: { content: chunkLines.join("\n") },
        children: [],
      });
    }
    return {
      name: "Document",
      attributes: { content: text.slice(0, 3000) },
      children,
    };
  }

  // Build tree: chapter -> try to detect sections within chapter.contentLines
  const treeChildren = chapters.map((chap) => {
    const content = chap.contentLines.join("\n");
    // detect sections inside the chapter
    const sectionCandidates = [];
    let currSection = { title: undefined, lines: [] };
    const addSection = () => {
      if (currSection.title || currSection.lines.length) {
        sectionCandidates.push({ title: currSection.title || "Section", content: currSection.lines.join("\n") });
        currSection = { title: undefined, lines: [] };
      }
    };

    for (const ln of chap.contentLines) {
      if (sectionRegex.test(ln)) {
        addSection();
        currSection.title = ln;
      } else {
        currSection.lines.push(ln);
      }
    }
    addSection();

    const sectionNodes = sectionCandidates.length
      ? sectionCandidates.map((s, idx) => ({
          name: s.title || `Section ${idx + 1}`,
          attributes: { content: s.content || "" },
          children: [],
        }))
      : // if no sections found, create a single leaf containing the chapter content
        [
          {
            name: "Content",
            attributes: { content: content || "" },
            children: [],
          },
        ];

    return {
      name: chap.title || "Chapter",
      attributes: { content: chap.contentLines.slice(0, 50).join("\n") }, // short snippet
      children: sectionNodes,
    };
  });

  return {
    name: "Document",
    attributes: { content: lines.slice(0, 100).join("\n") },
    children: treeChildren,
  };
}

module.exports = router;
