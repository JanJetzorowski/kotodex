import { useMemo } from 'preact/hooks';
import { Segmented, Toggle } from '../../components/ui';
import type { Kana } from '../../types';
import { examples, type KanaPoolConfig, type ScriptChoice } from './pool';

/** Schrift + Extras – the same choices in every kana mode. */
export function PoolFields(props: { all: Kana[]; value: KanaPoolConfig; onChange: (patch: Partial<KanaPoolConfig>) => void }) {
  const { all, value: c, onChange } = props;
  const ex = useMemo(() => ({
    hira: examples(all, 'hira', (k) => k.group === 'basic', 1),
    kata: examples(all, 'kata', (k) => k.group === 'basic', 1),
    dakuten: examples(all, c.script, (k) => (k.group === 'dakuten' || k.group === 'handakuten') && k.romaji[0].endsWith('a'), 5),
    yoon: examples(all, c.script, (k) => k.group === 'yoon' && k.romaji[0].endsWith('a'), 3),
  }), [all, c.script]);

  return (
    <>
      <Segmented<ScriptChoice>
        label="Schrift"
        options={[
          { value: 'hira', label: <><span class="jp seg-kana">{ex.hira}</span>Hiragana</> },
          { value: 'kata', label: <><span class="jp seg-kana">{ex.kata}</span>Katakana</> },
          { value: 'mixed', label: <><span class="jp seg-kana">{ex.hira}{ex.kata}</span>Gemischt</> },
        ]}
        value={c.script}
        onChange={(script) => onChange({ script })}
      />
      <div class="field">
        <div class="field-label">Extras</div>
        <Toggle label="Dakuten" hint={<span class="jp">{ex.dakuten}</span>} checked={c.dakuten} onChange={(dakuten) => onChange({ dakuten })} />
        <Toggle label="Yōon" hint={<span class="jp">{ex.yoon}</span>} checked={c.yoon} onChange={(yoon) => onChange({ yoon })} />
      </div>
    </>
  );
}

export function RetypeField(props: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div class="field">
      <div class="field-label">Bei Fehlern</div>
      <Toggle
        label="Fehler nachtippen"
        hint={props.checked ? 'Richtige Lesung selbst tippen, dann geht es weiter' : 'Lösung kurz zeigen, dann direkt weiter'}
        checked={props.checked}
        onChange={props.onChange}
      />
    </div>
  );
}
