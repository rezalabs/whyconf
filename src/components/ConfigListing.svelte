<script lang="ts">
  import {
    buildConfiguration,
    FILE_NAMES,
    formatSettingValue,
    type ConfigFormat,
  } from '../lib/model/configText';
  import { compareWithCurrent, parseCurrentConfig } from '../lib/model/currentConfig';
  import { settingDocUrl, SOURCES } from '../lib/model/sources';
  import type { PgVersion, SettingKey, TuningResult } from '../lib/model/types';
  import ApplySteps from './ApplySteps.svelte';
  import ComparePanel from './ComparePanel.svelte';
  import CopyButton from './CopyButton.svelte';

  let { result, onversion }: { result: TuningResult; onversion: (version: PgVersion) => void } =
    $props();

  let format = $state<ConfigFormat>('conf');
  let view = $state<'reasons' | 'plain'>('reasons');
  let includeWarnings = $state(true);
  let comparing = $state(false);
  let currentText = $state('');
  let onlyChanges = $state(false);

  const current = $derived(parseCurrentConfig(currentText));
  const comparison = $derived(compareWithCurrent(result, current));
  const matched = $derived(
    [...comparison.values()].filter((item) => item.status !== 'unknown').length,
  );
  const changed = $derived(
    [...comparison.values()].filter((item) => item.status === 'changed').length,
  );
  const active = $derived(comparing && matched > 0);
  const only = $derived.by<ReadonlySet<SettingKey> | undefined>(() =>
    active && onlyChanges
      ? new Set(
          [...comparison]
            .filter(([, item]) => item.status !== 'same')
            .map(([settingKey]) => settingKey),
        )
      : undefined,
  );
  const build = $derived(buildConfiguration(result, { format, includeWarnings, only }));

  const tabs: { id: ConfigFormat; label: string }[] = [
    { id: 'conf', label: 'postgresql.conf' },
    { id: 'alter', label: 'ALTER SYSTEM' },
    { id: 'docker', label: 'Docker Compose' },
  ];
  const tabButtons: (HTMLButtonElement | undefined)[] = $state([]);

  function onTabKeydown(event: KeyboardEvent) {
    const index = tabs.findIndex((tab) => tab.id === format);
    const target = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    const next = target === undefined ? undefined : tabs[target];
    if (target === undefined || !next) return;
    event.preventDefault();
    format = next.id;
    tabButtons[target]?.focus();
  }

  function download() {
    const url = URL.createObjectURL(new Blob([build.text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = FILE_NAMES[format];
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<section aria-labelledby="config-title">
  <div class="head">
    <h2 id="config-title">Your configuration</h2>
    <button
      type="button"
      class="button no-print"
      aria-expanded={comparing}
      onclick={() => (comparing = !comparing)}
    >
      {comparing ? 'Stop comparing' : 'Compare with my server'}
    </button>
  </div>

  {#if comparing}
    <ComparePanel {result} {current} {matched} {changed} {onversion} bind:text={currentText} />
  {/if}

  <div class="bar no-print">
    <div class="tabs" role="tablist" aria-label="Configuration format">
      {#each tabs as tab, index (tab.id)}
        <button
          type="button"
          role="tab"
          id="config-tab-{tab.id}"
          aria-selected={format === tab.id}
          aria-controls="config-panel"
          tabindex={format === tab.id ? 0 : -1}
          class="tab"
          onclick={() => (format = tab.id)}
          onkeydown={onTabKeydown}
          bind:this={tabButtons[index]}
        >
          {tab.label}
        </button>
      {/each}
    </div>
    <div class="bar__actions">
      <button type="button" class="button" onclick={download}>Download</button>
      <CopyButton text={build.text} label="Copy configuration" variant="primary" />
    </div>
  </div>

  <div id="config-panel" role="tabpanel" aria-labelledby="config-tab-{format}">
    {#if build.rows.length === 0}
      <p class="nothing">Your server already has every one of these values.</p>
    {:else if view === 'reasons'}
      <ol class="listing" role="list">
        {#each build.rows as { setting, code } (setting.key)}
          {@const compared = active ? comparison.get(setting.key) : undefined}
          <li class="row" class:row--same={compared?.status === 'same'}>
            <div class="row__line">
              <code>{code}</code>
              {#if setting.restart && format !== 'docker'}
                <p class="row__restart">Needs a restart</p>
              {/if}
              {#if compared?.status === 'changed'}
                <p class="row__current">
                  Yours: <code>{compared.current}</code>
                </p>
              {:else if compared?.status === 'same'}
                <p class="row__current">Already {formatSettingValue(setting)} on your server</p>
              {:else if compared}
                <p class="row__current">Not in what you pasted</p>
              {/if}
            </div>
            <div class="row__why">
              <p>{setting.rationale}</p>
              <details>
                <summary>Sources</summary>
                <ul role="list">
                  <li>
                    <a
                      href={settingDocUrl(setting.key, result.input.version)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {setting.key} in the PostgreSQL {result.input.version} manual
                    </a>
                  </li>
                  {#each setting.sources as sourceId (sourceId)}
                    <li>
                      <a href={SOURCES[sourceId].url} target="_blank" rel="noopener noreferrer">
                        {SOURCES[sourceId].title}
                      </a>
                    </li>
                  {/each}
                </ul>
              </details>
            </div>
          </li>
        {/each}
      </ol>
    {:else}
      <!-- Scrollable region: focusable so keyboard users can scroll it. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre class="plain" tabindex="0" role="region" aria-label="Generated file">{build.text}</pre>
    {/if}
  </div>

  <div class="options no-print">
    <label class="check">
      <input
        type="checkbox"
        checked={view === 'plain'}
        onchange={(event) => (view = event.currentTarget.checked ? 'plain' : 'reasons')}
      />
      <span>Show the plain file</span>
    </label>
    {#if result.warnings.length > 0}
      <label class="check">
        <input type="checkbox" bind:checked={includeWarnings} />
        <span>Include warnings as comments</span>
      </label>
    {/if}
    {#if active}
      <label class="check">
        <input type="checkbox" bind:checked={onlyChanges} />
        <span>Leave out settings I already have</span>
      </label>
    {/if}
  </div>
</section>

{#if build.rows.length > 0}
  <ApplySteps {format} rows={build.rows} input={result.input} />
{/if}

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-block-end: var(--space-4);
  }

  .bar {
    position: sticky;
    inset-block-start: 0;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-2) var(--space-3) var(--space-2) 0;
    border: 1px solid var(--color-rule);
    background: var(--color-paper);
  }

  .tabs {
    display: flex;
    margin-block: calc(var(--space-2) * -1);
  }

  .tab {
    min-block-size: 3.5rem;
    padding-inline: var(--space-4);
    border: 0;
    border-block-end: 3px solid transparent;
    background: none;
    color: var(--color-ink-soft);
    white-space: nowrap;
  }

  .tab:hover {
    color: var(--color-ink);
  }

  .tab[aria-selected='true'] {
    border-block-end-color: var(--color-ink);
    color: var(--color-ink);
    font-weight: 600;
  }

  .tab:focus-visible {
    outline-offset: -4px;
  }

  .bar__actions {
    display: flex;
    gap: var(--space-2);
  }

  .listing {
    border: 1px solid var(--color-rule);
    border-block-start: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    gap: var(--space-2) var(--space-8);
    padding: var(--space-4);
  }

  .row:nth-child(odd) {
    background: var(--color-band);
  }

  .row__line > code {
    display: block;
    padding-inline-start: 2ch;
    text-indent: -2ch;
    font-size: var(--text-md);
    font-weight: 600;
    line-height: var(--leading-snug);
    overflow-wrap: anywhere;
  }

  .row--same .row__line > code {
    font-weight: 400;
  }

  .row__restart,
  .row__current {
    margin-block-start: var(--space-1);
    font-size: var(--text-xs);
    color: var(--color-warn);
  }

  .row__current {
    color: var(--color-ink-soft);
  }

  .row__why {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--color-accent);
  }

  .row__why > p {
    max-inline-size: 66ch;
  }

  .row__why details {
    margin-block-start: var(--space-1);
    font-size: var(--text-xs);
    color: var(--color-ink-soft);
  }

  .row__why summary {
    inline-size: fit-content;
    padding-block: 0.2rem;
  }

  .row__why ul {
    display: grid;
    gap: var(--space-1);
    padding-block: var(--space-1) 0;
    padding-inline-start: 1.1rem;
    list-style: none;
  }

  .plain,
  .nothing {
    padding: var(--space-4);
    border: 1px solid var(--color-rule);
    border-block-start: 0;
  }

  .plain {
    max-block-size: 40rem;
    overflow: auto;
    font-size: var(--text-sm);
    line-height: 1.6;
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-6);
    margin-block-start: var(--space-4);
    font-size: var(--text-sm);
  }

  @media (max-width: 46rem) {
    .bar {
      padding: 0;
    }

    .tabs {
      inline-size: 100%;
      margin: 0;
      overflow-x: auto;
      border-block-end: 1px solid var(--color-rule);
    }

    .tab {
      flex: 1;
      min-block-size: 2.75rem;
      padding-inline: var(--space-2);
      font-size: var(--text-xs);
    }

    .bar__actions {
      inline-size: 100%;
      padding: 0 var(--space-2) var(--space-2);
    }

    .bar__actions :global(.button) {
      flex: 1;
    }

    .row {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media print {
    .row {
      break-inside: avoid;
    }
  }
</style>
