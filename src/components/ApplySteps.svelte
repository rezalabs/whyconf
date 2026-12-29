<script lang="ts">
  import { applySteps } from '../lib/model/applySteps';
  import type { ConfigFormat, ConfigRow } from '../lib/model/configText';
  import type { TuningInput } from '../lib/model/types';
  import CodeBlock from './CodeBlock.svelte';

  let {
    format,
    rows,
    input,
  }: { format: ConfigFormat; rows: readonly ConfigRow[]; input: TuningInput } = $props();

  const guide = $derived(applySteps(format, rows, input));
</script>

<section aria-labelledby="apply-title">
  <h2 id="apply-title">Apply it</h2>
  <p class="lead">
    Try it on a staging server first. With a standby, raise <code>max_connections</code> and
    <code>max_worker_processes</code> there before the primary. Managed services such as RDS or Cloud
    SQL set these values in their own console instead.
  </p>
  <ol>
    {#each guide.steps as step (step.title)}
      <li>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        {#if step.code}<CodeBlock code={step.code} label={step.title} />{/if}
      </li>
    {/each}
  </ol>
  <details>
    <summary>{guide.undo.title}</summary>
    <p>{guide.undo.text}</p>
    {#if guide.undo.code}<CodeBlock code={guide.undo.code} label="Undo statements" />{/if}
  </details>
</section>

<style>
  .lead {
    margin-block: var(--space-3) var(--space-5);
    max-inline-size: 76ch;
    color: var(--color-ink-soft);
  }

  ol {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
    padding-inline-start: 1.75rem;
  }

  ol > li {
    padding-inline-start: var(--space-1);
  }

  ol > li::marker {
    font-weight: 700;
  }

  h3 {
    line-height: var(--leading-body);
  }

  li p,
  details p {
    margin-block-end: var(--space-2);
    max-inline-size: 76ch;
    color: var(--color-ink-soft);
  }

  li > :global(.block),
  details > :global(.block) {
    max-inline-size: 52rem;
  }

  details {
    margin-block-start: var(--space-5);
    padding-block-start: var(--space-4);
    border-block-start: 1px solid var(--color-rule);
  }

  summary {
    inline-size: fit-content;
    margin-block-end: var(--space-2);
    font-weight: 600;
  }
</style>
