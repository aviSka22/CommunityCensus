/** The server answered with an error. `code` is what the app acts on and words it from. */
export class ServerError extends Error {
  readonly status: number;
  readonly code: string;
  /** For a code that this version of the app does not know. */
  readonly fallback: { readonly kn: string; readonly en: string };
  readonly requestId: string | undefined;
  readonly retryAfterSeconds: number | undefined;
  readonly params: Readonly<Record<string, number>>;

  constructor(status: number, said: Said) {
    super(`The server answered ${status} ${said.code}`);
    this.name = 'ServerError';
    this.status = status;
    this.code = said.code;
    this.fallback = said.message;
    this.requestId = said.request_id;
    this.retryAfterSeconds = said.retry_after_seconds ?? undefined;
    this.params = said.params ?? {};
  }
}

/**
 * No answer that can be read. Whether the server did what was asked is not known. `stopped`: the
 * phone itself ended the request before its time.
 */
export class NoAnswer extends Error {
  readonly reason: 'out_of_reach' | 'too_slow' | 'unreadable' | 'stopped';

  constructor(reason: NoAnswer['reason']) {
    super(`No answer: ${reason}`);
    this.name = 'NoAnswer';
    this.reason = reason;
  }
}

/** Nothing was asked: the phone holds no sign-in of the member in whose name it was to be. */
export class NoSignIn extends Error {
  constructor() {
    super('This member is not signed in here');
    this.name = 'NoSignIn';
  }
}

interface Said {
  readonly code: string;
  readonly message: { readonly kn: string; readonly en: string };
  readonly request_id?: string;
  readonly retry_after_seconds?: number | null;
  readonly params?: Readonly<Record<string, number>> | null;
}

function isSaid(value: unknown): value is Said {
  if (typeof value !== 'object' || value === null) return false;
  const { code, message } = value as Partial<Said>;
  return (
    typeof code === 'string' && typeof message?.kn === 'string' && typeof message.en === 'string'
  );
}

/** An error in the contract's shape, and `NoAnswer` for anything else: it is not our server's. */
export function errorFrom(status: number, body: unknown): ServerError | NoAnswer {
  const said =
    typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined;
  return isSaid(said) ? new ServerError(status, said) : new NoAnswer('unreadable');
}
