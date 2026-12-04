// Web Speech API (ja-JP). Audio buttons are only shown if a Japanese voice exists.
function voicesNow(): SpeechSynthesisVoice[] {
  return typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
}

/** Voices load asynchronously in some browsers – wait briefly for them. */
export function getJapaneseVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve([]);
  const pick = () => voicesNow().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja'));
  const found = pick();
  if (found.length || voicesNow().length) return Promise.resolve(found);
  return new Promise((resolve) => {
    const done = () => {
      speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(pick());
    };
    speechSynthesis.addEventListener('voiceschanged', done);
    setTimeout(done, timeoutMs);
  });
}

export async function speak(text: string): Promise<void> {
  const [voice] = await getJapaneseVoices();
  if (!voice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

/** iOS only speaks after a user gesture: call this synchronously inside the "Start" tap (says nothing). */
export function unlockSpeech(): void {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.speak(new SpeechSynthesisUtterance(''));
}
