import axios from 'axios';
import { resolvePhone } from './phoneCountry';
import { getTracking } from './leadTracking';
import { getLocationFields } from './geoLocation';
import { getVisitorFields } from './visitor';

// Set NEXT_PUBLIC_API_BASE_URL (or NEXT_PUBLIC_API_URL). Production builds fall back to the live backend;
// `next dev` falls back to a local backend, so a missing .env.local can never send real replies or edit real leads.
const PRODUCTION_API = 'https://awrpmqzwtp.ap-south-1.awsapprunner.com';
const LOCAL_API = 'http://localhost:4000';
const API_BASE_URL = (
	process.env.NEXT_PUBLIC_API_BASE_URL ||
	process.env.NEXT_PUBLIC_API_URL ||
	(process.env.NODE_ENV === 'production' ? PRODUCTION_API : LOCAL_API)
).replace(/\/+$/, '');

export const API_BASE = API_BASE_URL;

const api = axios.create({
	baseURL: API_BASE_URL,
	headers: { 'Content-Type': 'application/json' },
	timeout: 10000,
});

// Attach JWT from localStorage (client-side) to requests
api.interceptors.request.use(
	(config) => {
		if (typeof window !== 'undefined') {
			const token = localStorage.getItem('tritorc_token');
			if (token) {
				config.headers = config.headers || {};
				config.headers.Authorization = `Bearer ${token}`;
			}
		}
		return config;
	},
	(error) => Promise.reject(error)
);

// An expired or invalid token (the backend answers 401 or 469): drop it and tell the
// admin page to show the login again.
api.interceptors.response.use(
	(response) => response,
	(error) => {
		const status = error.response && error.response.status;
		if ((status === 401 || status === 469) && typeof window !== 'undefined' && localStorage.getItem('tritorc_token')) {
			localStorage.removeItem('tritorc_token');
			window.dispatchEvent(new Event('tritorc-auth-expired'));
		}
		return Promise.reject(error);
	}
);

// Appends the "Lead Source" block (page path + full URL) to a lead's message
// so the admin panel shows where it came from. No-op server-side, or when the
// form already added its own block (ContactForm, CategoryHtwPage).
function withLeadSource(message) {
	if (typeof window === 'undefined' || /Lead Source:/i.test(message || '')) return message;
	const lines = [
		'',
		'Lead Source:',
		`Page: ${window.location.pathname}`,
		`URL: ${window.location.href}`,
		document.referrer ? `Referrer: ${document.referrer}` : null,
	].filter((l) => l !== null);
	return `${message || ''}\n${lines.join('\n')}`;
}

export async function sendContact(formData) {
	const endpoint = '/api/ppc';
	const resolved = resolvePhone(formData.phone);
	const payload = {
		...getTracking(),
		...getLocationFields(),
		...getVisitorFields(),
		...formData,
		phone: resolved.phone,
		country_code: formData.country_code || resolved.country_code,
		country_name: formData.country_name || resolved.country_name,
		message: withLeadSource(formData.message),
	};
	const res = await api.post(endpoint, payload);
	return res.data;
}

export function setAuthToken(token) {
	if (typeof window === 'undefined') return;
	if (token) {
		localStorage.setItem('tritorc_token', token);
	} else {
		localStorage.removeItem('tritorc_token');
	}
}

// Drops empty values so they do not end up in the query string.
function cleanParams(params) {
	const out = {};
	Object.entries(params || {}).forEach(([k, v]) => {
		if (v !== undefined && v !== null && v !== '') out[k] = v;
	});
	return out;
}

// Fetch PPC submissions. `params` can hold page, limit, q, status, country, campaign, page_name,
// from, to, replied, sort, order (all optional); the backend validates every value.
export async function fetchPPC(params = {}, options = {}) {
	const res = await api.get('/api/ppc', { params: cleanParams(params), signal: options.signal });
	return res.data; // { data, pagination }
}

// The website's own enquiry forms and the chat's leads: contact form / call-back requests and product enquiries.
export async function fetchEnquiries(kind, params = {}, options = {}) {
	const res = await api.get(kind === 'product' ? '/api/product' : '/api/contact', { params: { limit: 100, ...params }, signal: options.signal });
	return res.data; // { data, pagination }
}

