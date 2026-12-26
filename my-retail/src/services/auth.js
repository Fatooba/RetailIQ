import { auth } from '../firebase';
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export async function finishSignIn(user) {
  let response;
  try {
    response = await fetch(`${API_BASE}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: await user.getIdToken() }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error('Cannot reach the RetailIQ server. Start the backend on port 5000 and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.jwt || !data.user) {
    throw new Error(data.error || 'The server could not complete sign-in. Please try again.');
  }
  localStorage.setItem('jwt', data.jwt);
  localStorage.setItem('user', JSON.stringify(data.user));
  return data;
}

export function signInError(error) {
  const messages = {
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/user-not-found': 'The email or password is incorrect.',
    'auth/wrong-password': 'The email or password is incorrect.',
    'auth/popup-blocked': 'Your browser blocked Google sign-in. Allow popups for this site and try again.',
    'auth/popup-closed-by-user': 'Google sign-in was cancelled. You can try again.',
    'auth/cancelled-popup-request': 'Another sign-in window is already open.',
    'auth/network-request-failed': 'Check your internet connection and try again.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment before trying again.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled. Please use Google sign-in.',
    'auth/unauthorized-domain': 'This website is not authorized for sign-in. Add its hostname in Firebase Authentication settings.',
  };
  return messages[error.code] || error.message || 'Unable to sign in. Please try again.';
}

// The Firebase user is exchanged for a verified RetailIQ session before navigation.
export { auth };
