<script lang="ts">
  import { onDestroy } from 'svelte';
  import { copyToClipboard } from '../lib/clipboard';

  let {
    text,
    label = 'Copy',
    copiedLabel = 'Copied',
    ariaLabel,
    variant = 'quiet',
  }: {
    text: string;
    label?: string;
    copiedLabel?: string;
    ariaLabel?: string;
    variant?: 'quiet' | 'primary';
  } = $props();

  let status = $state<'idle' | 'copied' | 'failed'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    status = (await copyToClipboard(text)) ? 'copied' : 'failed';
    clearTimeout(timer);
    timer = setTimeout(() => (status = 'idle'), 2000);
  }

  onDestroy(() => clearTimeout(timer));
</script>

<button
  type="button"
  class="button no-print"
  class:button--primary={variant === 'primary'}
  aria-label={status === 'idle' ? ariaLabel : undefined}
  onclick={copy}
>
  {status === 'copied' ? copiedLabel : status === 'failed' ? 'Copy failed' : label}
</button>
<span class="visually-hidden" role="status">
  {status === 'copied' ? 'Copied to clipboard' : status === 'failed' ? 'Could not copy' : ''}
</span>
