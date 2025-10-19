declare module 'imap' {
  interface ImapOptions {
    user: string;
    password: string;
    host: string;
    port: number;
    tls?: boolean;
    tlsOptions?: any;
  }

  interface Box {
    name: string;
    readOnly: boolean;
    new: number;
    uidnext: number;
    uidvalidity: number;
    unseen: number;
    flags: string[];
    persistentUIDs: boolean;
    messages: {
      total: number;
      new: number;
      unseen: number;
    };
  }

  interface MessageInfo {
    date: Date;
    flags: string[];
    uid: number;
    size: number;
  }

  interface FetchOptions {
    bodies?: string;
    struct?: boolean;
    markSeen?: boolean;
  }

  interface ImapConnection {
    connect(): void;
    end(): void;
    openBox(mailboxName: string, openReadOnly: boolean, callback: (err: Error, box: Box) => void): void;
    search(criteria: any[], callback: (err: Error, results: number[]) => void): void;
    fetch(results: number[], options: FetchOptions): any;
    idle(): void;
    on(event: string, callback: (...args: any[]) => void): void;
    once(event: string, callback: (...args: any[]) => void): void;
  }

  class Imap {
    constructor(options: ImapOptions);
    connect(): void;
    end(): void;
    openBox(mailboxName: string, openReadOnly: boolean, callback: (err: Error, box: Box) => void): void;
    search(criteria: any[], callback: (err: Error, results: number[]) => void): void;
    fetch(results: number[], options: FetchOptions): any;
    idle(): void;
    on(event: string, callback: (...args: any[]) => void): void;
    once(event: string, callback: (...args: any[]) => void): void;
  }

  export = Imap;
}
