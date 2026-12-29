<script lang="ts">
  import { currentSettingsQuery, type CurrentConfig } from '../lib/model/currentConfig';
  import type { PgVersion, TuningResult } from '../lib/model/types';
  import { PG_VERSIONS } from '../lib/model/types';
  import { safetyFindings } from '../lib/model/currentConfig';
  import CodeBlock from './CodeBlock.svelte';

  let {
    result,
    current,
    matched,
    changed,
    text = $bindable(),
    onversion,
  }: {
    result: TuningResult;
    current: CurrentConfig;
    /** Generated settings that were found in the pasted text. */
    matched: number;
    changed: number;
    text: string;
    onversion: (version: PgVersion) => void;
  } = $props();

  const findings = $derived(safetyFindings(current));
  const detected = $derived(PG_VERSIONS.find((version) => version === current.version));
</script>

<div class="compare">
  <div class="compare__cols">
    <div class="compare__step">
      <h3>Run this in psql</h3>
      <CodeBlock code={currentSettingsQuery(result)} label="Query for your current settings" />
    </div>
    <div class="compare__step">
      <label for="current-config">Paste the output, or your postgresql.conf</label>
      <textarea
        id="current-config"
        class="control"
        rows="6"
        spellcheck="false"
        autocomplete="off"
        placeholder="shared_buffers = 128MB"
        bind:value={text}></textarea>
      <p class="compare__hint">It stays in this tab. It is not sent anywhere or put in the link.</p>
    </div>
  </div>

  <div role="status">
    {#if text.trim() !== ''}
      {#if matched === 0}
        <p class="compare__result compare__result--bad">
          No matching settings found. Paste lines such as <code>shared_buffers = 128MB</code>.
        </p>
      {:else}
        <p class="compare__result">
          {changed} of {matched} settings would change. Your values are shown beside each line below.
        </p>
      {/if}
      {#if detected && detected !== result.input.version}
        <p class="compare__result">
          Your server runs PostgreSQL {detected}, but this configuration is for {result.input
            .version}.
          <button type="button" class="button button--text" onclick={() => onversion(detected)}>
            Switch to {detected}
          </button>
        </p>
      {/if}
      {#each findings as finding (finding.name)}
        <p class="compare__result compare__result--bad">
          <code>{finding.name}</code> is off on your server. {finding.risk} Turn it back on.
        </p>
      {/each}
    {/if}
  </div>
</div>

<style>
  .compare {
    padding: var(--space-5);
    border: 1px solid var(--color-rule);
    border-block-end: 0;
  }

  .compare__cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-5) var(--space-8);
  }

  .compare__step {
    min-inline-size: 0;
  }

  .compare h3,
  .compare label {
    display: block;
    margin-block-end: var(--space-2);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: var(--leading-snug);
  }

  textarea {
    resize: vertical;
    font-family: var(--font-mono);
    font-size: var(--text-xs);
  }

  .compare__hint {
    margin-block-start: var(--space-1);
    font-size: var(--text-xs);
    color: var(--color-ink-soft);
  }

  .compare__result {
    margin-block-start: var(--space-3);
    font-weight: 500;
  }

  .compare__result--bad {
    color: var(--color-danger);
  }

  @media (max-width: 58rem) {
    .compare__cols {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
