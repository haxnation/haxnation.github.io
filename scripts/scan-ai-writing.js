'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

// Use the detector package
const AIDetector = require('avoid-ai-writing-detector');

const SITE_ROOT = process.cwd();

// Files to scan - the main site pages (not the auto-synced blog)
const SCAN_FILES = [
    'index.html',
    'contact_card.html',
    'compliance/privacy-notice.html',
    'refund-policy.html',
    'terms-and-conditions.html',
    'services/index.html',
    'community/index.html',
    'sponsor/index.html',
    'mumbai-chapter/index.html',
    'mumbai/index.html',
];

// Threshold per file (deterministic findings)
const THRESHOLD = 6;

// Context: technical for cybersecurity content
const CONTEXT = 'technical';

function stripHtmlToText(html) {
    // Remove script and style elements
    const cleaned = html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

    const dom = new JSDOM(cleaned);
    const document = dom.window.document;

    // Get text content, collapsing whitespace
    let text = document.body ? document.body.textContent : document.textContent || '';

    // Normalize whitespace: replace multiple spaces/newlines with single space
    text = text.replace(/\s+/g, ' ').trim();

    return text;
}

function scanFile(filePath) {
    const fullPath = path.join(SITE_ROOT, filePath);
    if (!fs.existsSync(fullPath)) {
        return { file: filePath, error: 'File not found', findings: 0, pass: true };
    }

    const html = fs.readFileSync(fullPath, 'utf8');
    const text = stripHtmlToText(html);

    if (!text || text.length < 10) {
        return { file: filePath, error: 'No extractable text', findings: 0, pass: true };
    }

    const result = AIDetector.analyzeText(text, {
        contextMode: CONTEXT,
        sourceMode: 'plain',
    });

    const findings = result.issues || [];
    const pass = findings.length <= THRESHOLD;

    return {
        file: filePath,
        words: result.stats ? result.stats.wordCount : 0,
        score: result.score,
        label: result.label,
        findings: findings.length,
        pass,
        types: findings.map(f => f.type).filter((v, i, a) => a.indexOf(v) === i),
        details: findings.map(f => ({
            type: f.type,
            text: f.text,
            severity: f.severity,
        })),
    };
}

function main() {
    console.log(`Scanning ${SCAN_FILES.length} site files for AI writing patterns...\n`);
    console.log(`Context: ${CONTEXT} | Threshold: ${THRESHOLD} findings/file\n`);

    let totalFindings = 0;
    let failedFiles = 0;
    const results = [];

    for (const file of SCAN_FILES) {
        const result = scanFile(file);
        results.push(result);
        totalFindings += result.findings || 0;
        if (!result.pass) failedFiles++;

        const status = result.pass ? 'PASS' : 'FAIL';
        const info = result.error ? `(${result.error})` : `${result.words} words, score ${result.score} (${result.label})`;
        console.log(`${status} ${result.file} — ${result.findings || 0} finding(s), threshold ${THRESHOLD} ${info}`);
        if (result.details && result.details.length > 0) {
            for (const d of result.details) {
                console.log(`      [${d.severity}] ${d.type}: "${d.text}"`);
            }
        }
    }

    console.log(`\n=== Summary ===`);
    console.log(`Files scanned: ${results.length}`);
    console.log(`Total findings: ${totalFindings}`);
    console.log(`Failed files: ${failedFiles}`);

    process.exit(failedFiles > 0 ? 1 : 0);
}

main();
