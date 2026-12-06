// Where the backend is. This is only the DEFAULT: it can be changed in the app
// (Server address on the sign-in screen) and the choice is remembered on the phone.
//
// Android emulator: the Mac is reachable as 10.0.2.2.
// Real phone: use the Mac's address on the same Wi-Fi, and start the backend on 0.0.0.0. To build it in:
//   change the text below, then build again.
export const apiBase = 'http://10.0.2.2:5078';
export const apiPrefix = '/api/v1';
