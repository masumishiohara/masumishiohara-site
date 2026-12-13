// 試作用。公開鍵の信頼範囲はこのブラウザーに限られる。
type Device = { id: ArrayBuffer; key: ArrayBuffer };
const bytes = (text: string) => new TextEncoder().encode(text);
const random = () => crypto.getRandomValues(new Uint8Array(32));
const hash = (bytes: BufferSource) => crypto.subtle.digest("SHA-256", bytes);

export async function registerDevice(): Promise<Device> {
  const result = await navigator.credentials.create({ publicKey: {
    rp: { name: "画像管理室・試作専用" },
    user: { id: random(), name: "画像管理室のリハーサル", displayName: "試作用の端末認証" },
    challenge: random(), pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
    timeout: 60000,
  } }) as PublicKeyCredential;
  const response = result.response as AuthenticatorAttestationResponse;
  const key = response.getPublicKey();
  if (!key || response.getPublicKeyAlgorithm() !== -7) throw Error();
  return { id: result.rawId, key };
}

// WebAuthn の ES256 署名を DER から Web Crypto の固定長 r || s に変換する。
function signature(buffer: ArrayBuffer) {
  const der = new Uint8Array(buffer);
  if (der[0] !== 48 || der[1] !== der.length - 2) throw Error();
  const raw = new Uint8Array(64);
  let i = 2;
  for (const end of [32, 64]) {
    if (der[i++] !== 2) throw Error();
    const n = der[i++];
    const value = der.slice(i, i + n);
    if (!n || n > 33 || value.length !== n || value[0] >= 128 ||
        (n > 1 && value[0] === 0 && value[1] < 128)) throw Error();
    raw.set(value.slice(-32), end - Math.min(n, 32));
    i += n;
  }
  if (i !== der.length) throw Error();
  return raw;
}

export async function authenticate(device: Device, signal: AbortSignal) {
  const challenge = random();
  const result = await navigator.credentials.get({ signal, publicKey: {
    challenge, timeout: 60000, userVerification: "required",
    allowCredentials: [{ id: device.id, type: "public-key" }],
  } }) as PublicKeyCredential;
  const response = result.response as AuthenticatorAssertionResponse;
  const client = JSON.parse(new TextDecoder().decode(response.clientDataJSON));
  const expected = btoa(String.fromCharCode(...challenge)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  const auth = new Uint8Array(response.authenticatorData);
  const rp = new Uint8Array(await hash(bytes(location.hostname)));
  if (client.type !== "webauthn.get" || client.origin !== location.origin || client.crossOrigin ||
      client.challenge !== expected || auth.length < 37 || (auth[32] & 5) !== 5 ||
      !rp.every((n, i) => n === auth[i])) throw Error();
  const signed = new Uint8Array(auth.length + 32);
  signed.set(auth);
  signed.set(new Uint8Array(await hash(response.clientDataJSON)), auth.length);
  const key = await crypto.subtle.importKey("spki", device.key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature(response.signature), signed)) throw Error();
}
