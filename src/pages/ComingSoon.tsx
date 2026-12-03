import { PageHeader } from '../components/ui';

export function ComingSoon(props: { title: string; items: string[]; note?: string }) {
  return (
    <>
      <PageHeader title={props.title} subtitle="Kommt in einer der nächsten Versionen." />
      <div class="card">
        <ul class="plain-list">
          {props.items.map((i) => <li key={i}>{i}</li>)}
        </ul>
      </div>
      {props.note && <p class="muted small pad-top">{props.note}</p>}
    </>
  );
}
