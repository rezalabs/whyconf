<script lang="ts">
  import { onMount } from 'svelte';
  import ConfigListing from '../components/ConfigListing.svelte';
  import CopyButton from '../components/CopyButton.svelte';
  import Field from '../components/Field.svelte';
  import MemoryMap from '../components/MemoryMap.svelte';
  import SelectField from '../components/SelectField.svelte';
  import WarningList from '../components/WarningList.svelte';
  import { computeConfiguration } from '../lib/model/compute';
  import { formatDate, formatNumber } from '../lib/model/format';
  import {
    DB_SIZE_HINTS,
    DB_SIZE_LABELS,
    OS_LABELS,
    STORAGE_HINTS,
    STORAGE_LABELS,
    WORKLOAD_DESCRIPTIONS,
    WORKLOAD_LABELS,
  } from '../lib/model/labels';
  import { DB_SIZES, MEMORY_UNITS, OS_TYPES, STORAGE_TYPES, WORKLOADS } from '../lib/model/types';
  import type { PgVersion } from '../lib/model/types';
  import { PG_VERSIONS } from '../lib/model/types';
  import { VERSION_EOL, versionStatus, type VersionStatus } from '../lib/model/versions';
  import { pathFor, syncTuneUrl, tuneSearch } from '../lib/router';
  import {
    DEFAULT_FORM_VALUES,
    EXAMPLES,
    formValuesFromParams,
    formValuesToInput,
    formValuesToParams,
    parseMemoryEntry,
    suggestedConnectionsFor,
    validateForm,
    type FormValues,
  } from '../lib/urlState';

  const readUrl = (): FormValues =>
    formValuesFromParams(new URLSearchParams(window.location.search));

  let values = $state<FormValues>(readUrl());

  const errors = $derived(validateForm(values));
  const input = $derived(formValuesToInput(values));
  const result = $derived(input === null ? null : computeConfiguration(input));
  const suggested = $derived(suggestedConnectionsFor(values));

  const today = new Date();
  const version = $derived(Number(values.version) as PgVersion);
  const versionNotes: Record<VersionStatus, (end: string) => string> = {
    current: (end) => `Newest release, supported until ${end}.`,
    supported: (end) => `Supported until ${end}.`,
    'eol-soon': (end) => `Support ends on ${end}.`,
    eol: (end) => `No fixes since ${end}. Plan an upgrade.`,
  };
  const versionNote = $derived(
    versionNotes[versionStatus(version, today)](formatDate(VERSION_EOL[version])),
  );
  const versionSuffix: Record<VersionStatus, string> = {
    current: ' (newest)',
    supported: '',
    'eol-soon': ' (support ends soon)',
    eol: ' (unsupported)',
  };

  const versionOptions = PG_VERSIONS.map((item) => ({
    value: String(item),
    label: `${item}${versionSuffix[versionStatus(item, today)]}`,
  }));
  const workloadOptions = WORKLOADS.map((value) => ({ value, label: WORKLOAD_LABELS[value] }));
  const storageOptions = STORAGE_TYPES.map((value) => ({ value, label: STORAGE_LABELS[value] }));
  const dbSizeOptions = DB_SIZES.map((value) => ({ value, label: DB_SIZE_LABELS[value] }));
  const unitOptions = MEMORY_UNITS.map((value) => ({ value, label: value }));

  // Only offer the option where it changes the result.
  const extrasName = $derived(
    [
      version >= 15 && version < 19 ? 'LZ4' : null,
      version >= 18 && values.os === 'linux' ? 'io_uring' : null,
    ]
      .filter(Boolean)
      .join(' and '),
  );

  const extrasSettings = $derived(
    [
      extrasName.includes('LZ4') ? "'wal_compression'" : null,
      extrasName.includes('io_uring') ? "'io_method'" : null,
    ]
      .filter(Boolean)
      .join(', '),
  );

  const search = $derived(`?${formValuesToParams(values)}`);
  const shareUrl = $derived(`${window.location.origin}${pathFor('tune', search)}`);

  let liveMessage = $state('');

  $effect(() => {
    tuneSearch.set(search);
    const timer = setTimeout(syncTuneUrl, 350);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    const message = result ? `Configuration updated, ${result.settings.length} settings.` : '';
    const timer = setTimeout(() => (liveMessage = message), 700);
    return () => clearTimeout(timer);
  });

  onMount(() => {
    // Back and forward can land on an entry that describes another server.
    const onPopState = () => {
      if (window.location.search) values = readUrl();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  });

  function tidyMemory() {
    const entry = parseMemoryEntry(values.ram);
    if (entry) {
      values.ram = entry.ram;
      values.ramUnit = entry.ramUnit ?? values.ramUnit;
    }
  }

  const describe = (id: string, error?: string) => (error ? `${id}-error` : `${id}-hint`);
</script>

<div class="visually-hidden" role="status">{liveMessage}</div>

<div class="server">
  <div class="page">
    <h1>PostgreSQL settings, each with its reason</h1>
    <p class="server__lead">
      Describe your server. You get a starting configuration, a picture of where its memory goes,
      and the steps to apply it.
    </p>

    <form class="form" aria-label="Your server" onsubmit={(event) => event.preventDefault()}>
      <Field label="Memory" forId="ram" hint="In a container, its limit." error={errors.ram}>
        <div class="memory-entry">
          <input
            id="ram"
            class="control"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            bind:value={values.ram}
            onchange={tidyMemory}
            aria-invalid={errors.ram ? 'true' : undefined}
            aria-describedby={describe('ram', errors.ram)}
          />
          <SelectField
            id="ram-unit"
            bind:value={values.ramUnit}
            options={unitOptions}
            ariaLabel="Memory unit"
          />
        </div>
      </Field>

      <Field
        label="CPUs"
        forId="cpus"
        optional
        hint="Sets parallel queries and autovacuum workers."
        error={errors.cpus}
      >
        <input
          id="cpus"
          class="control"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          bind:value={values.cpus}
          aria-invalid={errors.cpus ? 'true' : undefined}
          aria-describedby={describe('cpus', errors.cpus)}
        />
      </Field>

      <Field
        label="Connections"
        forId="connections"
        optional
        hint="The most open at once. With a pooler, its pool size."
        error={errors.connections}
      >
        <input
          id="connections"
          class="control"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          placeholder={suggested > 0 ? `${formatNumber(suggested)} if empty` : ''}
          bind:value={values.connections}
          aria-invalid={errors.connections ? 'true' : undefined}
          aria-describedby={describe('connections', errors.connections)}
        />
      </Field>

      <Field label="PostgreSQL version" forId="version" hint={versionNote}>
        <SelectField
          id="version"
          bind:value={values.version}
          options={versionOptions}
          describedBy="version-hint"
        />
      </Field>

      <Field
        label="Used for"
        forId="workload"
        hint={WORKLOAD_DESCRIPTIONS[values.workload].summary}
      >
        <SelectField
          id="workload"
          bind:value={values.workload}
          options={workloadOptions}
          describedBy="workload-hint"
        />
      </Field>

      <Field label="Storage" forId="storage" hint={STORAGE_HINTS[values.storage]}>
        <SelectField
          id="storage"
          bind:value={values.storage}
          options={storageOptions}
          describedBy="storage-hint"
        />
      </Field>

      <Field label="Database size" forId="db-size" hint={DB_SIZE_HINTS[values.dbSize]}>
        <SelectField
          id="db-size"
          bind:value={values.dbSize}
          options={dbSizeOptions}
          describedBy="db-size-hint"
        />
      </Field>

      <Field label="Operating system" forId="os" group>
        <div class="segmented">
          {#each OS_TYPES as os (os)}
            <label>
              <input type="radio" name="os" value={os} bind:group={values.os} />
              <span>{OS_LABELS[os]}</span>
            </label>
          {/each}
        </div>
      </Field>

      {#if extrasName}
        <label class="check form__extras">
          <input type="checkbox" bind:checked={values.extras} />
          <span>
            My PostgreSQL build supports {extrasName}
            <small>
              Faster, but PostgreSQL will not start if the build lacks it. To check, run
              <code>SELECT name, enumvals FROM pg_settings WHERE name IN ({extrasSettings});</code>
            </small>
          </span>
        </label>
      {/if}
    </form>

    <div class="server__foot no-print">
      <p>
        Or start from
        {#each EXAMPLES as example, index (example.label)}
          {index === 0 ? '' : index === EXAMPLES.length - 1 ? ' or ' : ', '}<button
            type="button"
            class="button button--text"
            title={example.description}
            onclick={() => (values = { ...example.values })}>{example.label}</button
          >{/each}.
      </p>
      <div class="server__actions">
        <button
          type="button"
          class="button button--text"
          onclick={() => (values = { ...DEFAULT_FORM_VALUES })}>Reset</button
        >
        {#if result}
          <CopyButton text={shareUrl} label="Copy link to this setup" copiedLabel="Link copied" />
        {/if}
      </div>
    </div>
  </div>
</div>

<div class="page result">
  {#if result}
    <MemoryMap budget={result.budget} connections={result.connections} />
    <WarningList warnings={result.warnings} />
    <ConfigListing {result} onversion={(next) => (values.version = String(next))} />
  {:else}
    <p class="paused">
      Correct {Object.keys(errors).length === 1 ? 'the marked field' : 'the marked fields'} above to see
      the configuration.
    </p>
  {/if}
</div>

<style>
  .server {
    padding-block: var(--space-6) var(--space-6);
    background: var(--color-band);
    border-block-end: 1px solid var(--color-rule);
  }

  h1 {
    font-size: clamp(2rem, 4.2vw, 3rem);
    letter-spacing: -0.03em;
  }

  .server__lead {
    margin-block: var(--space-2) var(--space-6);
    max-inline-size: 70ch;
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
    color: var(--color-ink-soft);
  }

  .form {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-5) var(--space-5);
    align-items: start;
  }

  .memory-entry {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 5.25rem;
    gap: var(--space-2);
  }

  .form__extras {
    grid-column: 1 / -1;
  }

  .form__extras small {
    display: block;
    font-size: var(--text-xs);
    color: var(--color-ink-soft);
  }

  .server__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-6);
    margin-block-start: var(--space-5);
    font-size: var(--text-sm);
  }

  .server__actions {
    display: flex;
    align-items: center;
    gap: var(--space-5);
  }

  .result {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-16);
    padding-block-start: var(--space-10);
  }

  .paused {
    padding-block: var(--space-10);
    font-size: var(--text-lg);
  }

  @media (max-width: 68rem) {
    .form {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 34rem) {
    .form {
      grid-template-columns: minmax(0, 1fr);
    }

    .result {
      gap: var(--space-12);
    }
  }
</style>