// Totals, daily series, top campaigns / countries / pages and response times for a date range.
export async function fetchPPCStats(params = {}, options = {}) {
	const res = await api.get('/api/ppc/stats', { params: cleanParams(params), signal: options.signal });
	return res.data;
}

// Values for the filter dropdowns: { countries, campaigns, pages } as [{ value, count }].
export async function fetchPPCFacets() {
	const res = await api.get('/api/ppc/facets');
	return res.data;
}

// Leads that have a browser location, for the map: { points, scanned, withLocation, truncated }.
// Takes the same filters as fetchPPC (paging and sorting are ignored).
export async function fetchPPCMap(params = {}, options = {}) {
	const res = await api.get('/api/ppc/map', { params: cleanParams(params), signal: options.signal });
	return res.data;
}

// Consented visitors (exact points and per-country counts) for the dashboard map.
export async function fetchVisitMap(params = {}, options = {}) {
	const res = await api.get('/api/visit/map', { params: cleanParams(params), signal: options.signal });
	return res.data;
}

// Downloads the leads matching the filters as a CSV file (admin and editor roles only).
export async function downloadPPCExport(params = {}) {
	const res = await api.get('/api/ppc/export', { params: cleanParams(params), responseType: 'blob', timeout: 60000 });
	const match = /filename="?([^";]+)"?/.exec(res.headers['content-disposition'] || '');
	const url = window.URL.createObjectURL(res.data);
	const link = document.createElement('a');
	link.href = url;
	link.download = match ? match[1] : 'ppc-leads.csv';
	document.body.appendChild(link);
	link.click();
	link.remove();
	window.URL.revokeObjectURL(url);
}


// Update PPC status by id
export async function updatePPCStatus(id, status) {
	const res = await api.patch(`/api/ppc/${id}/status`, { status });
	return res.data;
}

// Send one of the canned replies (generic, job_seeker, supplier, regret, will_help) to a lead.
// Pass force=true to send again after the backend answered 409 (already sent).
// The lead's message in English, translated by Google when asked: { translated, detected_language, already_english, truncated }.
export async function translateLead(id) {
	const res = await api.post(`/api/ppc/${id}/translate`, {}, { timeout: 15000 });
	return res.data;
}

export async function sendPPCReply(id, template, force = false) {
	const res = await api.post(`/api/ppc/${id}/reply`, { template, force });
	return res.data;
}

// Reply templates: the wording of the mails sent from the lead drawer. Editing is admin / superadmin only.
export async function fetchTemplates() {
	const res = await api.get('/api/ppc/templates');
	return res.data; // { from, placeholders, editable, data: [{ template, label, description, subject, body, is_custom, ... }] }
}

export async function saveTemplate(template, { subject, body }) {
	const res = await api.put(`/api/ppc/templates/${template}`, { subject, body });
	return res.data;
}

export async function resetTemplate(template) {
	const res = await api.delete(`/api/ppc/templates/${template}`);
	return res.data;
}

// The mail as it would be sent: { from, to, sample, subject, text, html }. Pass subject / body to preview unsaved
// text, and leadId to use a real lead instead of the sample one.
export async function previewTemplate(template, { subject, body, leadId } = {}, options = {}) {
	const payload = { template };
	if (subject !== undefined) payload.subject = subject;
	if (body !== undefined) payload.body = body;
	if (leadId !== undefined) payload.lead_id = leadId;
	const res = await api.post('/api/ppc/templates/preview', payload, { signal: options.signal });
	return res.data;
}

// Questionnaire submissions from the website (/tools/hot-tap-questionnaire, /tools/pipe-freezing-questionnaire).
export async function fetchQuestionnaires(params = {}) {
	const res = await api.get('/api/questionnaire', { params: cleanParams(params) });
	return res.data;
}

export async function fetchQuestionnaire(id) {
	const res = await api.get(`/api/questionnaire/${id}`);
	return res.data;
}

export async function deleteQuestionnaire(id) {
	const res = await api.delete(`/api/questionnaire/${id}`);
	return res.data;
}

// Files need the login header, so they are fetched and then handed to the browser as a download.
export async function downloadQuestionnaireFile(id, file) {
	const res = await api.get(`/api/questionnaire/${id}/attachments/${file.id}`, { responseType: 'blob', timeout: 60000 });
	const url = URL.createObjectURL(res.data);
	const a = document.createElement('a');
	a.href = url;
	a.download = file.file_name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export default api;

