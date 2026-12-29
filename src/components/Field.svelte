<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    label,
    forId,
    hint,
    error,
    optional = false,
    group = false,
    children,
  }: {
    label: string;
    forId: string;
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean;
    group?: boolean;
    children: Snippet;
  } = $props();
</script>

{#snippet notes()}
  {#if error}
    <p class="field__error" id="{forId}-error">{error}</p>
  {:else if hint}
    <p class="field__hint" id="{forId}-hint">{hint}</p>
  {/if}
{/snippet}

{#if group}
  <fieldset class="field" aria-describedby={hint ? `${forId}-hint` : undefined}>
    <legend>{label}</legend>
    {@render children()}
    {@render notes()}
  </fieldset>
{:else}
  <div class="field">
    <label for={forId}>
      {label}
      {#if optional}<span class="field__optional">(optional)</span>{/if}
    </label>
    {@render children()}
    {@render notes()}
  </div>
{/if}

<style>
  .field {
    display: block;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .field > label,
  legend {
    display: block;
    margin-block-end: var(--space-1);
    padding: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .field__optional {
    font-weight: 400;
    color: var(--color-ink-soft);
  }

  .field__hint,
  .field__error {
    margin-block-start: var(--space-1);
    font-size: var(--text-xs);
    line-height: var(--leading-snug);
    color: var(--color-ink-soft);
  }

  .field__error {
    color: var(--color-danger);
    font-weight: 600;
  }
</style>
