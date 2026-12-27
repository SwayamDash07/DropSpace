export type Identity = { id: string; email: string; name: string };
export type Entry = { name: string; size: number };
export type Transfer = Entry & {
  id: string;
  downloads: number;
  expires: string;
  invite?: string | null;
  files?: Entry[];
  cap?: number;
};
export type Stored = Transfer & { owner: string; secret?: string | null };
export type Drop = Transfer & { locked: boolean };
export type Past = Entry & {
  id: string;
  owner?: string;
  downloads: number;
  received: boolean;
  reason: string;
  ended: string;
};
export type Archive = { items: Past[]; more: boolean };
export type Database = {
  users: (Identity & {
    password: string;
    verified?: boolean;
    session?: string | null;
    until?: number;
    ticket?: string;
    expiry?: number;
  })[];
  drops: Stored[];
  history?: Past[];
};
export type Screen = Partial<Identity> & {
  page?: string;
  local?: boolean;
  note?: string;
  access?: string;
  refresh?: string | null;
  link?: string | null;
  receive?: boolean;
  drops?: Drop[];
};
export type Props = {
  user: Screen;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  home: () => Promise<Screen>;
  fail: (message: string) => void;
};
export type Receipt = {
  ready?: boolean;
  sent?: boolean;
  locked?: boolean;
  drop?: Drop;
  unavailable?: string;
};
