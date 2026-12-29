<script lang="ts">
  import { groupWarnings, WARNING_GROUP_TITLES } from '../lib/model/configText';
  import type { WarningItem } from '../lib/model/types';
  import CodeBlock from './CodeBlock.svelte';

  let { warnings }: { warnings: readonly WarningItem[] } = $props();

  const groups = $derived(groupWarnings(warnings));
  const urgent = $derived(groups.filter((group) => group.level !== 'note'));
  const notes = $derived(groups.find((group) => group.level === 'note')?.warnings ?? []);
</script>

{#snippet items(list: readonly WarningItem[])}
  <ul role="list">
    {#each list as warning (warning.text)}
      <li>
        <p>{warning.text}</p>
        {#if warning.code}
          <CodeBlock code={warning.code} label={warning.code} />
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#if warnings.length > 0}
  <section aria-labelledby="warnings-title">
    <h2 id="warnings-title">Before you apply it</h2>
    {#each urgent as group (group.level)}
      <div class="group">
        <h3 class="group__title group__title--{group.level}">
          {WARNING_GROUP_TITLES[group.level].title}
        </h3>
        {@render items(group.warnings)}
      </div>
    {/each}
    {#if notes.length > 0}
      <details class="notes" open={urgent.length === 0 && notes.length < 3}>
        <summary>
          {notes.length}
          {notes.length === 1 ? 'note' : 'notes'} about this setup
        </summary>
        {@render items(notes)}
      </details>
    {/if}
  </section>
{/if}

<style>
  .group {
    display: grid;
    grid-template-columns: 12rem minmax(0, 1fr);
    gap: var(--space-2) var(--space-6);
    margin-block-start: var(--space-4);
    padding-block-start: var(--space-4);
    border-block-start: 1px solid var(--color-rule);
  }

  .group__title--startup {
    color: var(--color-danger);
  }

  .group__title--memory {
    color: var(--color-warn);
  }

  ul {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
    max-inline-size: 76ch;
  }

  .notes {
    margin-block-start: var(--space-4);
    padding-block-start: var(--space-4);
    border-block-start: 1px solid var(--color-rule);
  }

  .notes summary {
    inline-size: fit-content;
    font-weight: 600;
  }

  .notes ul {
    margin-block-start: var(--space-3);
    padding-inline-start: 1.1rem;
    gap: var(--space-3);
  }

  @media (max-width: 46rem) {
    .group {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
