import { Actor, log } from 'apify';

const API_URL = 'https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/';

function cleanText(value, maxLen = 0) {
    if (value === null || value === undefined) return '';
    const cleaned = String(value).replace(/\s+/g, ' ').trim();
    if (maxLen > 0 && cleaned.length > maxLen) {
        return `${cleaned.slice(0, maxLen - 1).trim()}…`;
    }
    return cleaned;
}

function isoDateDaysAgo(days) {
    const d = new Date(Date.now() - days * 86400 * 1000);
    return d.toISOString().slice(0, 10);
}

function isValidIsoDate(s) {
    return /^\d{4}-\d{2}-\d{2}$/.test(cleanText(s));
}

function normalizeDate(raw) {
    const s = cleanText(raw);
    if (!s) return 'Unknown';
    return s.slice(0, 10);
}

async function fetchJsonWithRetry(url, maxRetries = 3) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    'User-Agent': 'b2bdataforge-cfpb-complaints-mcp/0.1 (+https://apify.com/b2bdataforge)',
                },
            });

            if (response.status === 429 || response.status >= 500) {
                const waitMs = 1000 * attempt * attempt;
                log.warning(`CFPB API returned HTTP ${response.status}. Retrying in ${waitMs}ms (${attempt}/${maxRetries}).`);
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
            }

            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`CFPB API HTTP ${response.status}: ${text.slice(0, 400)}`);
            }

            return await response.json();
        } catch (err) {
            lastError = err;
            if (attempt < maxRetries) {
                const waitMs = 800 * attempt;
                log.warning(`Network error (${attempt}/${maxRetries}): ${err.message}. Retrying in ${waitMs}ms.`);
                await new Promise((r) => setTimeout(r, waitMs));
            }
        }
    }
    throw lastError || new Error('Failed to fetch from CFPB Complaints API after retries.');
}

await Actor.init();

const startedAt = Date.now();
const input = (await Actor.getInput()) || {};

const searchQuery = cleanText(input.searchQuery);
const company = cleanText(input.company);
const product = cleanText(input.product) || 'ALL';
const stateCode = cleanText(input.state).toUpperCase();
const onlyWithNarrative = Boolean(input.onlyWithNarrative);
const maxItems = Math.min(Math.max(Number(input.maxItems) || 50, 1), 5000);

const dateTo = isValidIsoDate(input.dateTo) ? cleanText(input.dateTo) : isoDateDaysAgo(0);
const dateFrom = isValidIsoDate(input.dateFrom) ? cleanText(input.dateFrom) : isoDateDaysAgo(60);

log.info('Starting CFPB consumer complaints extraction.', {
    searchQuery: searchQuery || null,
    company: company || null,
    product,
    state: stateCode || null,
    onlyWithNarrative,
    dateFrom,
    dateTo,
    maxItems,
});

let frm = 0;
let totalSaved = 0;
let totalAvailable = 0;
let requestsMade = 0;
const seenIds = new Set();

while (totalSaved < maxItems && frm < 10000) {
    const remaining = maxItems - totalSaved;
    const size = Math.min(100, remaining);

    const params = new URLSearchParams();
    params.set('size', String(size));
    params.set('frm', String(frm));
    params.set('sort', 'created_date_desc');
    params.set('no_aggs', 'true');
    params.set('date_received_min', dateFrom);
    params.set('date_received_max', dateTo);

    if (searchQuery) params.set('search_term', searchQuery);
    if (company) params.set('company', company);
    if (product && product !== 'ALL') params.set('product', product);
    if (/^[A-Z]{2}$/.test(stateCode)) params.set('state', stateCode);
    if (onlyWithNarrative) params.set('has_narrative', 'true');

    const requestUrl = `${API_URL}?${params.toString()}`;
    requestsMade += 1;

    const data = await fetchJsonWithRetry(requestUrl);
    const hitsObj = data?.hits || {};
    const hits = Array.isArray(hitsObj.hits) ? hitsObj.hits : [];
    const totalRaw = hitsObj.total;
    totalAvailable = typeof totalRaw === 'object' ? Number(totalRaw?.value || 0) : Number(totalRaw || 0);

    if (hits.length === 0) {
        break;
    }

    const batch = [];
    for (const hit of hits) {
        if (totalSaved + batch.length >= maxItems) break;
        const src = hit?._source || {};
        const complaintId = cleanText(src.complaint_id || hit?._id) || 'N/A';
        if (seenIds.has(complaintId)) continue;
        seenIds.add(complaintId);

        batch.push({
            complaintId,
            dateReceived: normalizeDate(src.date_received),
            dateSentToCompany: normalizeDate(src.date_sent_to_company),
            company: cleanText(src.company) || 'Unknown Company',
            product: cleanText(src.product) || 'Not specified',
            subProduct: cleanText(src.sub_product) || null,
            issue: cleanText(src.issue) || 'Not specified',
            subIssue: cleanText(src.sub_issue) || null,
            companyResponse: cleanText(src.company_response) || 'In progress',
            companyPublicResponse: cleanText(src.company_public_response) || null,
            timelyResponse: cleanText(src.timely) || 'N/A',
            submittedVia: cleanText(src.submitted_via) || null,
            state: cleanText(src.state) || 'N/A',
            zipCode: cleanText(src.zip_code) || null,
            tags: cleanText(src.tags) || null,
            consumerNarrative: cleanText(src.complaint_what_happened, 1500) || null,
            complaintUrl: complaintId !== 'N/A'
                ? `https://www.consumerfinance.gov/data-research/consumer-complaints/search/detail/${encodeURIComponent(complaintId)}`
                : 'https://www.consumerfinance.gov/data-research/consumer-complaints/',
            scrapedAt: new Date().toISOString(),
        });
    }

    if (batch.length > 0) {
        await Actor.pushData(batch);
        totalSaved += batch.length;
    }

    frm += hits.length;
    if (hits.length < size || (totalAvailable > 0 && frm >= totalAvailable)) {
        break;
    }
}

const metrics = {
    itemsSaved: totalSaved,
    totalMatchingComplaints: totalAvailable,
    requestsMade,
    durationMs: Date.now() - startedAt,
    dateWindow: { dateFrom, dateTo },
    filtersApplied: {
        searchQuery: searchQuery || null,
        company: company || null,
        product,
        state: stateCode || null,
        onlyWithNarrative,
    },
};

await Actor.setValue('RUN_METRICS', metrics);
log.info('CFPB complaints extraction completed.', metrics);

await Actor.exit();
