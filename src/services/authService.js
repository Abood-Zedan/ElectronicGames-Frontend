import { apiClient } from '../api/apiClient.js';
import { readToken } from '../utils/auth.js';
import { ApiError } from '../api/ApiError.js';

export function createAuthService(client = apiClient) {
  return {
    async login({ identifier, password }, { signal } = {}) {
      const { data } = await client.post('api/identity/Account/Login', { emailOrPhoneNumber: identifier.trim(), password }, { signal });
      return readToken(data?.token);
    },
    async register({ fullName, phoneNumber, email, password }, { signal } = {}) {
      const { data } = await client.post('api/identity/Account/Register', { fullName: fullName.trim(), phoneNumber: phoneNumber.trim(), email: email.trim() || null, password }, { signal });
      if (typeof data !== 'string' || !data.trim()) throw new ApiError('Registration returned an unexpected response.', { kind: 'protocol', outcomeUnknown: true });
      return data;
    },
    async forgotPassword(email, { signal } = {}) {
      return (await client.post('api/identity/Account/forgot-password', { email: email.trim() }, { signal })).data;
    },
    async resetPassword({ email, code, password }, { signal } = {}) {
      return (await client.patch('api/identity/Account/reset-password', { email: email.trim(), code: code.trim(), newPassword: password }, { signal })).data;
    },
  };
}
export const authService = createAuthService();
