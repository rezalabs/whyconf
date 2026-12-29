<script lang="ts">
  import CopyButton from './CopyButton.svelte';

  let { code, label }: { code: string; label: string } = $props();
</script>

<div class="block">
  <!-- Scrollable region: focusable so keyboard users can scroll it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre tabindex="0" role="region" aria-label={label}>{code}</pre>
  <CopyButton text={code} label="Copy" ariaLabel="Copy: {label}" />
</div>

<style>
  .block {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    min-inline-size: 0;
  }

  pre {
    flex: 1;
    min-inline-size: 0;
    max-block-size: 14rem;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding: 0.55rem var(--space-3);
    border: 1px solid var(--color-rule);
    border-radius: var(--radius);
    background: var(--color-paper);
    font-size: var(--text-xs);
    line-height: 1.6;
  }
</style>
