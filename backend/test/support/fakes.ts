import { randomUUID } from 'node:crypto';
import type { IdentityProvider, SignUpResult } from '../../src/identity/cognito-identity.js';
import { ConflictError } from '../../src/lib/errors.js';

/** In-memory identity provider for tests that exercise everything except Cognito itself. */
export class FakeIdentity implements IdentityProvider {
  readonly users = new Map<string, string>(); // email -> sub
  readonly deleted: string[] = [];

  async signUp(email: string): Promise<SignUpResult> {
    if (this.users.has(email)) {
      throw new ConflictError('An account with this email already exists', {
        email: 'An account with this email already exists',
      });
    }
    const sub = randomUUID();
    this.users.set(email, sub);
    return { userSub: sub, codeDeliveryDestination: 'u***@e***' };
  }

  async deleteUser(userSub: string): Promise<void> {
    this.deleted.push(userSub);
    for (const [email, sub] of this.users) if (sub === userSub) this.users.delete(email);
  }
}

export const VALID_REGISTRATION = {
  email: 'Ada.Lovelace@Example.com',
  password: 'Str0ng!Passw0rd',
  firstName: 'Ada',
  lastName: 'Lovelace',
  phone: '+358401234567',
};
