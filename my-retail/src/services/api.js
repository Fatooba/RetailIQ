export const BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
export const API_BASE = BASE_URL;

const getToken = () => localStorage.getItem("jwt");

const handleResponse = async (res) => {
  if (res.status === 401) {
    // Token expired or invalid — clear and redirect to login
    localStorage.clear();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }
  return res;
};

export const apiFetch = async (path, options = {}) => {
  const token = getToken();
  const res = await fetch(`${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  return handleResponse(res);
};

export const apiUpload = async (file) => {
  const formData = new FormData();
  formData.append("file", file);

  const res = await apiFetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Upload failed");
  }

  return res.json();
};

export const apiGetDatasets = async () => {
  const res = await apiFetch("/api/datasets");
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load datasets");
  }
  return res.json();
};

export const apiGetIssues = async (datasetId) => {
  const res = await apiFetch(`/api/dataset/${datasetId}/issues`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load dataset issues");
  }
  return res.json();
};

export const apiClean = async (datasetId, options) => {
  const res = await apiFetch("/api/clean", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ datasetId, options }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Cleaning failed");
  }
  return res.json();
};

export const apiDeleteDataset = async (datasetId) => {
  const res = await apiFetch(`/api/dataset/${datasetId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to delete dataset");
  }
  return res.json();
};