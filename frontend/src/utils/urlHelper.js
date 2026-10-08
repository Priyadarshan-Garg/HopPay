// Ensures service URLs have a valid protocol and full domain (handles Render internal hostnames)
export const normalizeUrl = (url, defaultUrl) => {
  if (!url || url === 'undefined' || url === 'null' || url === '') {
    return defaultUrl;
  }
    let trimmed = url.trim().replace(/\/+$/, ''); // trim whitespace and trailing slashes

  // strip existing protocol to inspect hostname
  let protocol = 'https://';
  if (trimmed.startsWith('http://')) {
    protocol = 'http://';
    trimmed = trimmed.substring(7);
  } else if (trimmed.startsWith('https://')) {
    protocol = 'https://';
    trimmed = trimmed.substring(8);
  }

  // local dev
  if (trimmed.startsWith('localhost') || trimmed.startsWith('127.0.0.1')) {
    return `http://${trimmed}`;
  }

  // Render internal service name (e.g. "hoppay-user-service" without domain)
  if (!trimmed.includes('.')) {
    return `https://${trimmed}.onrender.com`;
  }

  return `${protocol}${trimmed}`;
};

export const USER_SERVICE_URL = normalizeUrl(import.meta.env.VITE_USER_SERVICE_URL, 'http://localhost:8081');
export const BANK_SERVICE_URL = normalizeUrl(import.meta.env.VITE_BANK_SERVICE_URL, 'http://localhost:8085');
export const TRANSACTION_SERVICE_URL = normalizeUrl(import.meta.env.VITE_TRANSACTION_SERVICE_URL, 'http://localhost:8086');
