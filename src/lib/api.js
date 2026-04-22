async function jsonRequest(url, { method = 'GET', body, signal } = {}) {
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.error;
    err.data = data;
    throw err;
  }
  return data;
}

export async function transcribeAudio(blob, filename) {
  const form = new FormData();
  form.append('audio', blob, filename);

  const res = await fetch('/api/transcribe', {
    method: 'POST',
    body: form,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {}
    throw new Error(message);
  }

  return res.json();
}

export async function fetchTTS(text, { voice = 'alloy', speed = 1.0 } = {}) {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice, speed }),
    credentials: 'include',
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {}
    throw new Error(message);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function playTTS(text, options = {}, { signal } = {}) {
  const url = await fetchTTS(text, options);
  const audio = new Audio(url);

  const finished = new Promise((resolve, reject) => {
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error('Audio playback error'));
    if (signal) {
      signal.addEventListener('abort', () => {
        audio.pause();
        resolve();
      }, { once: true });
    }
  });

  try {
    await audio.play();
    await finished;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function requestFeedback({ examId, taskType, task, question, transcript, fluency }) {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ examId, taskType, task, question, transcript, fluency }),
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {}
    throw new Error(message);
  }

  return res.json();
}

export const auth = {
  me: () => jsonRequest('/api/auth/me'),
  signup: (email, password) => jsonRequest('/api/auth/signup', { method: 'POST', body: { email, password } }),
  login: (email, password) => jsonRequest('/api/auth/login', { method: 'POST', body: { email, password } }),
  logout: () => jsonRequest('/api/auth/logout', { method: 'POST' }),
  resendVerification: () => jsonRequest('/api/auth/resend-verification', { method: 'POST' }),
};

export const usage = {
  status: () => jsonRequest('/api/usage/status'),
  startExam: (examId) => jsonRequest('/api/exam/start', { method: 'POST', body: { examId } }),
  refund: (examId, reason) => jsonRequest('/api/exam/refund', { method: 'POST', body: { examId, reason } }),
};

export const checkout = {
  packages: () => jsonRequest('/api/checkout/packages'),
  createSession: (packageId) => jsonRequest('/api/checkout/create-session', { method: 'POST', body: { packageId } }),
  stubComplete: (purchaseId) => jsonRequest('/api/checkout/stub-complete', { method: 'POST', body: { purchaseId } }),
  purchase: (id) => jsonRequest(`/api/checkout/purchase/${id}`),
  purchases: () => jsonRequest('/api/checkout/purchases'),
};

export const admin = {
  users: (q) => jsonRequest(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  user: (id) => jsonRequest(`/api/admin/users/${id}`),
  grantCredits: (id, delta, note, validDays) => jsonRequest(`/api/admin/users/${id}/credits`, { method: 'POST', body: { delta, note, validDays } }),
  resendVerify: (id) => jsonRequest(`/api/admin/users/${id}/resend-verification`, { method: 'POST' }),
  stats: () => jsonRequest('/api/admin/stats'),
};
