import crypto from 'node:crypto';

export const SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  keylen: 64
} as const;

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(
      password,
      salt,
      SCRYPT_PARAMS.keylen,
      { N: SCRYPT_PARAMS.N, r: SCRYPT_PARAMS.r, p: SCRYPT_PARAMS.p },
      (err, derived) => {
        if (err) return reject(err);
        const paramStr = `N=${SCRYPT_PARAMS.N},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p},keylen=${SCRYPT_PARAMS.keylen}`;
        resolve(`scrypt$${paramStr}$${salt}$${derived.toString('hex')}`);
      }
    );
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split('$');
    if (parts.length !== 4 || parts[0] !== 'scrypt') {
      return resolve(false);
    }
    const rawParams = parts[1].split(',');
    const params: Record<string, number> = {};
    for (const kv of rawParams) {
      const [k, v] = kv.split('=');
      if (!k || !v) return resolve(false);
      params[k] = Number(v);
    }
    const { N, r, p, keylen } = params;
    if (!N || !r || !p || !keylen) return resolve(false);

    const salt = parts[2];
    const expectedHex = parts[3];
    crypto.scrypt(password, salt, keylen, { N, r, p }, (err, derived) => {
      if (err) return reject(err);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (expectedBuf.length !== derived.length) {
        return resolve(false);
      }
      resolve(crypto.timingSafeEqual(expectedBuf, derived));
    });
  });
}
