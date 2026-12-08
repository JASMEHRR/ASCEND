/**
 * Home Jarvis (the laptop) through Firestore. The page only ever:
 *  - reads users/{uid}/homeState/now, written by /api/home on the server from what the laptop reports;
 *  - adds a command to users/{uid}/homeCmds (ask a question, or switch a mic);
 *  - stamps users/{uid}/homeLink/presence while it is open, so the laptop syncs every second.
 * firestore.rules allow exactly these shapes and nothing else.
 */
import { addDoc, collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';

export interface HomeMic { name: string; on: boolean; level: number }
export interface HomeState {
  state: string;
  text: string;
  cctv: boolean;
  lightFx?: boolean;
  phoneLink?: string;
  cams?: 'both' | 'eyetoy' | 'laptop';
  caption: string;
  mics: HomeMic[];
  feed: string;
  updatedAt: number;
}

export const ASK_MAX = 200;

export function subscribeHome(uid: string, onData: (s: HomeState | null) => void, onError: (m: string) => void) {
  return onSnapshot(
    doc(db, 'users', uid, 'homeState', 'now'),
    (snap) => onData(snap.exists() ? (snap.data() as HomeState) : null),
    (err) => onError(err.code === 'permission-denied' ? "You don't have access to Jarvis." : err.message),
  );
}

export async function ask(uid: string, text: string) {
  const t = text.trim().slice(0, ASK_MAX);
  if (!t) return;
  await addDoc(collection(db, 'users', uid, 'homeCmds'), { kind: 'ask', text: t, at: Date.now() });
}

export async function setMic(uid: string, name: string, on: boolean) {
  await addDoc(collection(db, 'users', uid, 'homeCmds'), { kind: 'mic', name: name.slice(0, 60), on, at: Date.now() });
}

/** "The page is open for the next 45 s." Called every 20 s while the page is visible. */
export async function markPresent(uid: string) {
  await setDoc(doc(db, 'users', uid, 'homeLink', 'presence'), { until: Date.now() + 45_000 });
}
